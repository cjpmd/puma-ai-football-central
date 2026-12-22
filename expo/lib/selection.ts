import type { GetSelectionOutput } from "./api.gen";

export type Selection = GetSelectionOutput;
export type PickedTeam = Selection["teams"][number];
export type PickedPeriod = PickedTeam["periods"][number];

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

/** Puts a player in a position. Whoever stood there goes to the bench; the player leaves wherever they were. */
export function placeInSlot(period: PickedPeriod, slot: number, playerId: string): PickedPeriod {
  const displaced = period.starters.find((entry) => entry.slot === slot && entry.playerId !== playerId)?.playerId;
  let next = without(period, playerId);
  if (displaced) next = { ...without(next, displaced), substitutes: [...next.substitutes.filter((id) => id !== displaced), displaced] };
  return { ...next, starters: [...next.starters, { slot, playerId }] };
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
