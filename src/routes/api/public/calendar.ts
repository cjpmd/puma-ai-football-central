import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Fixture } from "@/lib/api-schemas/phone";
import { EVENT_COLUMNS, eventsOf, loadCaller, loadReplies, requireTeamAccess, scoresVisible, toFixture, type EventRow } from "@/lib/phone-data.server";

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Route = createFileRoute("/api/public/calendar")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listCalendar",
        summary: "Every event a team has between two days, past or coming, with the caller's replies",
        input: z.object({ teamId: z.uuid(), from: Day, to: Day }),
        output: z.object({ events: z.array(Fixture) }),
        handler: async ({ input, supabase, userId }) => {
          if (input.to < input.from) throw apiError(400, "The last day is before the first");
          const caller = await loadCaller(supabase, userId);
          requireTeamAccess(caller, input.teamId);

          const [events, showScores] = await Promise.all([
            supabase
              .from("events")
              .select(EVENT_COLUMNS)
              .or(eventsOf(caller, [input.teamId]))
              .gte("date", input.from)
              .lte("date", input.to)
              .order("date")
              .order("start_time")
              .limit(400),
            scoresVisible(supabase, caller, input.teamId),
          ]);
          if (events.error) throw events.error;
          const rows = events.data as EventRow[];
          const replies = await loadReplies(supabase, caller, rows.map((event) => event.id));
          return { events: rows.map((event) => toFixture(event, caller, replies, showScores)) };
        },
      }),
    ),
  },
});
