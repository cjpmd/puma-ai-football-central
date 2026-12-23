import { expect, test } from "bun:test";

import { inOrder, nextUp, type Plan, planEnd } from "./training";

const session = (id: string, plannedDate: string | null, done = false) => ({ id, plannedDate, done }) as Plan["sessions"][number];
const plan = (id: string, sessions: Plan["sessions"]) => ({ id, sessions }) as Plan;

test("a plan opens at the first session not done, even when a later one has been", () => {
  const sessions = [session("a", null, true), session("b", null), session("c", null, true), session("d", null)];
  const { next, later, done } = inOrder(sessions);
  expect([next?.id, later.map((s) => s.id), done.map((s) => s.id)]).toEqual(["b", ["d"], ["a", "c"]]);
  expect(inOrder([]).next).toBeNull();
});

test("the next thing to do is the earliest across a player's plans", () => {
  const passing = plan("passing", [session("p1", "2026-12-20", true), session("p2", "2026-12-28")]);
  const speed = plan("speed", [session("s1", "2026-12-26")]);
  const someday = plan("someday", [session("x", null)]);
  expect(nextUp([someday, passing, speed])?.session.id).toBe("s1");
  expect(nextUp([someday])?.session.id).toBe("x");
  expect(nextUp([plan("finished", [session("f", "2026-12-20", true)])])).toBeNull();
});

test("a plan of whole weeks ends the day before the same weekday, across a year end", () => {
  expect(planEnd("2026-12-23", 4)).toBe("2027-01-19");
  expect(planEnd("2026-12-23", 2)).toBe("2027-01-05");
});
