/** The four nations Origin is used in. Each has its own association, heading guidance and small-sided formats. */
export const nations = ['scotland', 'england', 'wales', 'northern_ireland'] as const;
export type Nation = (typeof nations)[number];
export const nationLabel: Record<Nation, string> = { scotland: 'Scotland', england: 'England', wales: 'Wales', northern_ireland: 'Northern Ireland' };
export const associationLabel: Record<Nation, string> = { scotland: 'Scottish FA', england: 'The FA', wales: 'FA of Wales', northern_ireland: 'Irish FA' };
export const nationOf = (value: unknown): Nation | null => (nations as readonly unknown[]).includes(value) ? (value as Nation) : null;

/** Players a side from the 2026/27 season, where the association's own list has been read. Null for the others, rather than a guess. */
export function formatFor(nation: Nation | null, age: number | null): string | null {
  if (age === null || age < 6 || age > 18 || (nation !== 'england' && nation !== 'wales')) return null;
  if (age <= 7) return nation === 'england' ? '3-a-side' : '4-a-side';
  if (age <= 9) return '5-a-side';
  if (age <= 11) return '7-a-side';
  if (age <= 13) return '9-a-side';
  return '11-a-side';
}

/** What a club has to settle with the other team before filming a match under 18s play in. */
export const otherTeamWords = (nation: Nation | null): string =>
  nation === 'england' ? 'The FA asks you to tell the other team first, and to listen to any concerns.'
  : nation === 'scotland' || nation === null ? "The Scottish Youth FA asks for the other team's written agreement before its fixtures."
  : 'Tell the other team first, and check whether your league wants their agreement in writing.';
