import { expect, test } from "bun:test";

import contract from "./api-contract.json";
import { byTest, familyPlaces, kindWords, lastWeek, lengthWords, skillWords, stepWords, timeWords } from "./growing-words";

test("a week is seven days, across a month end, without other sports", () => {
  const rows = [
    { day: "2027-02-23", kind: "club", minutes: 90 },
    { day: "2027-02-22", kind: "club", minutes: 90 },
    { day: "2027-03-01", kind: "home", minutes: 20 },
    { day: "2027-03-01", kind: "other_sport", minutes: 60 },
  ];
  expect(lastWeek(rows, "2027-03-01")).toEqual({ minutes: 110, days: 2 });
});
test("minutes and clip times read naturally", () => {
  expect([0, 60, 75].map(lengthWords)).toEqual(["0 min", "1 h", "1 h 15 min"]);
  expect(timeWords(65)).toBe("1:05");
});
test("each test shows its first and newest result", () => {
  const at = (test: string, day: string, value: number) => ({ test, unit: "s", day, value });
  expect(byTest([at("Sprint", "2026-09-01", 2), at("Sprint", "2026-12-01", 1.9), at("Jump", "2026-09-01", 30)]).map((row) => [row.test, row.first.value, row.last.value])).toEqual([["Sprint", 2, 1.9], ["Jump", 30, 30]]);
});
test("every kind, skill and step the server can send has words", () => {
  const text = JSON.stringify(contract);
  for (const word of [...Object.keys(kindWords), ...Object.keys(skillWords), ...Object.keys(stepWords), ...familyPlaces]) expect(text).toContain(`"${word}"`);
});
