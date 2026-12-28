import { addDays } from '@/lib/academy/rules';
import { associationLabel, type Nation } from '@/lib/nations';

/** What each association recommends for heading practice in training. */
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
export function squadAge(ageGroup: string | null | undefined, day: string, nation: Nation | null = null): number | null {
  const text = (ageGroup ?? '').trim();
  const born = text.match(/\b(20[0-3]\d)s?\b/);
  // Scottish squads are named by birth year and turn over in January. Elsewhere the football year starts in September, and a birth
  // year spans two age groups: the younger is used, so a limit is never too loose.
  if (born) return Number(day.slice(0, 4)) - Number(born[1]) - (nation === null || nation === 'scotland' || Number(day.slice(5, 7)) >= 9 ? 0 : 1);
  const age = text.match(/\b(?:u|under)[\s-]?(\d{1,2})s?\b/i) ?? text.match(/^(\d{1,2})s\b/i);
  if (age) return Number(age[1]);
  return /\b(adults?|seniors?|amateurs?|open|first team|reserves?)\b/i.test(text) ? 18 : null;
}

// The FA's youth heading chart, agreed with the Irish FA in 2020. For 12s it says once a month in one place and once a week in another: the lower is used.
// England has taken deliberate heading out of matches (no such rule was found for the other three), up to the under-11s from 2026/27, and only in grassroots football: the Premier League still allows it in academy matches.
function englishLimit(age: number, nation: Nation): HeadingLimit {
  if (age <= 11) return limit(true, 0, 'month', `No heading practice up to the under-11s.${nation === 'england' ? ' In grassroots matches a deliberate header is a free kick to the other team.' : ''}`);
  if (age === 12) return limit(false, 5, 'month', 'Low priority at under-12. If you need it: once a month, five headers each, light ball, nobody challenging.');
  if (age === 13) return limit(false, 5, 'week', 'Under-13s: once a week at most, five headers each, light ball, nobody challenging.');
  if (age <= 18) return limit(false, 10, 'week', 'Under-14s to under-18s: once a week at most, ten headers each.');
  return limit(false, 10, 'week', 'Adults: once a week at most, ten headers each.');
}
// The FA of Wales small-sided regulations for 2026/27, and its heading guidelines for under-14s to under-18s. Neither gives a number of headers or covers adults.
function welshLimit(age: number): HeadingLimit {
  if (age <= 11) return limit(true, 0, 'month', 'No heading practice up to the under-11s.');
  if (age <= 13) return limit(false, null, 'week', 'Under-12s and under-13s: low priority. Ten minutes a session at most, and no more than four headers in a row.');
  if (age < 18) return limit(false, null, 'week', 'Under-14s to under-18s: ten minutes of heading a session at most. No number of headers is given.');
  return limit(false, null, 'week', "Under-18s: ten minutes of heading a session at most. We haven't found a limit for adults.");
}

// Without a nation the Scottish limits stand, as they did for every club before a club could say.
export function headingLimit(age: number, nation: Nation | null = null): HeadingLimit {
  if (nation === 'england' || nation === 'northern_ireland') return englishLimit(age, nation);
  if (nation === 'wales') return welshLimit(age);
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
export function headingAdvice({ age, day, headers, others, matches, nation = null }: { age: number | null; day: string; headers: number | null; others: string[]; matches: string[]; nation?: Nation | null }): string[] {
  if (headers === null) return [];
  if (age === null) return [`Set the team's age group to check this against ${nation === null || nation === 'scotland' ? "the Scottish FA's" : nation === 'england' ? "the FA's" : `the ${associationLabel[nation]}'s`} limits.`];
  const rule = headingLimit(age, nation);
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
