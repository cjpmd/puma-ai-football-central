export type Outcome = "win" | "draw" | "loss";
interface Score {
  scored: number;
  conceded: number;
}

export const OUTCOME = { win: { letter: "W", word: "Won" }, draw: { letter: "D", word: "Drew" }, loss: { letter: "L", word: "Lost" } } as const;

export const outcomeOf = ({ scored, conceded }: Score): Outcome => (scored > conceded ? "win" : scored < conceded ? "loss" : "draw");

/** How an event went for all its teams: their shared result, or null when they differ or nothing was scored. */
export function eventOutcome(scores: readonly Score[]): Outcome | null {
  const all = new Set(scores.map(outcomeOf));
  return all.size === 1 ? [...all][0]! : null;
}
