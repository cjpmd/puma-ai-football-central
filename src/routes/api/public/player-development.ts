import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Database, Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { withDetails } from "@/lib/player-details";
import { attributesAfterRating, teamAttributeGroups } from "@/lib/phone-rules";
import { STANDARD_PLAYER_ATTRIBUTES } from "@/types/playerAttributes";

const list = (value: unknown): Record<string, Json>[] => (Array.isArray(value) ? value.filter((item): item is Record<string, Json> => !!item && typeof item === "object" && !Array.isArray(item)) : []);
const MONTH = 30 * 24 * 60 * 60 * 1000;

// One change to a player's development record or codes at a time, so two coaches editing the same player do not overwrite each other's whole record.
const Change = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("comment"), text: z.string().trim().min(1).max(2000) }),
  z.object({
    kind: z.literal("objective"),
    // Present to change an objective, absent to add one.
    id: z.string().max(80).optional(),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000).optional(),
    status: z.enum(["ongoing", "complete", "improving"]),
    reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  z.object({ kind: z.literal("removeObjective"), id: z.string().max(80) }),
  z.object({ kind: z.literal("attributes"), ratings: z.array(z.object({ name: z.string().max(80), value: z.number().min(1).max(10) })).min(1).max(120) }),
  z.object({ kind: z.literal("renewParentCode") }),
  z.object({ kind: z.literal("renewPlayerCode") }),
  z.object({ kind: z.literal("transfer"), toTeamId: z.uuid() }),
]);

export const Route = createFileRoute("/api/public/player-development")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "changePlayerRecord",
        summary: "One change to a player by the team's staff: a coach comment, an objective, attribute ratings, a new linking code, or a move to another of their teams",
        input: z.object({ playerId: z.uuid(), change: Change }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("players").select("id, team_id, attributes").eq("id", input.playerId).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Player not found");
          const caller = await loadCaller(supabase, userId);
          requireTeamStaff(caller, found.data.team_id);
          const change = input.change;
          // Read, not guessed: a comment or objective is added to the list as it stands.
          const written = await withDetails(supabase, found.data);
          const now = new Date();

          let patch: Database["public"]["Tables"]["players"]["Update"];
          if (change.kind === "comment") {
            const me = await supabase.from("profiles").select("name").eq("id", userId).maybeSingle();
            patch = { comments: [...list(written.comments), { id: `comment-${now.getTime()}`, text: change.text, createdAt: now.toISOString(), createdBy: me.data?.name?.trim() || "Coach" }] };
          } else if (change.kind === "objective") {
            const objectives = list(written.objectives);
            const fields = { title: change.title, description: change.description ?? "", status: change.status, ...(change.reviewDate ? { reviewDate: change.reviewDate } : {}) };
            if (change.id) {
              if (!objectives.some((objective) => objective["id"] === change.id)) throw apiError(404, "That objective was removed");
              patch = { objectives: objectives.map((objective) => (objective["id"] === change.id ? { ...objective, ...fields } : objective)) };
            } else {
              const me = await supabase.from("profiles").select("name").eq("id", userId).maybeSingle();
              patch = { objectives: [...objectives, { id: `obj-${now.getTime()}`, ...fields, createdAt: now.toISOString(), createdBy: me.data?.name?.trim() || "Coach" }] };
            }
          } else if (change.kind === "removeObjective") {
            patch = { objectives: list(written.objectives).filter((objective) => objective["id"] !== change.id) };
          } else if (change.kind === "attributes") {
            // The team's own list decides what can be rated, so a first rating adds the attribute to the player.
            const team = await supabase.from("teams").select("player_attributes").eq("id", found.data.team_id).maybeSingle();
            const known = teamAttributeGroups(team.data?.player_attributes, STANDARD_PLAYER_ATTRIBUTES).flatMap((entry) => entry.items.filter((item) => item.enabled).map((item) => ({ id: item.id, name: item.name, group: entry.group })));
            patch = { attributes: attributesAfterRating(found.data.attributes, change.ratings, known) as Json };
          } else if (change.kind === "renewParentCode") {
            const code = await supabase.rpc("generate_parent_linking_code");
            if (code.error || !code.data) throw code.error ?? apiError(500, "No code could be made");
            patch = { parent_linking_code: code.data, parent_linking_code_expires_at: new Date(now.getTime() + MONTH).toISOString() };
          } else if (change.kind === "renewPlayerCode") {
            const bytes = crypto.getRandomValues(new Uint8Array(8));
            patch = { linking_code: Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("") };
          } else {
            // A player moves with their whole record, and only between teams this person runs.
            requireTeamStaff(caller, change.toTeamId);
            if (change.toTeamId === found.data.team_id) throw apiError(400, "The player is already in that team");
            patch = { team_id: change.toTeamId };
          }

          const saved = await supabase.from("players").update(patch).eq("id", input.playerId).select("id");
          if (saved.error?.code === "42501") throw apiError(403, "Only the manager and coaches of both teams can do this");
          if (saved.error) throw saved.error;
          if (saved.data.length === 0) throw apiError(403, "Only the team's manager and coaches can change its players");

          if (change.kind === "transfer") {
            const logged = await supabase.from("player_transfers").insert({
              player_id: input.playerId,
              from_team_id: found.data.team_id,
              to_team_id: change.toTeamId,
              transfer_date: now.toISOString().slice(0, 10),
              status: "accepted",
              requested_by: userId,
              accepted_by: userId,
              data_transfer_options: { full: true, attributes: true, comments: true, objectives: true, events: true },
            });
            if (logged.error) console.error("transfer not logged", logged.error.message);
          }
          return { saved: true };
        },
      }),
    ),
  },
});
