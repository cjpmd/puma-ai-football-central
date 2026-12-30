import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { playDownProblems } from "@/lib/academy/playDown";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { LineupLook } from "@/lib/api-schemas/phone";
import { askStaff, staffFor, staffIds } from "@/lib/match-staff";
import { squadFor } from "@/lib/squad";
import { loadCaller, playerNames, requireTeamStaff } from "@/lib/phone-data.server";
import { goingFromStatus, lineupKits, periodProblem, positionGroup, positionShort } from "@/lib/phone-rules";
import { formations as allFormations } from "@/utils/formationUtils";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Period = z.object({
  number: z.number(),
  formation: z.string(),
  minutes: z.number(),
  // slot is the index of a position in the formation's list.
  starters: z.array(z.object({ slot: z.number(), playerId: z.uuid() })),
  substitutes: z.array(z.uuid()),
});
const Team = z.object({ number: z.number(), categoryId: z.uuid().nullable(), captainId: z.uuid().nullable(), periods: z.array(Period), staff: z.array(z.uuid()).default([]) });

const Selection = z.object({
  eventId: z.uuid(),
  title: z.string(),
  gameFormat: z.string(),
  defaultMinutes: z.number(),
  formations: z.array(z.object({ id: z.string(), positions: z.array(z.object({ name: z.string(), short: z.string(), x: z.number(), y: z.number() })) })),
  categories: z.array(z.object({ id: z.uuid(), name: z.string() })),
  // going: the player's reply to this event; null when there is none yet. playDown: why an academy player may not play
  // down an age group on the day; null when nothing stands in the way or nothing is recorded.
  squad: z.array(z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), goalkeeper: z.boolean(), going: z.boolean().nullable(), fitness: z.string().nullable(), playDown: z.string().nullable().default(null) })),
  teams: z.array(Team),
  // Who from the team's staff can be put down for the match.
  staff: z.array(z.object({ id: z.uuid(), name: z.string(), roleLabel: z.string(), going: z.boolean().nullable() })).default([]),
  look: LineupLook,
});

interface Placed {
  x?: number;
  y?: number;
  playerId?: string;
  player_id?: string;
  position?: string;
  isSubstitute?: boolean;
}

