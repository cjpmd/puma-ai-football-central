import { addDays } from '@/lib/academy/rules';

/** What the Scottish FA recommends for heading practice in training: its children's and youth guidelines, and its adult guidance. */
export interface HeadingLimit {
  /** No heading practice at all. */
  none: boolean;
  /** The most headers for a player in one session, or null where no number is given. */
  headers: number | null;
  every: 'week' | 'month';
  words: string;
}
const limit = (none: boolean, headers: number | null, every: 'week' | 'month', words: string): HeadingLimit => ({ none, headers, every, words });

/** The age a squad plays at, from "U13", "Under 13s", "13s" or a birth year such as "2013s". Null when it can't be told. */
export function squadAge(ageGroup: string | null | undefined, day: string): number | null {
  const text = (ageGroup ?? '').trim();
  const born = text.match(/\b(20[0-3]\d)s?\b/);
  // Scottish squads are named by birth year and turn over in January.
  if (born) return Number(day.slice(0, 4)) - Number(born[1]);
  const age = text.match(/\b(?:u|under)[\s-]?(\d{1,2})s?\b/i) ?? text.match(/^(\d{1,2})s\b/i);
  if (age) return Number(age[1]);
  return /\b(adults?|seniors?|amateurs?|open|first team|reserves?)\b/i.test(text) ? 18 : null;
}

export function headingLimit(age: number): HeadingLimit {
  if (age <= 11) return limit(true, 0, 'month', 'No heading practice up to the 11s.');
  if (age === 12) return limit(false, 5, 'month', 'Not recommended for 12s. If you need it: once a month, five headers each, light ball, nobody challenging.');
  if (age === 13) return limit(false, 5, 'week', '13s: once a week at most, five headers each.');
  if (age <= 15) return limit(false, 10, 'week', '14s and 15s: once a week at most, ten headers each.');
  if (age <= 17) return limit(false, null, 'week', '16s and 17s: once a week at most, and keep the repetitions down.');
  return limit(false, null, 'week', 'Adults: once a week at most, and not the day before or after a match.');
}

/** Monday to Sunday, or the calendar month. */
export function samePeriod(every: 'week' | 'month', one: string, two: string): boolean {
  if (every === 'month') return one.slice(0, 7) === two.slice(0, 7);
  const monday = (day: string) => addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
  return monday(one) === monday(two);
}

/** What a coach should know before saving. It advises and never stops them: these are recommendations, and the coach is there. */
export function headingAdvice({ age, day, headers, others, matches }: { age: number | null; day: string; headers: number | null; others: string[]; matches: string[] }): string[] {
  if (headers === null) return [];
  if (age === null) return ["Set the team's age group to check this against the Scottish FA's limits."];
  const rule = headingLimit(age);
  if (rule.none) return [rule.words];
  const again = others.some((other) => samePeriod(rule.every, day, other));
  return [
    rule.headers !== null && headers > rule.headers ? `That's more than the ${rule.headers} headers each recommended at this age.` : null,
    again ? `This squad already has heading practice in another session this ${rule.every}.` : null,
    age >= 18 && matches.some((match) => match === addDays(day, 1) || match === addDays(day, -1)) ? 'There is a match the day before or after.' : null,
  ].filter((line): line is string => line !== null);
}

export const warmUps = ['kids', 'plus', 'own'] as const;
export type WarmUp = (typeof warmUps)[number];
/** FIFA's two programmes are named here and not copied: coaches follow FIFA's own manual. */
export const warmUpLabel: Record<WarmUp, string> = { kids: '11+ Kids', plus: '11+', own: 'Our own' };
export const warmUpFor = (age: number | null): string =>
  age === null ? "FIFA's 11+ Kids is for ages 7 to 13, and the 11+ for 14 and over." : age < 7 ? "FIFA's programmes start at age 7." : age <= 13 ? "FIFA's 11+ Kids is made for this age." : "FIFA's 11+ is made for this age.";
