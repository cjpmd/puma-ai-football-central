import type { ListTrainingPlansOutput } from "./api.gen";

export type Plan = ListTrainingPlansOutput["plans"][number];
export type Session = Plan["sessions"][number];

/** A plan as someone works through it: the one session to do now, those still to come, and those behind them. */
export function inOrder<S extends { done: boolean }>(sessions: readonly S[]): { next: S | null; later: S[]; done: S[] } {
  const waiting = sessions.filter((session) => !session.done);
  return { next: waiting[0] ?? null, later: waiting.slice(1), done: sessions.filter((session) => session.done) };
}

/** What a player should do next across their plans: the earliest session not done, one without a day last. */
export function nextUp(plans: readonly Plan[]): { plan: Plan; session: Session } | null {
  const waiting = plans.flatMap((plan) => {
    const { next } = inOrder(plan.sessions);
    return next ? [{ plan, session: next }] : [];
  });
  return waiting.sort((a, b) => (a.session.plannedDate ?? "9999").localeCompare(b.session.plannedDate ?? "9999"))[0] ?? null;
}

/** The last day of a plan that runs for whole weeks from its first day, both "YYYY-MM-DD". */
export function planEnd(start: string, weeks: number): string {
  const end = new Date(`${start}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + weeks * 7 - 1);
  return end.toISOString().slice(0, 10);
}
