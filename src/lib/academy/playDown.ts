import { addDays, dayText } from './rules';

export interface PlayDownRow {
  player_id: string;
  status: string;
  submitted_on: string;
  expires_on: string | null;
}

/**
 * Why each player may not play down an age group on a match day, from the newest application recorded for them.
 * A player with none recorded is not here: the app can't tell that they are playing down. An ended or declined
 * application is mentioned for three months, after which it says nothing useful.
 */
export function playDownProblems(rows: PlayDownRow[], day: string): Map<string, string> {
  const newest = new Map<string, PlayDownRow>();
  for (const row of rows) {
    const seen = newest.get(row.player_id);
    if (!seen || row.submitted_on >= seen.submitted_on) newest.set(row.player_id, row);
  }
  const problems = new Map<string, string>();
  const recent = addDays(day, -92);
  for (const [player, row] of newest) {
    if (row.status === 'submitted') problems.set(player, "can't play down yet, waiting for approval");
    else if (row.status === 'declined' && row.submitted_on >= recent) problems.set(player, "can't play down, the application was declined");
    else if (row.status === 'approved' && row.expires_on && row.expires_on < day && row.expires_on >= recent) problems.set(player, `can't play down, approval ended ${dayText(row.expires_on)}`);
  }
  return problems;
}
