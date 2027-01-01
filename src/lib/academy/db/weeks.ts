import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database, Json } from '@/integrations/supabase/types';
import { everyRow } from '@/lib/every-row';
import { audiences, whys, type Notice, type NoticeAudience, type Reached, type Register, type Report, type SentNotice, type SquadRow, type WeekPlan, type Why } from '../weeks';

/** Reads and writes for registers, week plans, squad lists, notices and the report. Each one throws when the database says no. */

function must<T>(answer: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (answer.error) throw answer.error;
  return answer.data as NonNullable<T>;
}
const done = (answer: { error: { message: string } | null }): void => {
  if (answer.error) throw answer.error;
};
const orNull = (value: string | null): string => (value?.trim() || null) as unknown as string;

const RegisterShape = z.object({
  event: z.string(), team: z.string(), title: z.string(), day: z.string(), startTime: z.string().nullable(), minutes: z.number(), takenBy: z.string().nullable(), takenAt: z.string().nullable(),
  players: z.array(z.object({ id: z.string(), name: z.string(), number: z.number(), squad: z.string(), came: z.boolean().nullable(), why: z.enum(whys).nullable(), reply: z.enum(['going', 'not_going']).nullable() })),
  staff: z.array(z.object({ id: z.string(), name: z.string(), came: z.boolean() })),
});
const n = z.number();
const ReportShape = z.object({
  from: z.string(), to: z.string(), injuries: z.object({ injuries: n, daysMissed: n }).nullable(),
  squads: z.array(z.object({ id: z.string(), name: z.string(), age: n.nullable(), players: n, sessions: n, registers: n, came: n, listed: n, training_minutes: n, two_staff: n, matches: n, topics: n, covered: n, reviewed: n, reviewed_with_parent: n })),
});
export interface Taken { eventId: string; minutes: number; came: number; listed: number }

export function weeksDb(supabase: SupabaseClient<Database>) {
  async function loadRegister(eventId: string): Promise<Register> {
    return RegisterShape.parse(must(await supabase.rpc('session_register', { p_event: eventId })));
  }
  async function saveRegister(eventId: string, minutes: number, came: string[], why: Record<string, Why>, staff: string[]): Promise<void> {
    done(await supabase.rpc('save_session_register', { p_event: eventId, p_minutes: minutes, p_came: came, p_why: why, p_staff: staff }));
  }
  async function loadRegisters(academyId: string, from: string, to: string): Promise<Taken[]> {
    const rows = await everyRow((first, last) => supabase.rpc('academy_registers', { p_academy: academyId, p_from: from, p_to: to }).range(first, last));
    return rows.map((row) => ({ eventId: row.event_id, minutes: row.minutes, came: row.came, listed: row.listed }));
  }
  async function loadWeeks(academyId: string, from: string, to: string): Promise<WeekPlan[]> {
    const rows = await everyRow((first, last) => supabase.rpc('academy_weeks', { p_academy: academyId, p_from: from, p_to: to }).range(first, last));
    return rows.map((row) => ({ teamId: row.team_id, weekOn: row.week_on, focus: (row.focus as string | null) ?? null, topics: row.topics }));
  }
  async function saveWeek(teamId: string, weekOn: string, focus: string, topics: string[]): Promise<void> {
    done(await supabase.rpc('save_week_plan', { p_team: teamId, p_week: weekOn, p_focus: focus, p_topics: topics }));
  }
  async function addSquad(teamId: string, rows: Pick<SquadRow, 'name' | 'born' | 'number' | 'goalkeeper'>[]): Promise<{ added: number; known: number }> {
    const list = rows.map(({ name, born, number, goalkeeper }) => ({ name, born, number, goalkeeper }));
    return z.object({ added: n, known: n }).parse(must(await supabase.rpc('add_squad_players', { p_team: teamId, p_rows: list as unknown as Json })));
  }

  async function loadMyNotices(): Promise<Notice[]> {
    return must(await supabase.rpc('my_notices')).map((row) => ({
      id: row.id, academy: row.academy_name, title: row.title, body: row.body, link: (row.link as string | null) ?? null, agree: row.agree, from: row.sent_by_name, sentAt: row.sent_at,
      readAt: (row.read_at as string | null) ?? null, agreedAt: (row.agreed_at as string | null) ?? null,
    }));
  }
  async function readNotice(id: string, agree = false): Promise<void> {
    done(await supabase.rpc('read_notice', { p_notice: id, p_agree: agree }));
  }
  async function loadSentNotices(academyId: string): Promise<SentNotice[]> {
    return must(await supabase.rpc('notices_sent', { p_academy: academyId })).map((row) => ({
      id: row.id, audience: z.enum(audiences).parse(row.audience), title: row.title, body: row.body, link: (row.link as string | null) ?? null, agree: row.agree, from: row.sent_by_name, sentAt: row.sent_at,
      takenDown: row.taken_down, squads: row.squads, people: row.people, reached: row.reached, agreed: row.agreed,
    }));
  }
  async function loadReached(noticeId: string): Promise<Reached[]> {
    const rows = await everyRow((first, last) => supabase.rpc('notice_progress', { p_notice: noticeId }).range(first, last));
    return rows.map((row) => ({ key: row.key, name: row.person_name, squad: (row.squad as string | null) ?? null, linked: row.linked, read: row.read, agreed: row.agreed }));
  }
  /** With no squads it goes to the whole academy, which only its leaders can do. */
  async function sendNotice(academyId: string, notice: { audience: NoticeAudience; squads: string[]; title: string; body: string; link: string | null; agree: boolean }): Promise<string> {
    return must(await supabase.rpc('send_notice', { p_academy: academyId, p_audience: notice.audience, p_squads: notice.squads, p_title: notice.title, p_body: notice.body, p_link: orNull(notice.link), p_agree: notice.agree }));
  }
  async function takeDownNotice(id: string): Promise<void> {
    done(await supabase.rpc('take_down_notice', { p_notice: id }));
  }
  async function loadReport(academyId: string, from: string, to: string): Promise<Report> {
    return ReportShape.parse(must(await supabase.rpc('academy_report', { p_academy: academyId, p_from: from, p_to: to })));
  }
  return { loadRegister, saveRegister, loadRegisters, loadWeeks, saveWeek, addSquad, loadMyNotices, readNotice, loadSentNotices, loadReached, sendNotice, takeDownNotice, loadReport };
}
