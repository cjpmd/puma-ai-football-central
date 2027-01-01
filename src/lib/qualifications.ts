import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/integrations/supabase/types';
import { addDays, dayText } from '@/lib/academy/rules';
import { everyRow } from '@/lib/every-row';

/** What staff say they have trained in, for the website and the phone alike. It is each person's own word: what an academy has checked is in its staff checks. */

export const QUALIFICATION_KINDS = [
  { value: 'badge', label: 'Coaching badge' },
  { value: 'first_aid', label: 'First aid' },
  { value: 'wellbeing', label: 'Child wellbeing and protection' },
  { value: 'course', label: 'Course attended' },
  { value: 'other', label: 'Other qualification' },
] as const;
export type QualificationKind = (typeof QUALIFICATION_KINDS)[number]['value'];
export const QUALIFICATION_KIND_VALUES = QUALIFICATION_KINDS.map((kind) => kind.value) as [QualificationKind, ...QualificationKind[]];

export interface Qualification { id: string; kind: QualificationKind; title: string; awardedBy: string | null; gotOn: string | null; until: string | null }
export type QualificationDraft = Omit<Qualification, 'id'> & { id: string | null };
export type QualificationState = 'ok' | 'soon' | 'over';
/** One of them as it is read on any screen. */
export interface QualificationLine { id: string; title: string; detail: string; when: string; state: QualificationState }

/** As long as the academy's staff checks give: time to book a course. */
export const RENEW_DAYS = 42;
export const QUALIFICATIONS_NOTE = 'Added by each person. Nobody has checked these in Origin, so ask to see a certificate if you need to be sure.';
export const QUALIFICATIONS_WHO = 'The staff of your teams, club and academy can see these. Families can\'t.';
export const NO_CHECKS_HERE = 'Leave out criminal record checks. Your club keeps those separately.';

const place = (kind: QualificationKind) => QUALIFICATION_KIND_VALUES.indexOf(kind);
/** Coaching badges first, then first aid and the rest, the newest of each kind first. */
export const inQualificationOrder = <T extends Qualification>(list: readonly T[]): T[] =>
  [...list].sort((a, b) => place(a.kind) - place(b.kind) || (b.gotOn ?? '').localeCompare(a.gotOn ?? '') || a.title.localeCompare(b.title));

export function qualificationLine(item: Qualification, today: string): QualificationLine {
  const state: QualificationState = !item.until ? 'ok' : item.until < today ? 'over' : item.until <= addDays(today, RENEW_DAYS) ? 'soon' : 'ok';
  const words = { over: 'Ran out', soon: 'Runs out', ok: 'Until' }[state];
  return {
    id: item.id,
    title: item.title,
    detail: [QUALIFICATION_KINDS[place(item.kind)]!.label, item.awardedBy].filter(Boolean).join(', '),
    when: item.until ? `${words} ${dayText(item.until, true)}` : item.gotOn ? dayText(item.gotOn, true) : '',
    state,
  };
}
export const qualificationLines = (list: readonly Qualification[], today: string): QualificationLine[] => inQualificationOrder(list).map((item) => qualificationLine(item, today));

/** What is wrong with a form, in words, or null. The database holds the same rules. */
export function qualificationProblem(draft: QualificationDraft, today: string): string | null {
  if (draft.title.trim().length < 2) return 'Say what it is called.';
  if (draft.gotOn && draft.gotOn > today) return "The day you got it can't be in the future.";
  if (draft.gotOn && draft.until && draft.until < draft.gotOn) return "It can't run out before you got it.";
  return null;
}

type Db = SupabaseClient<Database>;
type Row = { id: string; kind: string; title: string; awarded_by: string | null; got_on: string | null; runs_out_on: string | null };
const read = (row: Row): Qualification => ({ id: row.id, kind: row.kind as QualificationKind, title: row.title, awardedBy: row.awarded_by, gotOn: row.got_on, until: row.runs_out_on });
const byPerson = (rows: readonly (Row & { person: string })[]): Map<string, Qualification[]> => {
  const found = new Map<string, Qualification[]>();
  for (const row of rows) found.set(row.person, [...(found.get(row.person) ?? []), read(row)]);
  return found;
};

export async function loadMyQualifications(db: Db): Promise<Qualification[]> {
  const { data, error } = await db.rpc('my_qualifications');
  if (error) throw error;
  return inQualificationOrder(data.map(read));
}
/** What the staff of these teams have added, by person. Empty for anyone who can't see their staff list. */
export const loadTeamQualifications = async (db: Db, teamIds: string[]): Promise<Map<string, Qualification[]>> =>
  teamIds.length === 0 ? new Map() : byPerson(await everyRow((from, to) => db.rpc('team_qualifications', { p_teams: teamIds }).range(from, to)));
export const loadAcademyQualifications = async (db: Db, academyId: string): Promise<Map<string, Qualification[]>> =>
  byPerson(await everyRow((from, to) => db.rpc('academy_qualifications', { p_academy: academyId }).range(from, to)));

export async function saveMyQualification(db: Db, draft: QualificationDraft): Promise<void> {
  const { error } = await db.rpc('save_my_qualification', {
    p_kind: draft.kind,
    p_title: draft.title,
    ...(draft.awardedBy ? { p_awarded_by: draft.awardedBy } : {}),
    ...(draft.gotOn ? { p_got_on: draft.gotOn } : {}),
    ...(draft.until ? { p_runs_out_on: draft.until } : {}),
    ...(draft.id ? { p_id: draft.id } : {}),
  });
  if (error) throw error;
}
export async function removeMyQualification(db: Db, id: string): Promise<void> {
  const { error } = await db.rpc('remove_my_qualification', { p_id: id });
  if (error) throw error;
}
