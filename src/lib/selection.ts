/**
 * The moves of picking a team. Everything from `placeOf` down is the same text as expo/lib/selection.ts, so a shirt
 * dropped on the website lands where it would on the phone; src/test/line-up.test.ts fails when they differ.
 */
export interface PickedPeriod {
  number: number;
  formation: string;
  minutes: number;
  /** `slot` is the index of a position in the formation's list. */
  starters: { slot: number; playerId: string }[];
  substitutes: string[];
}
export interface PickedTeam {
  number: number;
  categoryId: string | null;
  captainId: string | null;
  periods: PickedPeriod[];
}

/** Where a player stands in a period: a slot on the pitch, the bench, or not picked. */
export function placeOf(period: PickedPeriod, playerId: string): { slot: number } | "bench" | null {
  const starter = period.starters.find((entry) => entry.playerId === playerId);
  if (starter) return { slot: starter.slot };
  return period.substitutes.includes(playerId) ? "bench" : null;
}

const without = (period: PickedPeriod, playerId: string): PickedPeriod => ({
  ...period,
  starters: period.starters.filter((entry) => entry.playerId !== playerId),
  substitutes: period.substitutes.filter((id) => id !== playerId),
});

/** Where a player is dropped: a position, on top of someone on the bench, or on the bench itself. */
export type Drop = { slot: number } | { benchPlayer: string } | "bench";

const swappedIn = (ids: string[], out: string, into: string) => ids.map((id) => (id === out ? into : id));

/**
 * Puts a player where they were dropped. Two players who are both picked change places, on the pitch or with the bench;
 * someone who wasn't picked yet sends whoever stood there to the bench.
 */
export function dropPlayer(period: PickedPeriod, playerId: string, to: Drop): PickedPeriod {
  const from = placeOf(period, playerId);
  if (to === "bench") return from === "bench" ? period : { ...without(period, playerId), substitutes: [...period.substitutes, playerId] };
  if ("benchPlayer" in to) {
    // Onto a substitute: that player takes the position. Between two on the bench there is nothing to change.
    return from && from !== "bench" && to.benchPlayer !== playerId ? dropPlayer(period, to.benchPlayer, from) : period;
  }
  const there = period.starters.find((entry) => entry.slot === to.slot)?.playerId;
  if (there === playerId) return period;
  if (!there) return { ...without(period, playerId), starters: [...without(period, playerId).starters, { slot: to.slot, playerId }] };
  if (from && from !== "bench") {
    return { ...period, starters: period.starters.map((entry) => (entry.playerId === playerId ? { ...entry, playerId: there } : entry.playerId === there ? { ...entry, playerId } : entry)) };
  }
  return {
    ...period,
    starters: period.starters.map((entry) => (entry.slot === to.slot ? { ...entry, playerId } : entry)),
    substitutes: from === "bench" ? swappedIn(period.substitutes, playerId, there) : [...period.substitutes, there],
  };
}

/** How long each picked player is on the pitch across a team's periods, longest first. */
export function minutesOf(team: PickedTeam): { playerId: string; minutes: number }[] {
  const minutes = new Map<string, number>();
  for (const period of team.periods) {
    for (const { playerId } of period.starters) minutes.set(playerId, (minutes.get(playerId) ?? 0) + period.minutes);
    for (const playerId of period.substitutes) if (!minutes.has(playerId)) minutes.set(playerId, 0);
  }
  return [...minutes].map(([playerId, total]) => ({ playerId, minutes: total })).sort((a, b) => b.minutes - a.minutes);
}

/** A tap on a player with no position chosen: not picked goes to the bench, anyone picked comes out. */
export function toggleBench(period: PickedPeriod, playerId: string): PickedPeriod {
  const next = without(period, playerId);
  return placeOf(period, playerId) === null ? { ...next, substitutes: [...next.substitutes, playerId] } : next;
}

/** A change of formation keeps players in the positions the new shape still has, by number; the rest go to the bench. */
export function withFormation(period: PickedPeriod, formation: string, slots: number): PickedPeriod {
  const kept = period.starters.filter((entry) => entry.slot < slots);
  const dropped = period.starters.filter((entry) => entry.slot >= slots).map((entry) => entry.playerId);
  return { ...period, formation, starters: kept, substitutes: [...period.substitutes, ...dropped] };
}

/** The periods in order, numbered from one with no gaps. */
const numbered = (periods: PickedPeriod[]): PickedPeriod[] => periods.map((period, index) => ({ ...period, number: index + 1 }));

/** Takes out one period; the ones after it move up. A team always keeps its first. */
export const withoutPeriod = (periods: PickedPeriod[], index: number): PickedPeriod[] => (index < 1 ? periods : numbered(periods.filter((_, at) => at !== index)));

/** Puts a period back where it was, whatever has been changed in the others since. */
export const withPeriod = (periods: PickedPeriod[], index: number, period: PickedPeriod): PickedPeriod[] => numbered([...periods.slice(0, index), period, ...periods.slice(index)]);
