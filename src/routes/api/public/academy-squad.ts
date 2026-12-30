import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { trainingSection } from "@/lib/academy/phone/curriculum";
import { Section } from "@/lib/academy/phone/screen";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { playerNames } from "@/lib/phone-data.server";

export const Route = createFileRoute("/api/public/academy-squad")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAcademySquad",
        summary: "An academy squad for its coaches before training: whose training is changed and until when, what each player is working on, and, given the phone's day, what this session is meant to cover",
        input: z.object({ teamId: z.uuid(), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
        output: z.object({
          academyId: z.string(),
          concernsOpen: z.boolean(),
          /** Null for anyone who doesn't coach the squad, and when its age group has no list. */
          training: Section.nullable(),
          players: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              squadNumber: z.number(),
              change: z.object({ what: z.string(), until: z.string() }).nullable(),
              goals: z.array(z.object({ id: z.string(), title: z.string() })),
            }),
          ),
        }),
        handler: async ({ input, supabase }) => {
          const squad = await supabase.from("academy_squads").select("academies!inner(id, concerns_enabled)").eq("team_id", input.teamId).maybeSingle();
          if (squad.error) throw squad.error;
          if (!squad.data) throw apiError(404, "This isn't one of your academy squads");
          const academy = squad.data.academies;
          const found = await supabase.rpc("academy_players", { p_academy: academy.id });
          if (found.error) throw found.error;
          const players = found.data.filter((player) => player.team_id === input.teamId);
          const [nameOf, goals, training] = await Promise.all([
            playerNames(supabase, [input.teamId]),
            supabase.from("academy_goals").select("id, player_id, title").in("player_id", players.map((player) => player.player_id)).in("status", ["started", "improving", "on_track"]).order("created_at"),
            input.today ? trainingSection(supabase, academy.id, input.teamId, input.today) : null,
          ]);
          if (goals.error) throw goals.error;
          return {
            academyId: academy.id,
            concernsOpen: academy.concerns_enabled,
            training,
            players: players.map((player) => ({
              id: player.player_id,
              name: nameOf({ id: player.player_id, name: player.player_name, team_id: player.team_id }),
              squadNumber: player.squad_number,
              change: (player.training_change as string | null) ? { what: player.training_change, until: player.change_until } : null,
              goals: goals.data.filter((goal) => goal.player_id === player.player_id).map(({ id, title }) => ({ id, title })),
            })),
          };
        },
      }),
      apiPost({
        name: "addAcademyNote",
        summary: "A coach's note on an academy player, kept with the staff or shared with the family",
        input: z.object({ playerId: z.uuid(), body: z.string().trim().min(1).max(2000), audience: z.enum(["family", "staff"]), goalId: z.uuid().nullable() }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const saved = await supabase.from("academy_notes").insert({ player_id: input.playerId, body: input.body, audience: input.audience, goal_id: input.goalId });
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { saved: true };
        },
      }),
    ),
  },
});
