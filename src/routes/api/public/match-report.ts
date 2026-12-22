import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Match } from "@/lib/api-schemas/match";
import { loadMatch, loadMatchEvent } from "@/lib/phone-match.server";
import { scoresAfterReport } from "@/lib/phone-rules";

const Goals = z.number().int().min(0).max(99).nullable();

export const Route = createFileRoute("/api/public/match-report")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "saveMatchReport",
        summary: "Saves a match's result for each team, its player of the match and the staff's notes",
        input: z.object({
          eventId: z.uuid(),
          teams: z.array(z.object({ number: z.number().int().min(1).max(20), scored: Goals, conceded: Goals, playerOfMatchId: z.uuid().nullable() })).min(1).max(20),
          coachNotes: z.string().trim().max(8000),
          staffNotes: z.string().trim().max(8000),
        }),
        output: Match,
        handler: async ({ input, supabase, userId }) => {
          const event = await loadMatchEvent(supabase, userId, input.eventId);
          const stats = await supabase.rpc("update_event_player_stats", { event_uuid: input.eventId });
          if (stats.error) console.error("player stats not refreshed", stats.error.message);

          const scores = scoresAfterReport(event.scores, input.teams);
          const saved = await supabase
            .from("events")
            .update({
              scores: scores as Json,
              // The first team's choice doubles as the event's own, as the website keeps it.
              player_of_match_id: input.teams.find((team) => team.playerOfMatchId)?.playerOfMatchId ?? null,
              coach_notes: input.coachNotes,
              staff_notes: input.staffNotes,
            })
            .eq("id", input.eventId)
            .select("id");
          if (saved.error) throw saved.error;
          if (saved.data.length === 0) throw apiError(403, "Only the team's manager and coaches can save the match report");
          return loadMatch(supabase, userId, input.eventId);
        },
      }),
    ),
  },
});
