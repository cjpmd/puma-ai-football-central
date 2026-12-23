// Which fixture reminders this phone should have waiting. Pure, so the rules are tested in reminders.test.ts.
import { atTime, fixtureStart } from "./format";

export interface Remindable {
  id: string;
  title: string;
  isMatch: boolean;
  date: string;
  startTime: string | null;
  endTime: string | null;
  meetTime: string | null;
  place: string | null;
  replies: { going: boolean | null }[];
}

export interface Reminder {
  id: string;
  fixtureId: string;
  title: string;
  body?: string;
  /** One reply is missing, so the reminder itself can take it. */
  ask: boolean;
  at: Date;
}

/**
 * Which reply an alert's button answers: the only one there is, or the only one missing. Null when it could mean
 * more than one person, so nobody is answered for by mistake.
 */
export function replyMeant<T extends { going: boolean | null }>(replies: readonly T[]): T | null {
  if (replies.length === 1) return replies[0]!;
  const missing = replies.filter((reply) => reply.going === null);
  return missing.length === 1 ? missing[0]! : null;
}

const DAY = 24 * 60 * 60_000;
const AHEAD = 14 * DAY;
const BEFORE_START = 3 * 60 * 60_000;

/**
 * A nudge at six the evening before while a reply is still missing, and a reminder three hours before the start
 * (eight that morning when no time is set) for a fixture someone is going to. Nothing for one everybody is out of.
 */
export function planReminders(fixtures: Remindable[], now: Date, limit = 24): Reminder[] {
  const reminders: Reminder[] = [];
  for (const fixture of fixtures) {
    const start = fixtureStart(fixture);
    if (start.getTime() <= now.getTime() || start.getTime() - now.getTime() > AHEAD) continue;
    const name = fixture.isMatch ? `v ${fixture.title}` : fixture.title;

    if (fixture.replies.some((reply) => reply.going === null)) {
      const evening = atTime(fixture.date, "18:00");
      evening.setDate(evening.getDate() - 1);
      if (evening.getTime() > now.getTime()) {
        reminders.push({
          id: `reply:${fixture.id}`,
          fixtureId: fixture.id,
          title: `Reply needed: ${name}`,
          body: fixture.startTime ? `Tomorrow at ${fixture.startTime}. Say if you're going.` : "Tomorrow. Say if you're going.",
          ask: fixture.replies.filter((reply) => reply.going === null).length === 1,
          at: evening,
        });
      }
    }

    if (fixture.replies.some((reply) => reply.going === true)) {
      const at = fixture.startTime ? new Date(start.getTime() - BEFORE_START) : atTime(fixture.date, "08:00");
      if (at.getTime() > now.getTime()) {
        const details = [fixture.meetTime ? `Meet ${fixture.meetTime}` : null, fixture.place].filter(Boolean).join(" · ");
        reminders.push({
          id: `soon:${fixture.id}`,
          fixtureId: fixture.id,
          title: fixture.startTime ? `${name} at ${fixture.startTime}` : `${name} today`,
          ...(details ? { body: details } : {}),
          ask: false,
          at,
        });
      }
    }
  }
  return reminders.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, limit);
}
