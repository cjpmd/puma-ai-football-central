import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { isTeamStaff, loadCaller, playerNames, requireTeamAccess, scoresVisible } from "@/lib/phone-data.server";
import { parseScores, seasonRecord } from "@/lib/phone-rules";

const Squad = z.object({
  players: z.array(
    z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), goalkeeper: z.boolean(), photoUrl: z.string().nullable(), profile: z.boolean().default(false) }),
  ),
  // profile: the caller may open this player's profile (the team's staff, or the account linked to the player).
  // The team's matches this season added up; null with no scored matches or when the team hides scores from the caller.
  record: z
    .object({ played: z.number(), won: z.number(), drawn: z.number(), lost: z.number(), scored: z.number(), conceded: z.number() })
    .nullable(),
  // The caller coaches this team and it is an academy squad: there is a before-training list to open.
  academy: z.boolean().default(false),
});

export const Route = createFileRoute("/api/public/squad")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSquad",
        summary: "A team's current players and its record this season",
        input: z.object({ teamId: z.uuid() }),
        output: Squad,
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          requireTeamAccess(caller, input.teamId);

          const [players, team, showScores, shown, academy] = await Promise.all([
            supabase.from("players").select("id, name, squad_number, type, photo_url, status").eq("team_id", input.teamId).order("squad_number").limit(200),
            supabase.from("teams").select("season_start, season_end").eq("id", input.teamId).maybeSingle(),
            scoresVisible(supabase, caller, input.teamId),
            playerNames(supabase, [input.teamId]),
            // Only the academy's staff get a row. When it can't be read the squad still opens.
            supabase.from("academy_squads").select("team_id").eq("team_id", input.teamId).maybeSingle(),
          ]);
          if (players.error) throw players.error;
          if (team.error) throw team.error;

          let record: z.input<typeof Squad>["record"] = null;
          if (showScores) {
            let matches = supabase
              .from("events")
              .select("scores, is_home")
              .eq("team_id", input.teamId)
              .in("event_type", ["match", "fixture", "friendly"])
              .not("scores", "is", null)
              .limit(500);
            if (team.data?.season_start) matches = matches.gte("date", team.data.season_start);
            if (team.data?.season_end) matches = matches.lte("date", team.data.season_end);
            const played = await matches;
            if (played.error) throw played.error;
            const games = played.data.flatMap((event) => parseScores(event.scores, event.is_home));
            if (games.length > 0) record = seasonRecord(games);
          }

          return {
            players: players.data
              .filter((player) => player.status !== "left")
              .map((player) => ({
                id: player.id,
                name: shown(player),
                squadNumber: player.squad_number,
                goalkeeper: player.type === "goalkeeper",
                photoUrl: player.photo_url,
                profile: caller.isAdmin || isTeamStaff(caller, input.teamId) || caller.players.some((linked) => linked.id === player.id),
              })),
            record,
            academy: isTeamStaff(caller, input.teamId) && !academy.error && academy.data !== null,
          };
        },
      }),
    ),
  },
});
