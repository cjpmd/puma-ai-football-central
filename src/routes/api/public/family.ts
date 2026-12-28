import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { careDb } from "@/lib/academy/db/care";
import { coreDb } from "@/lib/academy/db/core";
import { growingDb } from "@/lib/academy/db/growing";
import { familyItems } from "@/lib/academy/family";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Family } from "@/lib/api-schemas/family";
import { childrenOf, clashesFor } from "@/lib/family-children";
import { dayFromToday, EVENT_COLUMNS, eventsOf, isTeamStaff, loadCaller, loadReplies, scoresVisible, toFixture, type EventRow } from "@/lib/phone-data.server";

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
          const teamIds = [...new Set([...caller.players.map((player) => player.teamId), ...[...caller.teamRoles.keys()].filter((id) => isTeamStaff(caller, id) && !caller.throughAcademy.has(id))])];
          if (teamIds.length === 0) return { teams: [], children: [], alike: [], clashes: [], players: [], upcoming: [], recent: [] };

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
          const [joined, alike, teams, upcoming, recent, academies, scores] = await Promise.all([
            supabase.rpc("my_joined_children"),
            supabase.rpc("likely_same_children"),
            supabase.from("teams").select("id, name").in("id", teamIds).order("name"),
            supabase.from("events").select(EVENT_COLUMNS).or(eventsOf(caller, teamIds)).gte("date", dayFromToday(-1)).order("date").order("start_time").limit(150),
            supabase
              .from("events")
              .select(EVENT_COLUMNS)
              .or(eventsOf(caller, teamIds))
              .in("event_type", ["match", "fixture", "friendly"])
              .lte("date", dayFromToday(1))
              .order("date", { ascending: false })
              .order("start_time", { ascending: false })
              .limit(30),
            Promise.all(caller.players.map((player) => academyOf(player.id))),
            Promise.all(teamIds.map(async (id) => [id, await scoresVisible(supabase, caller, id)] as const)),
          ]);
          const failed = joined.error ?? alike.error ?? teams.error ?? upcoming.error ?? recent.error;
          if (failed) throw failed;
          const showScores = new Map(scores);
          const rows = upcoming.data as EventRow[];
          const replies = await loadReplies(supabase, caller, rows.map((event) => event.id));
          const children = childrenOf(caller.players, joined.data!.map((row) => ({ playerId: row.player_id, childId: row.child_id, shares: row.shares_time, mayChange: row.may_change })));
          const events = rows.map((event) => toFixture(event, caller, replies, showScores.get(event.team_id) ?? false));
          return {
            teams: teams.data!,
            children,
            alike: alike.data!.map((pair) => ({ first: pair.first_id, second: pair.second_id })),
            clashes: clashesFor(children, events),
            players: caller.players.map(({ id, name, teamId, photoUrl }, at) => ({ id, name, teamId, photoUrl, ...academies[at]! })),
            upcoming: events,
            recent: (recent.data as EventRow[]).map((event) => toFixture(event, caller, new Map(), showScores.get(event.team_id) ?? false)),
          };
        },
      }),
      apiPost({
        name: "changeFamily",
        summary: "A parent says that two player records are the same child, takes one apart again, or decides whether the child's teams may count each other's minutes and heading practice",
        input: z.object({
          change: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("join"), first: z.uuid(), second: z.uuid() }),
            z.object({ kind: z.literal("separate"), playerId: z.uuid() }),
            z.object({ kind: z.literal("share"), playerId: z.uuid(), share: z.boolean() }),
          ]),
        }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input: { change }, supabase }) => {
          const saved =
            change.kind === "join"
              ? await supabase.rpc("join_child_records", { p_first: change.first, p_second: change.second })
              : change.kind === "separate"
                ? await supabase.rpc("separate_child_record", { p_player: change.playerId })
                : await supabase.rpc("share_child_time", { p_player: change.playerId, p_share: change.share });
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { saved: true };
        },
      }),
    ),
  },
});
