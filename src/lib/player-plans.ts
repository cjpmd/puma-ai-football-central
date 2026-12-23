import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

/** Players' own training plans on the website. The phone app reads the same tables through `/api/public/training-plans`. */
type Db = SupabaseClient<Database>;

export interface PlanSession {
  id: string;
  title: string;
  description: string | null;
  /** "YYYY-MM-DD"; null for a session set only to a day of the week, as older ones are. */
  plannedDate: string | null;
  /** 0 Sunday to 6 Saturday. */
  weekday: number | null;
  minutes: number | null;
  location: string;
  drills: { id: string | null; name: string }[];
  /** The day it was done, or null. */
  doneOn: string | null;
}

export interface PlayerPlan {
  id: string;
  playerId: string;
  title: string;
  objective: string | null;
  setBy: "coach" | "self";
  coachId: string | null;
  startDate: string;
  endDate: string;
  weeklySessions: number | null;
  focusAreas: string[];
  sessions: PlanSession[];
}

const AT_ONCE = 80;
const text = (value: string | null | undefined) => value?.trim() || null;
/** Monday first, the way a week is trained. */
const inWeek = (weekday: number | null) => (weekday === null ? 7 : (weekday + 6) % 7);

/** Sessions in the order to do them: by day, then those set only to a weekday, then as they were added. */
export function sessionOrder(a: { plannedDate: string | null; weekday: number | null }, b: { plannedDate: string | null; weekday: number | null }): number {
  return (a.plannedDate ?? "9999").localeCompare(b.plannedDate ?? "9999") || inWeek(a.weekday) - inWeek(b.weekday);
}

/** A plan as someone works through it: the one to do now, those still to come, and those done. */
export function inOrder<S extends { doneOn: string | null }>(sessions: readonly S[]): { next: S | null; later: S[]; done: S[] } {
  const waiting = sessions.filter((session) => !session.doneOn);
  return { next: waiting[0] ?? null, later: waiting.slice(1), done: sessions.filter((session) => session.doneOn) };
}

/** Where a player stands across their plans, from what has really been done. */
export function standing(plans: readonly PlayerPlan[]): { done: number; total: number; percent: number; next: PlanSession | null; lastDone: string | null } {
  const sessions = plans.flatMap((plan) => plan.sessions);
  const done = sessions.filter((session) => session.doneOn);
  const next = plans.flatMap((plan) => inOrder(plan.sessions).next ?? []).sort(sessionOrder)[0] ?? null;
  const days = done.map((session) => session.doneOn!).sort();
  return { done: done.length, total: sessions.length, percent: sessions.length > 0 ? Math.round((100 * done.length) / sessions.length) : 0, next, lastDone: days.at(-1) ?? null };
}

/** The last day of a plan that runs for whole weeks, both days "YYYY-MM-DD". */
export function planEnd(start: string, weeks: number): string {
  const end = new Date(`${start}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + weeks * 7 - 1);
  return end.toISOString().slice(0, 10);
}

/** The plans of these players that have not been put away, newest first, with their sessions and what each player has done. */
export async function loadPlayerPlans(supabase: Db, playerIds: readonly string[]): Promise<PlayerPlan[]> {
  const slices = Array.from({ length: Math.ceil(playerIds.length / AT_ONCE) }, (_, index) => playerIds.slice(index * AT_ONCE, (index + 1) * AT_ONCE));
  const found = await Promise.all(
    slices.map((ids) =>
      supabase
        .from("individual_training_plans")
        .select(
          "id, player_id, title, objective_text, plan_type, coach_id, start_date, end_date, weekly_sessions, focus_areas, individual_training_sessions(id, title, description, planned_date, day_of_week, target_duration_minutes, location, session_order, individual_session_drills(drill_id, custom_drill_name, sequence_order, drills(name)), individual_session_completions(player_id, completed, completed_date))",
        )
        .in("player_id", ids)
        .neq("status", "archived")
        .order("start_date", { ascending: false }),
    ),
  );
  return found.flatMap((slice) => {
    if (slice.error) throw slice.error;
    return slice.data.map((plan) => ({
      id: plan.id,
      playerId: plan.player_id,
      title: plan.title,
      objective: text(plan.objective_text),
      setBy: plan.plan_type === "coach" ? ("coach" as const) : ("self" as const),
      coachId: plan.coach_id,
      startDate: plan.start_date,
      endDate: plan.end_date,
      weeklySessions: plan.weekly_sessions,
      focusAreas: plan.focus_areas ?? [],
      sessions: [...plan.individual_training_sessions]
        .sort((a, b) => (a.session_order ?? 0) - (b.session_order ?? 0))
        .map((session) => ({
          id: session.id,
          title: session.title,
          description: text(session.description),
          plannedDate: session.planned_date,
          weekday: session.day_of_week,
          minutes: session.target_duration_minutes,
          location: session.location,
          drills: [...session.individual_session_drills]
            .sort((a, b) => a.sequence_order - b.sequence_order)
            .map((row) => ({ id: row.drill_id, name: row.drills?.name ?? text(row.custom_drill_name) ?? "Drill" })),
          doneOn: session.individual_session_completions.find((row) => row.player_id === plan.player_id && row.completed)?.completed_date ?? null,
        }))
        .sort(sessionOrder),
    }));
  });
}

/** Marks a session done, or takes that back. */
export async function markSession(supabase: Db, sessionId: string, playerId: string, done: boolean): Promise<void> {
  const cleared = await supabase.from("individual_session_completions").delete().eq("session_id", sessionId).eq("player_id", playerId);
  if (cleared.error) throw cleared.error;
  if (!done) return;
  const marked = await supabase.from("individual_session_completions").insert({ session_id: sessionId, player_id: playerId, completed: true });
  if (marked.error) throw marked.error;
}

export interface NewSession {
  title: string;
  description: string;
  date: string;
  minutes: number;
  effort: number;
  location: "home" | "pitch" | "gym";
  drillIds: string[];
}

export async function addSession(supabase: Db, plan: { id: string; sessions: readonly unknown[] }, session: NewSession): Promise<void> {
  const created = await supabase
    .from("individual_training_sessions")
    .insert({
      plan_id: plan.id,
      title: session.title.trim(),
      description: text(session.description),
      planned_date: session.date,
      // Kept beside the date for the calendar, which files sessions by weekday.
      day_of_week: new Date(`${session.date}T12:00:00Z`).getUTCDay(),
      target_duration_minutes: session.minutes,
      intensity: session.effort,
      location: session.location,
      session_order: plan.sessions.length + 1,
    })
    .select("id")
    .single();
  if (created.error) throw created.error;
  if (session.drillIds.length === 0) return;
  const added = await supabase.from("individual_session_drills").insert(session.drillIds.map((drillId, index) => ({ session_id: created.data.id, drill_id: drillId, sequence_order: index + 1 })));
  if (added.error) throw added.error;
}

/** False when the database lets this person change nothing: a plan is its coach's, or the player's family's. */
export async function putPlanAway(supabase: Db, planId: string): Promise<boolean> {
  const saved = await supabase.from("individual_training_plans").update({ status: "archived" }).eq("id", planId).select("id");
  if (saved.error) throw saved.error;
  return saved.data.length > 0;
}

export async function deletePlan(supabase: Db, planId: string): Promise<boolean> {
  const removed = await supabase.from("individual_training_plans").delete().eq("id", planId).select("id");
  if (removed.error) throw removed.error;
  return removed.data.length > 0;
}
