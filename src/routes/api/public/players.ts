import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, playerNames, requireTeamStaff } from "@/lib/phone-data.server";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const filled = (value: string | undefined) => (value && value.trim() !== "" ? value.trim() : null);
const MONTH = 30 * 24 * 60 * 60 * 1000;

export const Route = createFileRoute("/api/public/players")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMedicalSummary",
        summary: "Every player in a team with a medical condition or treatment recorded; the team's staff only",
        input: z.object({ teamId: z.uuid() }),
        output: z.object({ players: z.array(z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), conditions: z.string().nullable(), treatment: z.string().nullable() })) }),
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          // An empty list would say nobody has a condition.
          const sees = await supabase.rpc("cares_on_team_trips", { p_team: input.teamId });
          if (sees.error) throw sees.error;
          if (!sees.data) throw apiError(403, "Only staff who look after this squad can read medical notes");
          const found = await supabase
            .from("players")
            .select("id, name, squad_number, status, player_medical!inner(conditions, treatment)")
            .eq("team_id", input.teamId)
            .order("squad_number")
            .limit(300);
          if (found.error) throw found.error;
          const shown = await playerNames(supabase, [input.teamId]);
          return {
            players: found.data
              .filter((player) => player.status !== "left" && (player.player_medical?.conditions?.trim() || player.player_medical?.treatment?.trim()))
              .map((player) => ({
                id: player.id,
                name: shown(player),
                squadNumber: player.squad_number,
                conditions: player.player_medical?.conditions?.trim() || null,
                treatment: player.player_medical?.treatment?.trim() || null,
              })),
          };
        },
      }),
      apiPost({
        name: "savePlayer",
        summary: "Adds a player to a team or changes a player's details; the team's staff only",
        input: z.object({
          // Present to change a player, absent to add one.
          id: z.uuid().optional(),
          teamId: z.uuid(),
          name: z.string().trim().min(1).max(120),
          squadNumber: z.number().int().min(0).max(999),
          dateOfBirth: Day,
          goalkeeper: z.boolean(),
          fitness: z.enum(["green", "amber", "red"]),
          subscriptionType: z.enum(["full_squad", "training", "trialist"]),
          nameOnShirt: z.string().trim().max(40).optional(),
          medicalConditions: z.string().trim().max(2000).optional(),
          medicalTreatment: z.string().trim().max(2000).optional(),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          const fields = {
            name: input.name,
            squad_number: input.squadNumber,
            date_of_birth: input.dateOfBirth,
            type: input.goalkeeper ? "goalkeeper" : "outfield",
            availability: input.fitness,
            subscription_type: input.subscriptionType,
          };
          const medical = { conditions: filled(input.medicalConditions), treatment: filled(input.medicalTreatment) };
          const saveMedical = async (playerId: string) => {
            const sees = await supabase.rpc("sees_player_medical", { p_player: playerId });
            if (sees.error) throw sees.error;
            // Somebody who can't read the notes sent an empty box, which says nothing about them.
            if (!sees.data && !medical.conditions && !medical.treatment) return;
            const saved = await supabase.from("player_medical").upsert({ player_id: playerId, ...medical, updated_at: new Date().toISOString() });
            if (saved.error) throw saved.error;
          };

          if (input.id) {
            const before = await supabase.from("players").select("kit_sizes").eq("id", input.id).eq("team_id", input.teamId).maybeSingle();
            if (before.error) throw before.error;
            if (!before.data) throw apiError(404, "Player not found");
            const kit = { ...((before.data.kit_sizes && typeof before.data.kit_sizes === "object" ? before.data.kit_sizes : {}) as Record<string, Json>) };
            if (filled(input.nameOnShirt)) kit["nameOnShirt"] = filled(input.nameOnShirt);
            else delete kit["nameOnShirt"];
            const changed = await supabase.from("players").update({ ...fields, kit_sizes: kit }).eq("id", input.id).eq("team_id", input.teamId).select("id");
            if (changed.error) throw changed.error;
            if (changed.data.length === 0) throw apiError(403, "Only the team's manager and coaches can change its players");
            await saveMedical(input.id);
            return { id: input.id };
          }

          // A new player gets a code for their parents straight away, good for thirty days like the website's.
          const code = await supabase.rpc("generate_parent_linking_code");
          const created = await supabase
            .from("players")
            .insert({
              ...fields,
              // The record passes these on to player_medical and player_codes, so a new player is saved whole or not at all.
              medical_conditions: medical.conditions,
              medical_treatment: medical.treatment,
              team_id: input.teamId,
              kit_sizes: filled(input.nameOnShirt) ? { nameOnShirt: filled(input.nameOnShirt) } : {},
              ...(code.error || !code.data ? {} : { parent_linking_code: code.data, parent_linking_code_expires_at: new Date(Date.now() + MONTH).toISOString() }),
            })
            .select("id")
            .single();
          if (created.error?.code === "42501") throw apiError(403, "Only the team's manager and coaches can add players");
          if (created.error) throw created.error;
          return { id: created.data.id };
        },
      }),
      apiDelete({
        name: "removePlayerFromTeam",
        summary: "Marks a player as having left the team; their record stays with the club",
        input: z.object({ id: z.uuid(), comments: z.string().trim().max(500).optional() }),
        output: z.object({ left: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("players").select("team_id").eq("id", input.id).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Player not found");
          requireTeamStaff(await loadCaller(supabase, userId), found.data.team_id);
          const changed = await supabase
            .from("players")
            .update({ status: "left", leave_date: new Date().toISOString().slice(0, 10), leave_comments: filled(input.comments) ?? "Left the team" })
            .eq("id", input.id)
            .select("id");
          if (changed.error) throw changed.error;
          if (changed.data.length === 0) throw apiError(403, "Only the team's manager and coaches can do this");
          return { left: true };
        },
      }),
    ),
  },
});
