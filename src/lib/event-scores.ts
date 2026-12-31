import type { DatabaseEvent } from '@/types/event';

export type Outcome = 'win' | 'draw' | 'loss';
export interface TeamScore { teamNumber: number; name: string | null; ours: number; theirs: number; outcome: Outcome }

export const isMatch = (event: Pick<DatabaseEvent, 'event_type'>) => ['match', 'fixture', 'friendly'].includes(event.event_type);

const outcomeOf = (ours: number, theirs: number): Outcome => (ours > theirs ? 'win' : ours < theirs ? 'loss' : 'draw');

/** Every team's score in a match, ours first. `names` is what each team of the match is called, by its number. */
export function scoresOf(event: DatabaseEvent, names: Record<string, string> = {}): TeamScore[] {
  const saved = event.scores as Record<string, unknown> | null | undefined;
  if (!saved || !isMatch(event)) return [];
  const found: TeamScore[] = [];
  for (let number = 1; saved[`team_${number}`] !== undefined && saved[`team_${number}`] !== null; number++) {
    const ours = Number(saved[`team_${number}`]), theirs = Number(saved[`opponent_${number}`] ?? 0);
    found.push({ teamNumber: number, name: names[number] ?? (saved[`team_${number}_name`] as string | undefined) ?? null, ours, theirs, outcome: outcomeOf(ours, theirs) });
  }
  if (found.length === 0 && typeof saved['home'] === 'number' && typeof saved['away'] === 'number') {
    const [ours, theirs] = event.is_home ? [saved['home'], saved['away']] : [saved['away'], saved['home']];
    found.push({ teamNumber: 1, name: names[1] ?? null, ours, theirs, outcome: outcomeOf(ours, theirs) });
  }
  return found;
}

/** The colour a whole match is marked with: the result they share, or a draw's when a split squad's teams differ. */
export const overall = (scores: TeamScore[]): Outcome | null =>
  scores.length === 0 ? null : scores.every((score) => score.outcome === scores[0]!.outcome) ? scores[0]!.outcome : 'draw';

const kinds: Record<string, string> = { training: 'Training', match: 'Match', fixture: 'League match', friendly: 'Friendly', tournament: 'Tournament', festival: 'Festival', social: 'Social', fundraising: 'Fundraising', travel: 'Travel', trip: 'Trip' };
export const kindOf = (type: string) => kinds[type] ?? type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ');

/** "v Castle Park" for a match with an opponent, or the event's own title. */
export const headlineOf = (event: DatabaseEvent) => (isMatch(event) && event.opponent ? `v ${event.opponent}` : event.title);
