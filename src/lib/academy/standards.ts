import { quarterStart } from './growth';
import { seasonOf } from './rules';

export type StandardState = 'current' | 'on_track' | 'action' | 'none';
export interface Counted {
  text: string;
  state: StandardState;
}

/** Assessments held with a parent this season: enough for everyone, still time, or not. */
export function countParentReviews(playerIds: string[], reviews: { player_id: string; with_parent: boolean; coach_signed_at: string | null }[], target: number, today: string): Counted {
  const season = seasonOf(today);
  const held = (id: string) => reviews.filter((review) => review.player_id === id && review.with_parent && review.coach_signed_at !== null && review.coach_signed_at.slice(0, 10) >= season.from).length;
  if (playerIds.length === 0) return { text: 'No players yet', state: 'none' };
  const done = playerIds.filter((id) => held(id) >= target).length;
  const started = playerIds.filter((id) => held(id) >= 1).length;
  if (done === playerIds.length) return { text: `All ${done} players have had ${target}`, state: 'current' };
  // By the new year everyone should have had at least one of the two.
  const late = today >= `${season.to.slice(0, 4)}-01-01` && started < playerIds.length;
  return { text: `${done} of ${playerIds.length} players have had ${target}, ${started} at least one`, state: late ? 'action' : 'on_track' };
}

export function countGrowth(playerIds: string[], rows: { player_id: string; measured_on: string }[], today: string): Counted {
  if (playerIds.length === 0) return { text: 'No players yet', state: 'none' };
  const from = quarterStart(today);
  const done = playerIds.filter((id) => rows.some((row) => row.player_id === id && row.measured_on >= from)).length;
  if (done === playerIds.length) return { text: `All ${done} players measured this quarter`, state: 'current' };
  return { text: `${done} of ${playerIds.length} players measured this quarter`, state: done === 0 ? 'action' : 'on_track' };
}

/** Evidence someone wrote: current until its date, with a month's warning. */
export function writtenState(currentUntil: string | null, today: string, soon: string): StandardState {
  if (!currentUntil) return 'current';
  if (currentUntil < today) return 'action';
  return currentUntil <= soon ? 'on_track' : 'current';
}

const cell = (value: string) => {
  // A leading =, +, - or @ would run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};
export const toCsv = (rows: string[][]): string => rows.map((row) => row.map(cell).join(',')).join('\r\n');