async function loadSelection(supabase: Db, userId: string, eventId: string): Promise<z.input<typeof Selection>> {
  const found = await supabase.from("events").select("id, team_id, title, date, event_type, game_format, game_duration, kit_selection").eq("id", eventId).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) throw apiError(404, "Event not found");
  const event = found.data;
  requireTeamStaff(await loadCaller(supabase, userId), event.team_id);

  const people = await squadFor(supabase, event.team_id, eventId);
  const [team, players, replies, rows, categories, shown, staff] = await Promise.all([
    supabase.from("teams").select("name, game_format, game_duration, kit_designs").eq("id", event.team_id).maybeSingle(),
    supabase.from("players").select("id, name, squad_number, type, status, availability, team_id").in("id", people.pickable).order("squad_number").limit(300),
    supabase.from("event_availability").select("player_id, status").eq("event_id", eventId).eq("role", "player"),
    supabase
      .from("event_selections")
      .select("team_number, period_number, formation, player_positions, substitute_players, captain_id, performance_category_id, duration_minutes, staff_selection")
      .eq("event_id", eventId)
      .eq("team_id", event.team_id)
      .order("team_number")
      .order("period_number"),
    supabase.from("performance_categories").select("id, name").eq("team_id", event.team_id).order("name"),
    playerNames(supabase, [event.team_id], "picking"),
    staffFor(supabase, event.team_id, eventId),
  ]);
  for (const result of [team, players, replies, rows, categories]) if (result.error) throw result.error;

  const gameFormat = event.game_format ?? team.data?.game_format ?? "11-a-side";
  const formations = (allFormations[gameFormat] ?? allFormations["11-a-side"] ?? []).map((formation) => ({
    id: formation.id,
    positions: formation.positions.map((spot) => ({ name: spot.position, short: positionShort(spot.position), x: spot.x, y: spot.y })),
  }));
  const fallback = formations[0];
  const squad = players.data ?? [];
  const inSquad = new Set(squad.map((player) => player.id));
  const replied = new Map((replies.data ?? []).map((row) => [row.player_id, goingFromStatus(row.status)]));
  const defaultMinutes = event.game_duration ?? team.data?.game_duration ?? 90;

  // Picking a team still works when this can't be read.
  const applied = await supabase.from("academy_play_down").select("player_id, status, submitted_on, expires_on").in("player_id", [...inSquad]);
  const playDown = event.event_type === "training" ? new Map<string, string>() : playDownProblems(applied.data ?? [], event.date.slice(0, 10));

  const teams: z.input<typeof Team>[] = [];
  for (const row of rows.data ?? []) {
    const number = row.team_number ?? 1;
    let entry = teams.find((existing) => existing.number === number);
    if (!entry) {
      entry = { number, categoryId: row.performance_category_id, captainId: row.captain_id && inSquad.has(row.captain_id) ? row.captain_id : null, periods: [], staff: staffIds(row.staff_selection) };
      teams.push(entry);
    }
    const formation = formations.find((option) => option.id === row.formation) ?? fallback;
    if (!formation) continue;
    const used = new Set<number>();
    const starters: { slot: number; playerId: string }[] = [];
    for (const spot of (Array.isArray(row.player_positions) ? row.player_positions : []) as Placed[]) {
      const playerId = spot.playerId ?? spot.player_id;
      if (!playerId || !inSquad.has(playerId) || spot.isSubstitute) continue;
      // The saved position by name; failing that, the nearest free position on the pitch.
      let slot = formation.positions.findIndex((position, index) => !used.has(index) && position.name === spot.position);
      if (slot < 0) {
        let best = Infinity;
        formation.positions.forEach((position, index) => {
          if (used.has(index)) return;
          const distance = (position.x - (spot.x ?? 50)) ** 2 + (position.y - (spot.y ?? 50)) ** 2;
          if (distance < best) {
            best = distance;
            slot = index;
          }
        });
      }
      if (slot < 0) continue;
      used.add(slot);
      starters.push({ slot, playerId });
    }
    const onPitch = new Set(starters.map((starter) => starter.playerId));
    const substitutes = (Array.isArray(row.substitute_players) ? (row.substitute_players as unknown[]) : []).filter(
      (id): id is string => typeof id === "string" && inSquad.has(id) && !onPitch.has(id),
    );
    entry.periods.push({ number: row.period_number, formation: formation.id, minutes: row.duration_minutes, starters, substitutes: [...new Set(substitutes)] });
  }

  return {
    eventId,
    title: event.title,
    gameFormat,
    defaultMinutes,
    formations,
    categories: categories.data ?? [],
    squad: squad.map((player) => ({
      id: player.id,
      // A coach picking from two squads needs to see whose player this is.
      name: people.from.has(player.id) ? `${shown(player)} (${people.from.get(player.id)})` : shown(player),
      squadNumber: player.squad_number,
      goalkeeper: player.type === "goalkeeper",
      going: replied.get(player.id) ?? null,
      fitness: player.availability,
      playDown: playDown.get(player.id) ?? null,
    })),
    teams,
    staff: staff.map(({ userId: _account, ...person }) => person),
    look: { teamName: team.data?.name ?? "", gameFormat, ...lineupKits(team.data?.kit_designs, event.kit_selection) },
  };
}

