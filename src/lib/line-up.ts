import type { PickedPeriod, PickedTeam } from '@/lib/selection';
import { positionGroup, positionShort } from '@/lib/phone-rules';
import type { FormationConfig } from '@/utils/formationUtils';

/** A picked team as the website holds it: the phone's, and the staff who go with it. */
export interface TeamPick extends PickedTeam {
  staff: string[];
}

/** One saved row of `event_selections`, as far as picking a team reads it. */
export interface SavedPeriod {
  team_number: number | null;
  period_number: number;
  formation: string;
  duration_minutes: number;
  captain_id: string | null;
  performance_category_id: string | null;
  player_positions: unknown;
  substitute_players: unknown;
  staff_selection: unknown;
}

interface SavedSpot {
  x?: number;
  y?: number;
  playerId?: string;
  player_id?: string;
  position?: string;
  isSubstitute?: boolean;
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Everyone picked in a period, on the pitch or the bench. */
export const pickedIn = (period: PickedPeriod): string[] => [...period.starters.map((starter) => starter.playerId), ...period.substitutes];
export const pickedFor = (team: PickedTeam): string[] => [...new Set(team.periods.flatMap(pickedIn))];

/**
 * A saved period put on its formation: each player in the position of the same name, or else the nearest free one.
 * Anyone left without a place goes to the bench, so opening and saving a team never loses a player.
 */
export function readPeriod(row: SavedPeriod, formations: readonly FormationConfig[]): PickedPeriod {
  const formation = formations.find((option) => option.id === row.formation) ?? formations[0];
  const positions = formation?.positions ?? [];
  const taken = new Set<number>();
  const seen = new Set<string>();
  const starters: PickedPeriod['starters'] = [];
  const bench: string[] = [];
  const unnamed: { id: string; spot: SavedSpot }[] = [];
  const place = (slot: number, playerId: string) => {
    taken.add(slot);
    starters.push({ slot, playerId });
  };
  for (const spot of list(row.player_positions) as SavedSpot[]) {
    const id = spot.playerId ?? spot.player_id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (spot.isSubstitute) {
      bench.push(id);
      continue;
    }
    const slot = positions.findIndex((position, index) => !taken.has(index) && position.position === spot.position);
    if (slot < 0) unnamed.push({ id, spot });
    else place(slot, id);
  }
  // After everyone whose position has kept its name, so nobody takes a place that was somebody else's.
  for (const { id, spot } of unnamed) {
    const away = (index: number) => (positions[index]!.x - (spot.x ?? 50)) ** 2 + (positions[index]!.y - (spot.y ?? 50)) ** 2;
    const free = positions.map((_, index) => index).filter((index) => !taken.has(index));
    if (free.length === 0) bench.push(id);
    else place(free.reduce((best, index) => (away(index) < away(best) ? index : best)), id);
  }
  for (const id of list(row.substitute_players)) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    seen.add(id);
    bench.push(id);
  }
  return { number: row.period_number, formation: formation?.id ?? row.formation, minutes: row.duration_minutes, starters, substitutes: bench };
}

export const emptyPeriod = (formation: string, minutes: number): PickedPeriod => ({ number: 1, formation, minutes, starters: [], substitutes: [] });

interface ReadInput {
  rows: readonly SavedPeriod[];
  /** Players put in a squad on the website before their team was saved. */
  squads: readonly { player_id: string; team_number: number | null }[];
  /** `events.teams`: numbers once a team has been saved, categories or names before that. */
  eventTeams: unknown;
  formations: readonly FormationConfig[];
  startWith: string;
  minutes: number;
}

/** The teams of a match as saved, with an empty one for each that was planned and not picked yet. */
export function readTeams({ rows, squads, eventTeams, formations, startWith, minutes }: ReadInput): TeamPick[] {
  const planned = list(eventTeams).map(String);
  const numbers = planned.length > 0 && planned.every((entry) => /^\d{1,2}$/.test(entry)) ? planned.map(Number) : planned.map((_, index) => index + 1);
  const wanted = [...new Set([...numbers, ...rows.map((row) => row.team_number ?? 1), ...squads.map((row) => row.team_number ?? 1)])].sort((a, b) => a - b);
  return (wanted.length > 0 ? wanted : [1]).map((number) => {
    const saved = rows.filter((row) => (row.team_number ?? 1) === number);
    const [first] = saved;
    const team: TeamPick = {
      number,
      categoryId: first?.performance_category_id ?? null,
      captainId: first?.captain_id ?? null,
      periods: saved.length > 0 ? saved.map((row) => readPeriod(row, formations)).sort((a, b) => a.number - b.number) : [emptyPeriod(startWith, minutes)],
      staff: (list(first?.staff_selection) as { staffId?: string; id?: string }[]).flatMap((one) => one.staffId ?? one.id ?? []),
    };
    // Once a team has been picked, that is who is in it: a player since taken out on a phone must not come back.
    if (pickedFor(team).length > 0) return team;
    const waiting = squads.filter((row) => (row.team_number ?? 1) === number).map((row) => row.player_id);
    const [opening, ...rest] = team.periods;
    return waiting.length > 0 && opening ? { ...team, periods: [{ ...opening, substitutes: [...new Set(waiting)] }, ...rest] } : team;
  });
}

/** The rows a team is saved as: the same record the phone writes. */
export function rowsFor(team: TeamPick, eventId: string, teamId: string, formations: readonly FormationConfig[]) {
  const picked = new Set(pickedFor(team));
  return team.periods.map((period) => {
    const positions = formations.find((option) => option.id === period.formation)?.positions ?? [];
    return {
      event_id: eventId,
      team_id: teamId,
      team_number: team.number,
      period_number: period.number,
      formation: period.formation,
      duration_minutes: period.minutes,
      captain_id: team.captainId && picked.has(team.captainId) ? team.captainId : null,
      performance_category_id: team.categoryId,
      player_positions: period.starters.flatMap((starter) => {
        const position = positions[starter.slot];
        return position
          ? [{ playerId: starter.playerId, player_id: starter.playerId, position: position.position, abbreviation: positionShort(position.position), positionGroup: positionGroup(position.position), x: position.x, y: position.y, isSubstitute: false, minutes: period.minutes }]
          : [];
      }),
      substitute_players: period.substitutes,
      staff_selection: team.staff.map((staffId) => ({ staffId })),
    };
  });
}
