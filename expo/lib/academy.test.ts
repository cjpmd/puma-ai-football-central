import { expect, test } from "bun:test";

import { dayWords, goalWord, sessionMinutes, storedDay } from "./academy";

test("a day carries its year only when it isn't this year's", () => {
  const now = new Date(2026, 11, 23);
  expect(dayWords("2026-12-30", now)).toBe("30 Dec");
  expect(dayWords("2027-01-14", now)).toBe("14 Jan 2027");
});
test("a day is stored as this phone sees it, even late at night", () => {
  expect(storedDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
test("minutes are whole and within a session's length", () => {
  expect(sessionMinutes("90")).toBe(90);
  for (const wrong of ["", " ", "0", "301", "45.5", "abc"]) expect(sessionMinutes(wrong)).toBeNull();
});
test("a goal's progress reads as words", () => {
  expect(goalWord("on_track")).toBe("On track");
  expect(goalWord("something new")).toBe("Working on it");
});