export const Route = createFileRoute("/api/public/selection")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSelection",
        summary: "The team picked for an event, with the squad, their replies and the formations for the team's game format; the team's staff only",
        input: z.object({ eventId: z.uuid() }),
        output: Selection,
        handler: ({ input, supabase, userId }) => loadSelection(supabase, userId, input.eventId),
      }),
      apiPost({
        name: "saveSelection",
        summary: "Saves the teams picked for an event: each period's formation, who plays where, the bench and the captain",
        input: z.object({
          eventId: z.uuid(),
          teams: z
            .array(
              z.object({
                number: z.number().int().min(1).max(8),
                categoryId: z.uuid().nullable(),
                captainId: z.uuid().nullable(),
                // Left out by builds from before staff could be put down: what was saved then stays.
                staff: z.array(z.uuid()).max(40).optional(),
                periods: z
                  .array(
                    z.object({
                      number: z.number().int().min(1).max(12),
                      formation: z.string().min(1).max(40),
                      minutes: z.number().int().min(1).max(200),
                      starters: z.array(z.object({ slot: z.number().int().min(0).max(20), playerId: z.uuid() })).max(20),
                      substitutes: z.array(z.uuid()).max(40),
                    }),
                  )
                  .min(1)
                  .max(12),
              }),
            )
            .min(1)
            .max(8),
        }),
        output: Selection,
        handler: async ({ input, supabase, userId }) => {
          const current = await loadSelection(supabase, userId, input.eventId);
          const found = await supabase.from("events").select("team_id").eq("id", input.eventId).single();
          if (found.error) throw found.error;
          const teamId = found.data.team_id;
          const squad = new Set(current.squad.map((player) => player.id));

          const listed = await staffFor(supabase, teamId, input.eventId);
          const staffBefore = new Map(current.teams.map((team) => [team.number, team.staff ?? []]));
          // Somebody put down who has since left the team stays in the record.
          const staffKnown = new Set([...listed.map((person) => person.id), ...[...staffBefore.values()].flat()]);

          const rows = [];
          const keep = new Set<string>();
          for (const team of input.teams) {
            if (input.teams.filter((other) => other.number === team.number).length > 1) throw apiError(400, "Two teams have the same number");
            const staff = [...new Set(team.staff ?? staffBefore.get(team.number) ?? [])];
            if (staff.some((id) => !staffKnown.has(id))) throw apiError(400, "Someone who is not on this team's staff was put down");
            for (const period of team.periods) {
              if (team.periods.filter((other) => other.number === period.number).length > 1) throw apiError(400, "Two periods have the same number");
              const formation = current.formations.find((option) => option.id === period.formation);
              if (!formation) throw apiError(400, "That formation is not one for this team's game format");
              const problem = periodProblem(period, formation.positions.length, squad);
              if (problem) throw apiError(400, problem);
              keep.add(`${team.number}|${period.number}`);
              rows.push({
                event_id: input.eventId,
                team_id: teamId,
                team_number: team.number,
                period_number: period.number,
                formation: formation.id,
                duration_minutes: period.minutes,
                captain_id: team.captainId && squad.has(team.captainId) ? team.captainId : null,
                performance_category_id: team.categoryId,
                // The same record the website writes, so both read each other's selections.
                player_positions: period.starters.map((starter) => {
                  const position = formation.positions[starter.slot];
                  return {
                    playerId: starter.playerId,
                    player_id: starter.playerId,
                    position: position?.name ?? "",
                    abbreviation: position?.short ?? "",
                    positionGroup: positionGroup(position?.name ?? ""),
                    x: position?.x ?? 50,
                    y: position?.y ?? 50,
                    isSubstitute: false,
                    minutes: period.minutes,
                  };
                }) as NonNullable<Json>,
                substitute_players: period.substitutes as Json,
                staff_selection: staff.map((staffId) => ({ staffId })) as Json,
              });
            }
          }

          const saved = await supabase.from("event_selections").upsert(rows, { onConflict: "event_id,team_id,team_number,period_number", ignoreDuplicates: false }).select("id");
          if (saved.error?.code === "42501" || (!saved.error && saved.data.length === 0)) throw apiError(403, "Only the team's manager and coaches can pick the team");
          if (saved.error) throw saved.error;

          // Teams and periods taken out of the selection go from the record too.
          const existing = await supabase.from("event_selections").select("id, team_number, period_number").eq("event_id", input.eventId).eq("team_id", teamId);
          if (existing.error) throw existing.error;
          const gone = existing.data.filter((row) => !keep.has(`${row.team_number ?? 1}|${row.period_number}`)).map((row) => row.id);
          if (gone.length > 0) {
            const removed = await supabase.from("event_selections").delete().in("id", gone);
            if (removed.error) throw removed.error;
          }
          const had = new Set([...staffBefore.values()].flat());
          const joining = new Set(input.teams.flatMap((team) => team.staff ?? []).filter((id) => !had.has(id)));
          await askStaff(supabase, input.eventId, listed.filter((person) => joining.has(person.id)));
          const noted = await supabase.from("events").update({ teams: input.teams.map((team) => String(team.number)) as Json }).eq("id", input.eventId);
          if (noted.error) console.error("event team list not updated", noted.error.message);

          return loadSelection(supabase, userId, input.eventId);
        },
      }),
    ),
  },
});
