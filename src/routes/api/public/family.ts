import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { careDb } from "@/lib/academy/db/care";
import { coreDb } from "@/lib/academy/db/core";
import { growingDb } from "@/lib/academy/db/growing";
import { familyItems } from "@/lib/academy/family";
import { apiGet, apiHandlers } from "@/lib/api-route";
import { Family } from "@/lib/api-schemas/family";
import { dayFromToday, EVENT_COLUMNS, isTeamStaff, loadCaller, loadReplies, scoresVisible, toFixture, type EventRow } from "@/lib/phone-data.server";

export const Route = createFileRoute("/api/public/family")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getFamily",
        summary: "Every player linked to the caller's account together, whichever clubs and teams they are in: what is coming up with each one's reply, recent results, and what a player in an academy has waiting. Includes the teams the caller helps run",
        input: z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
        output: Family,
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          const teamIds = [...new Set([...caller.players.map((player) => player.teamId), ...[...caller.teamRoles.keys()].filter((id) => isTeamStaff(caller, id))])];
          if (teamIds.length === 0) return { teams: [], players: [], upcoming: [], recent: [] };

          const academyOf = async (playerId: string) => {
            try {
              const plan = await coreDb(supabase).loadFamilyPlan(playerId);
              // Most players aren't in an academy, and nothing more is read for them.
              if (!plan) return { academy: null, academyFailed: false, items: [] };
              const [care, growing] = await Promise.all([careDb(supabase).loadFamilyCare(playerId), growingDb(supabase).loadFamilyGrowing(playerId)]);
              return { academy: plan.academyName, academyFailed: false, items: familyItems(plan, care, growing, input.today) };
            } catch (error) {
              // The fixtures still matter when the academy can't be read.
              console.error("[api] getFamily: academy not read", error);
              return { academy: null, academyFailed: true, items: [] };
            }
          };
          const [teams, upcoming, recent, academies, scores] = await Promise.all([
            supabase.from("teams").select("id, name").in("id", teamIds).order("name"),
            supabase.from("events").select(EVENT_COLUMNS).in("team_id", teamIds).gte("date", dayFromToday(-1)).order("date").order("start_time").limit(150),
            supabase
              .from("events")
              .select(EVENT_COLUMNS)
              .in("team_id", teamIds)
              .in("event_type", ["match", "fixture", "friendly"])
              .lte("date", dayFromToday(1))
              .order("date", { ascending: false })
              .order("start_time", { ascending: false })
              .limit(30),
            Promise.all(caller.players.map((player) => academyOf(player.id))),
            Promise.all(teamIds.map(async (id) => [id, await scoresVisible(supabase, caller, id)] as const)),
          ]);
          const failed = teams.error ?? upcoming.error ?? recent.error;
          if (failed) throw failed;
          const showScores = new Map(scores);
          const rows = upcoming.data as EventRow[];
          const replies = await loadReplies(supabase, caller, rows.map((event) => event.id));
          return {
            teams: teams.data!,
            players: caller.players.map(({ id, name, teamId, photoUrl }, at) => ({ id, name, teamId, photoUrl, ...academies[at]! })),
            upcoming: rows.map((event) => toFixture(event, caller, replies, showScores.get(event.team_id) ?? false)),
            recent: (recent.data as EventRow[]).map((event) => toFixture(event, caller, new Map(), showScores.get(event.team_id) ?? false)),
          };
        },
      }),
    ),
  },
});
