import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { whoWent } from "@/lib/academy/weeks";
import { everyRow } from "@/lib/every-row";
import { dayFromToday, loadCaller, playerNames, requireTeamStaff } from "@/lib/phone-data.server";
import { parseScores, seasonRecord, teamAnalytics } from "@/lib/phone-rules";

const words = (text: string) => text.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());

const Analytics = z.object({
  // The season the numbers cover; null dates when the team has not set its season.
  seasonStart: z.string().nullable(),
  seasonEnd: z.string().nullable(),
  events: z.number(),
  // Null when no match has a score yet.
  record: z.object({ played: z.number(), won: z.number(), drawn: z.number(), lost: z.number(), scored: z.number(), conceded: z.number() }).nullable(),
  attendance: z.object({
    total: z.number(),
    captain: z.number(),
    byType: z.array(z.object({ type: z.string(), label: z.string(), count: z.number(), percent: z.number() })),
  }),
  // Everything Game Day has recorded, by kind; a kind added later appears here by itself.
  gameDay: z.array(z.object({ type: z.string(), label: z.string(), count: z.number() })),
  players: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      appearances: z.number(),
      minutes: z.number(),
      captain: z.number(),
      recorded: z.array(z.object({ type: z.string(), label: z.string(), count: z.number() })),
      positions: z.array(z.object({ position: z.string(), minutes: z.number() })),
    }),
  ),
});

export const Route = createFileRoute("/api/public/analytics")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTeamAnalytics",
        summary: "A team's season in numbers: results, attendance by event type, Game Day stats, and each player's appearances and minutes; the team's staff only",
        input: z.object({ teamId: z.uuid() }),
        output: Analytics,
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          const team = await supabase.from("teams").select("season_start, season_end").eq("id", input.teamId).maybeSingle();
          if (team.error) throw team.error;

          // Going to a party is not an appearance.
          let past = supabase.from("events").select("id, event_type, scores, is_home").eq("team_id", input.teamId).not("event_type", "in", "(social,fundraising)").lt("date", dayFromToday(0)).order("date", { ascending: false }).limit(1000);
          if (team.data?.season_start) past = past.gte("date", team.data.season_start);
          if (team.data?.season_end) past = past.lte("date", team.data.season_end);
          const [events, squad, shown] = await Promise.all([past, supabase.from("players").select("id, name").eq("team_id", input.teamId).limit(500), playerNames(supabase, [input.teamId])]);
          if (events.error) throw events.error;
          if (squad.error) throw squad.error;

          const ids = events.data.map((event) => event.id);
          const names = new Map(squad.data.map((player) => [player.id, shown(player)]));
          // Long seasons are read in slices, so the list of events never outgrows one request.
          const slices: string[][] = [];
          for (let at = 0; at < ids.length; at += 150) slices.push(ids.slice(at, at + 150));
          const played = [];
          const confirmed = [];
          const recorded = [];
          for (const slice of slices) {
            const [stats, replies, match, registers] = await Promise.all([
              everyRow((from, to) => supabase.from("event_player_stats").select("event_id, player_id, minutes_played, position, is_captain").in("event_id", slice).gt("minutes_played", 0).order("id").range(from, to)),
              everyRow((from, to) => supabase.from("event_availability").select("event_id, player_id").in("event_id", slice).eq("role", "player").eq("status", "available").order("id").range(from, to)),
              everyRow((from, to) => supabase.from("match_events").select("player_id, event_type").in("event_id", slice).order("id").range(from, to)),
              everyRow((from, to) => supabase.rpc("session_attendance", { p_events: slice }).range(from, to)),
            ]);
            for (const row of stats)
              if (names.has(row.player_id)) played.push({ eventId: row.event_id, playerId: row.player_id, minutes: row.minutes_played ?? 0, position: row.position, captain: row.is_captain === true });
            // A register says who really came, so it stands in place of a reply.
            const said = replies.flatMap((row) => (row.player_id ? [{ eventId: row.event_id, playerId: row.player_id }] : []));
            for (const row of whoWent(said, registers)) if (names.has(row.playerId)) confirmed.push(row);
            for (const row of match) if (names.has(row.player_id)) recorded.push({ playerId: row.player_id, type: row.event_type });
          }

          const numbers = teamAnalytics({ events: events.data.map((event) => ({ id: event.id, type: event.event_type })), played, confirmed, recorded });
          const games = events.data.flatMap((event) => parseScores(event.scores, event.is_home));
          return {
            seasonStart: team.data?.season_start ?? null,
            seasonEnd: team.data?.season_end ?? null,
            events: events.data.length,
            record: games.length > 0 ? seasonRecord(games) : null,
            attendance: { ...numbers.attendance, byType: numbers.attendance.byType.map((row) => ({ ...row, label: words(row.type) })) },
            gameDay: numbers.gameDay.map((row) => ({ ...row, label: words(row.type) })),
            players: numbers.players.map((player) => ({
              id: player.playerId,
              name: names.get(player.playerId) ?? "Player",
              appearances: player.appearances,
              minutes: player.minutes,
              captain: player.captain,
              recorded: Object.entries(player.recorded).map(([type, count]) => ({ type, label: words(type), count })),
              positions: player.positions,
            })),
          };
        },
      }),
    ),
  },
});
