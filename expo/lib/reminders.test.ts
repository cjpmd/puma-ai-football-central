import { describe, expect, test } from "bun:test";

import { planReminders, type Remindable, replyMeant } from "./reminders";

const fixture = (over: Partial<Remindable>): Remindable => ({
  id: "f1",
  title: "Riverside",
  isMatch: true,
  date: "2027-01-09",
  startTime: "10:00",
  endTime: null,
  meetTime: "09:15",
  place: "Dawson Park",
  replies: [{ going: null }],
  ...over,
});
const now = new Date(2027, 0, 5, 12, 0);

describe("fixture reminders", () => {
  test("nudges the evening before while a reply is missing", () => {
    const [reminder] = planReminders([fixture({})], now);
    expect(reminder?.id).toBe("reply:f1");
    expect(reminder?.title).toBe("Reply needed: v Riverside");
    expect(reminder?.at).toEqual(new Date(2027, 0, 8, 18, 0));
  });

  test("reminds three hours before a fixture someone is going to", () => {
    const [reminder, ...rest] = planReminders([fixture({ replies: [{ going: true }] })], now);
    expect(rest).toEqual([]);
    expect(reminder?.title).toBe("v Riverside at 10:00");
    expect(reminder?.body).toBe("Meet 09:15 · Dawson Park");
    expect(reminder?.at).toEqual(new Date(2027, 0, 9, 7, 0));
  });

  test("stays quiet about a fixture everyone is out of", () => {
    expect(planReminders([fixture({ replies: [{ going: false }] })], now)).toEqual([]);
  });

  test("reminds at eight that morning when no start time is set", () => {
    const [reminder] = planReminders([fixture({ startTime: null, isMatch: false, title: "Training", replies: [{ going: true }] })], now);
    expect(reminder?.title).toBe("Training today");
    expect(reminder?.at).toEqual(new Date(2027, 0, 9, 8, 0));
  });

  test("leaves out fixtures already started or more than two weeks away", () => {
    expect(planReminders([fixture({ date: "2027-01-04" }), fixture({ date: "2027-02-20" })], now)).toEqual([]);
  });
});

test("a reminder takes the reply itself only when it can mean one person", () => {
  expect(planReminders([fixture({})], now)[0]?.ask).toBe(true);
  expect(planReminders([fixture({ replies: [{ going: null }, { going: null }] })], now)[0]?.ask).toBe(false);
  expect(planReminders([fixture({ replies: [{ going: true }] })], now)[0]?.ask).toBe(false);
});

test("a button answers the only reply, or the only one missing, and never guesses between children", () => {
  const rory = { name: "Rory", going: null };
  const isla = { name: "Isla", going: true };
  expect(replyMeant([isla])).toBe(isla);
  expect(replyMeant([rory, isla])).toBe(rory);
  expect(replyMeant([rory, { name: "Finlay", going: null }])).toBeNull();
  expect(replyMeant([isla, { name: "Finlay", going: false }])).toBeNull();
  expect(replyMeant([])).toBeNull();
});
