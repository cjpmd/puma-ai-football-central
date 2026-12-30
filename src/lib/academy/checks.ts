import type { Tables } from '@/integrations/supabase/types';
import { addDays, dayText, localDay } from './rules';

/** Staff qualifications and checks: what the academy's association asks for, and what has run out. A list for the people who lead, not a block on anyone. */

type Book = Pick<Tables<'academy_rulebooks'>, 'background_check' | 'wellbeing_years' | 'policy_yearly' | 'first_aid_needed'>;
export interface StaffChecks {
  background_on: string | null;
  background_again_on: string | null;
  references_on: string | null;
  wellbeing_on: string | null;
  policy_on: string | null;
  first_aid_until: string | null;
  licence: string | null;
  licence_until: string | null;
}
export type CheckState = 'ok' | 'soon' | 'over' | 'missing' | 'not_asked';
export interface CheckLine { key: string; label: string; state: CheckState; text: string }

/** Long enough to book a course or renew a check. */
export const WARN_DAYS = 42;
const yearsOn = (day: string, years: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  return localDay(new Date(year! + years, month! - 1, date!));
};
const first = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

export function checkLines(row: StaffChecks & { coaches: boolean }, book: Book, today: string): CheckLine[] {
  const line = (key: string, label: string, done: string | null, until: string | null, asked: boolean): CheckLine => {
    if (!done && !until) return { key, label, state: asked ? 'missing' : 'not_asked', text: 'Not recorded' };
    if (!until) return { key, label, state: 'ok', text: `Recorded ${dayText(done, true)}` };
    const state = until < today ? 'over' : until <= addDays(today, WARN_DAYS) ? 'soon' : 'ok';
    return { key, label, state, text: `${state === 'over' ? 'Ran out' : 'Until'} ${dayText(until, true)}` };
  };
  const licence = line('licence', 'Coaching licence', null, row.licence_until, false);
  return [
    line('background', first(book.background_check), row.background_on, row.background_on && row.background_again_on, true),
    line('references', 'References', row.references_on, null, true),
    line('wellbeing', 'Child wellbeing training', row.wellbeing_on, row.wellbeing_on && book.wellbeing_years ? yearsOn(row.wellbeing_on, book.wellbeing_years) : null, true),
    line('policy', 'Wellbeing policy signed', row.policy_on, row.policy_on && book.policy_yearly ? yearsOn(row.policy_on, 1) : null, book.policy_yearly),
    line('first_aid', 'First aid', null, row.first_aid_until, book.first_aid_needed && row.coaches),
    !row.licence ? licence : row.licence_until ? { ...licence, text: `${row.licence}. ${licence.text}` } : { ...licence, state: 'ok', text: row.licence },
  ];
}
/** What needs doing, worst first. */
export const checksDue = (lines: CheckLine[]): CheckLine[] => (['over', 'missing', 'soon'] as const).flatMap((state) => lines.filter((line) => line.state === state));
export const checkTone = { ok: 'good', soon: 'warn', over: 'bad', missing: 'bad', not_asked: 'plain' } as const;
/** One tag for a person. */
export function checksSummary(lines: CheckLine[]): { text: string; tone: 'good' | 'warn' | 'bad' } {
  const bad = lines.filter((line) => line.state === 'over' || line.state === 'missing').length;
  const soon = lines.filter((line) => line.state === 'soon').length;
  return bad ? { text: `${bad} to sort out`, tone: 'bad' } : soon ? { text: `${soon} running out soon`, tone: 'warn' } : { text: 'Up to date', tone: 'good' };
}
/** For the overview: how many staff need something, and how many of the person's own checks are running out. */
export function checksToDo(rows: (StaffChecks & { coaches: boolean; user_id: string })[], book: Book, today: string, userId: string, leads: boolean): { staff: number; mine: number } {
  const mine = rows.find((row) => row.user_id === userId);
  return {
    staff: leads ? rows.filter((row) => checksDue(checkLines(row, book, today)).length > 0).length : 0,
    mine: mine && !leads ? checkLines(mine, book, today).filter((line) => line.state === 'over' || line.state === 'soon').length : 0,
  };
}
/** Said under the list, so nobody takes a gap in our rules for a rule. */
export function checksNote(book: Book): string {
  return [
    book.wellbeing_years ? `Wellbeing training is due again after ${book.wellbeing_years} years.` : "We haven't found a rule here on how often wellbeing training is renewed, so it never runs out on this list.",
    book.policy_yearly ? 'The wellbeing policy is signed every year.' : null,
    book.first_aid_needed ? 'Every coach needs current first aid.' : null,
    'Nobody is stopped from working by this list. The club decides.',
  ].filter(Boolean).join(' ');
}
