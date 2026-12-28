import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Fixture } from "@/lib/api-schemas/phone";
import { dayFromToday, EVENT_COLUMNS, eventsOf, loadCaller, loadReplies, requireTeamAccess, scoresVisible, toFixture, type EventRow } from "@/lib/phone-data.server";

const PAGE = 30;

export const Route = createFileRoute("/api/public/fixtures-past")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPastEvents",
        summary: "A team's past matches, training and other events, newest first, a page at a time",
        input: z.object({ teamId: z.uuid(), offset: z.number().int().min(0).max(5000).default(0) }),
        output: z.object({ events: z.array(Fixture), more: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          requireTeamAccess(caller, input.teamId);
          const [events, showScores] = await Promise.all([
            supabase
              .from("events")
              .select(EVENT_COLUMNS)
              .or(eventsOf(caller, [input.teamId]))
              .lte("date", dayFromToday(0))
              .order("date", { ascending: false })
              .order("start_time", { ascending: false })
              .order("id")
              .range(input.offset, input.offset + PAGE),
            scoresVisible(supabase, caller, input.teamId),
          ]);
          if (events.error) throw events.error;
          const rows = (events.data as EventRow[]).slice(0, PAGE);
          const replies = await loadReplies(supabase, caller, rows.map((event) => event.id));
          return { events: rows.map((event) => toFixture(event, caller, replies, showScores)), more: events.data.length > PAGE };
        },
      }),
    ),
  },
});
