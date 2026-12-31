import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Fixture, Gathering, KitDesign, Lineup, LineupLook, SquadAnswer, SquadReplies, TeamTime } from "@/lib/api-schemas/phone";
import { staffFor, staffIds } from "@/lib/match-staff";
import { fromRow, type GatheringRow, isGathering } from "@/lib/gatherings";
import { replacedBy, type Standing } from "@/lib/pitch";
import { squadFor } from "@/lib/squad";
import { EVENT_COLUMNS, loadCaller, loadReplies, playerNames, requireEventAccess, teamView, toFixture, type EventRow } from "@/lib/phone-data.server";
import { goingFromStatus, isMatchType, lineupKits, lineupSeenBy, teamTimes } from "@/lib/phone-rules";

interface Placed {
  x?: number;
  y?: number;
  playerId?: string;
  player_id?: string;
  position?: string;
  abbreviation?: string;
  isSubstitute?: boolean;
}

export const Route = createFileRoute("/api/public/fixtures/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getFixture",
        summary: "One event: the caller's replies, the line-up when they may see it, and for the team's staff who has replied",
        input: z.object({ id: z.uuid() }),
        output: z.object({
          fixture: Fixture,
          // Null for parents and players: only a team's staff see how the whole squad has replied.
          squadReplies: SquadReplies.nullable(),
          // Each squad member's reply by name; empty unless the caller is staff of the team.
          squadAnswers: z.array(SquadAnswer).default([]),
          // Empty when no team has been picked yet, or the team hides its line-up from the caller.
          lineups: z.array(Lineup).default([]),
          // Who besides the staff sees this match's line-up now. Null for everyone but the staff, and for training.
          lineupSeenBy: z.object({ parents: z.boolean(), players: z.boolean() }).nullable().default(null),
          // The team name, format and shirts the line-up is drawn with; null when there is no line-up to show.
          lineupLook: LineupLook.nullable().default(null),
          // The team's own shirt for this match; null for training, or when the team has never set its kits.
          kitLook: KitDesign.nullable().default(null),
          times: z.array(TeamTime).default([]),
          // The team's staff only: who is put down for this event, group by group, and who could be.
          staffing: z
            .object({ people: z.array(z.object({ id: z.uuid(), name: z.string(), roleLabel: z.string(), going: z.boolean().nullable() })), groups: z.array(z.object({ number: z.number(), label: z.string(), staff: z.array(z.uuid()) })) })
            .nullable()
            .default(null),
          // How many of the match's tactics the caller may see: all of them for the staff, the shared ones for a family.
          tactics: z.number().default(0),
          // A social or a fundraiser: the cost, the link to pay and the money raised. Null for every other kind of event.
          gathering: Gathering.nullable().default(null),
          // The team's staff may change or remove the event.
          canManage: z.boolean().default(false),
          // The event as it was typed, for the staff's edit form.
          entered: z.object({ type: z.string(), title: z.string(), kit: z.enum(["home", "away", "training"]).default("home") }).nullable().default(null),
        }),
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("events").select(`${EVENT_COLUMNS}, game_format, lineup_shared, cost, pay_link, raising_for, raise_target, raise_total`).eq("id", input.id).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Event not found");
          const event = found.data as EventRow & { game_format: string | null; lineup_shared: boolean | null } & GatheringRow;

          const caller = await loadCaller(supabase, userId);
          requireEventAccess(caller, event);
          const [replies, byTeam, tactics] = await Promise.all([
            loadReplies(supabase, caller, [event.id]),
            teamView(supabase, caller, event.team_id),
            supabase.from("event_tactics").select("id").eq("event_id", event.id).limit(50),
          ]);
          // What the staff said about this match goes before the team's own setting. They always see it themselves.
          const view = { ...byTeam, lineup: byTeam.staff || (event.lineup_shared ?? byTeam.lineup) };

          const needSquad = view.staff || view.lineup;
          const people = needSquad ? await squadFor(supabase, event.team_id, event.id) : null;
          const pickable = new Set(people?.pickable);
          const [answers, squad, selections, team, shown, picked, teamRows, privacy, staff] = await Promise.all([
            view.staff
              ? supabase.from("event_availability").select("player_id, status").eq("event_id", event.id).eq("role", "player")
              : Promise.resolve({ data: [], error: null }),
            needSquad
              ? supabase.from("players").select("id, name, squad_number, type, status, team_id").in("id", people?.all ?? [])
              : Promise.resolve({ data: [], error: null }),
            view.lineup
              ? supabase
                  .from("event_selections")
                  .select("team_number, period_number, formation, player_positions, substitute_players, captain_id, performance_category_id, duration_minutes, staff_selection")
                  .eq("event_id", event.id)
                  .eq("team_id", event.team_id)
                  .order("team_number")
                  .order("period_number")
              : Promise.resolve({ data: [], error: null }),
            supabase.from("teams").select("name, game_format, kit_designs").eq("id", event.team_id).maybeSingle(),
            playerNames(supabase, view.staff ? [event.team_id] : []),
            playerNames(supabase, view.lineup ? [event.team_id] : [], "picking"),
            supabase.from("event_teams").select("team_number, start_time, meeting_time").eq("event_id", event.id).eq("team_id", event.team_id),
            view.staff && isMatchType(event.event_type)
              ? supabase.from("team_privacy_settings").select("hide_formation_from_parents, hide_formation_from_players").eq("team_id", event.team_id).maybeSingle()
              : null,
            view.staff ? staffFor(supabase, event.team_id, event.id) : null,
          ]);
          if (answers.error) throw answers.error;
          if (squad.error) throw squad.error;
          if (selections.error) throw selections.error;
          if (team.error) throw team.error;
          if (teamRows.error) throw teamRows.error;
          if (privacy?.error) throw privacy.error;

          const byId = new Map(squad.data.map((player) => [player.id, player]));
          const person = (id: string | null | undefined) => {
            const player = id ? byId.get(id) : undefined;
            return player ? { name: picked(player), squadNumber: player.squad_number, goalkeeper: player.type === "goalkeeper" } : null;
          };

          let squadReplies: z.input<typeof SquadReplies> | null = null;
          let squadAnswers: z.input<typeof SquadAnswer>[] = [];
          if (view.staff) {
            const replied = new Map(answers.data.map((row) => [row.player_id, goingFromStatus(row.status)]));
            squadAnswers = squad.data
              .filter((player) => pickable.has(player.id))
              .map((player) => ({ name: shown(player), squadNumber: player.squad_number, going: replied.get(player.id) ?? null }))
              .sort((a, b) => a.squadNumber - b.squadNumber);
            const going = squadAnswers.filter((answer) => answer.going === true).length;
            const out = squadAnswers.filter((answer) => answer.going === false).length;
            squadReplies = { going, out, waiting: squadAnswers.length - going - out };
          }

          const lineups: z.input<typeof Lineup>[] = [];
          const teamLabels = new Map<number, string>();
          if (selections.data.length > 0) {
            const categoryIds = [...new Set(selections.data.map((row) => row.performance_category_id).filter((id): id is string => !!id))];
            const categories =
              categoryIds.length > 0
                ? await supabase.from("performance_categories").select("id, name").in("id", categoryIds)
                : { data: [], error: null };
            if (categories.error) throw categories.error;
            const several = new Set(selections.data.map((row) => row.team_number)).size > 1;
            // Where each team stood in the period before, to say who has come on for whom.
            const stood = new Map<number | null, Standing[]>();
            for (const row of selections.data) {
              const placed = (Array.isArray(row.player_positions) ? row.player_positions : []) as Placed[];
              const standing = placed.flatMap((spot) => {
                const playerId = spot.playerId ?? spot.player_id;
                return playerId && !spot.isSubstitute ? [{ playerId, x: typeof spot.x === "number" ? spot.x : 50, y: typeof spot.y === "number" ? spot.y : 50 }] : [];
              });
              const earlier = stood.get(row.team_number);
              const cameOnFor = earlier ? replacedBy(earlier, standing) : new Map<string, string>();
              if (standing.length > 0) stood.set(row.team_number, standing);
              const starters = placed.flatMap((spot) => {
                const id = spot.playerId ?? spot.player_id;
                const who = person(id);
                if (!who || spot.isSubstitute) return [];
                return [
                  {
                    ...who,
                    position: spot.abbreviation ?? spot.position ?? "",
                    x: typeof spot.x === "number" ? spot.x : 50,
                    y: typeof spot.y === "number" ? spot.y : 50,
                    captain: id === row.captain_id,
                    replaced: person(id ? cameOnFor.get(id) : null)?.name ?? null,
                  },
                ];
              });
              const substitutes = (Array.isArray(row.substitute_players) ? (row.substitute_players as unknown[]) : []).flatMap((id) => {
                const who = typeof id === "string" ? person(id) : null;
                return who ? [who] : [];
              });
              const category = categories.data.find((one) => one.id === row.performance_category_id)?.name;
              if (category && row.team_number !== null) teamLabels.set(row.team_number, category);
              if (starters.length === 0 && substitutes.length === 0) continue;
              const label = category ?? (several ? `Team ${row.team_number}` : "Line-up");
              let lineup = lineups.find((existing) => existing.label === label);
              if (!lineup) {
                lineup = { label, periods: [] };
                lineups.push(lineup);
              }
              lineup.periods.push({
                number: row.period_number,
                formation: row.formation,
                minutes: row.duration_minutes,
                captain: person(row.captain_id)?.name ?? null,
                starters,
                substitutes,
              });
            }
          }

          const groups = new Map<number, string[]>();
          for (const row of selections.data) if (!groups.has(row.team_number ?? 1)) groups.set(row.team_number ?? 1, staffIds(row.staff_selection));
          if (groups.size === 0) groups.set(1, []);
          const group = isMatchType(event.event_type) ? "Team" : "Group";

          return {
            staffing: staff ? { people: staff.map(({ userId: _account, ...one }) => one), groups: [...groups].map(([number, ids]) => ({ number, label: teamLabels.get(number) ?? `${group} ${number}`, staff: ids })) } : null,
            fixture: toFixture(event, caller, replies, view.scores),
            squadReplies,
            squadAnswers,
            lineups,
            lineupSeenBy: privacy ? lineupSeenBy(event.lineup_shared, privacy.data) : null,
            lineupLook:
              lineups.length > 0 && team.data
                ? { teamName: team.data.name, gameFormat: event.game_format ?? team.data.game_format, ...lineupKits(team.data.kit_designs, event.kit_selection) }
                : null,
            kitLook: isMatchType(event.event_type) && team.data?.kit_designs ? lineupKits(team.data.kit_designs, event.kit_selection).kit : null,
            times: teamTimes(event, teamRows.data, teamLabels),
            // An extra: the match still opens without it.
            tactics: tactics.data?.length ?? 0,
            gathering: isGathering(event.event_type) ? fromRow(event) : null,
            canManage: view.staff,
            entered: view.staff ? { type: event.event_type, title: event.title, kit: (["home", "away", "training"] as const).find((key) => key === event.kit_selection) ?? "home" } : null,
          };
        },
      }),
    ),
  },
});
