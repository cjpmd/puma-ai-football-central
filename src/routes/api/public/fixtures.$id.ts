import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Fixture, SquadReplies } from "@/lib/api-schemas/phone";
import { EVENT_COLUMNS, isTeamStaff, loadCaller, loadReplies, scoresVisible, toFixture, type EventRow } from "@/lib/phone-data.server";

export const Route = createFileRoute("/api/public/fixtures/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getFixture",
        summary: "One event, with how the squad has replied when the caller is staff of its team",
        input: z.object({ id: z.uuid() }),
        // Null for parents and players: only a team's staff see how the whole squad has replied.
        output: z.object({ fixture: Fixture, squadReplies: SquadReplies.nullable() }),
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("events").select(EVENT_COLUMNS).eq("id", input.id).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Event not found");
          const event = found.data as EventRow;

          const caller = await loadCaller(supabase, userId);
          const [replies, showScores] = await Promise.all([
            loadReplies(supabase, caller, [event.id]),
            scoresVisible(supabase, caller, event.team_id),
          ]);

          let squadReplies: z.input<typeof SquadReplies> | null = null;
          if (caller.isAdmin || isTeamStaff(caller, event.team_id)) {
            const [answers, squad] = await Promise.all([
              supabase.from("event_availability").select("status").eq("event_id", event.id).eq("role", "player"),
              supabase.from("players").select("id", { count: "exact", head: true }).eq("team_id", event.team_id).neq("status", "left"),
            ]);
            if (answers.error) throw answers.error;
            if (squad.error) throw squad.error;
            const going = answers.data.filter((row) => row.status === "available").length;
            const out = answers.data.filter((row) => row.status === "unavailable").length;
            squadReplies = { going, out, waiting: Math.max(0, (squad.count ?? 0) - going - out) };
          }

          return { fixture: toFixture(event, caller, replies, showScores), squadReplies };
        },
      }),
    ),
  },
});
