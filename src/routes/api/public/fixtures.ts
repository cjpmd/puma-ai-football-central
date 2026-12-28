import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { Fixture } from "@/lib/api-schemas/phone";
import {
  dayFromToday,
  EVENT_COLUMNS,
  eventsOf,
  loadCaller,
  loadReplies,
  requireTeamAccess,
  scoresVisible,
  toFixture,
  type EventRow,
} from "@/lib/phone-data.server";

export const Route = createFileRoute("/api/public/fixtures")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFixtures",
        summary: "A team's coming events with the caller's availability replies, and its recent matches",
        input: z.object({ teamId: z.uuid() }),
        output: z.object({ upcoming: z.array(Fixture), recent: z.array(Fixture) }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          requireTeamAccess(caller, input.teamId);

          // A day either side of today, so the phone can decide in its own time what has finished.
          const [upcoming, recent, showScores] = await Promise.all([
            supabase.from("events").select(EVENT_COLUMNS).or(eventsOf(caller, [input.teamId])).gte("date", dayFromToday(-1)).order("date").order("start_time").limit(60),
            supabase
              .from("events")
              .select(EVENT_COLUMNS)
              .or(eventsOf(caller, [input.teamId]))
              .in("event_type", ["match", "fixture", "friendly"])
              .lte("date", dayFromToday(1))
              .order("date", { ascending: false })
              .order("start_time", { ascending: false })
              .limit(20),
            scoresVisible(supabase, caller, input.teamId),
          ]);
          if (upcoming.error) throw upcoming.error;
          if (recent.error) throw recent.error;

          const upcomingRows = upcoming.data as EventRow[];
          const replies = await loadReplies(supabase, caller, upcomingRows.map((event) => event.id));
          return {
            upcoming: upcomingRows.map((event) => toFixture(event, caller, replies, showScores)),
            recent: (recent.data as EventRow[]).map((event) => toFixture(event, caller, new Map(), showScores)),
          };
        },
      }),
    ),
  },
});
