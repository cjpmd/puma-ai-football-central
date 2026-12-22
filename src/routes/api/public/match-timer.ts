import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Match } from "@/lib/api-schemas/match";
import { loadMatch, loadMatchEvent } from "@/lib/phone-match.server";
import { nextMatchTimer } from "@/lib/phone-rules";

export const Route = createFileRoute("/api/public/match-timer")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setMatchTimer",
        summary: "Starts, pauses or resets a match's shared clock, which keeps running for everyone recording the match",
        input: z.object({ eventId: z.uuid(), action: z.enum(["start", "pause", "reset"]) }),
        output: Match,
        handler: async ({ input, supabase, userId }) => {
          const event = await loadMatchEvent(supabase, userId, input.eventId);
          const next = nextMatchTimer(
            { startedAt: event.match_timer_started_at, pausedElapsedSeconds: event.match_timer_paused_elapsed_seconds, running: event.match_timer_is_running },
            input.action,
            Date.now(),
          );
          const saved = await supabase
            .from("events")
            .update({ match_timer_started_at: next.startedAt, match_timer_paused_elapsed_seconds: next.pausedElapsedSeconds, match_timer_is_running: next.running })
            .eq("id", input.eventId)
            .select("id");
          if (saved.error) throw saved.error;
          if (saved.data.length === 0) throw apiError(403, "Only the team's manager and coaches can run the clock");
          return loadMatch(supabase, userId, input.eventId);
        },
      }),
    ),
  },
});
