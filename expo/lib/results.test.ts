import { expect, test } from "bun:test";

import { eventOutcome, outcomeOf } from "./results";
import { ratingFrom } from "./playerCard";

test("an event has one outcome only when all its teams share it", () => {
  const won = { scored: 3, conceded: 1 };
  expect(outcomeOf(won)).toBe("win");
  expect(eventOutcome([won, { scored: 2, conceded: 0 }])).toBe("win");
  expect(eventOutcome([won, { scored: 2, conceded: 2 }])).toBeNull();
  expect(eventOutcome([])).toBeNull();
});

test("a typed rating stays between 1 and 99, and an empty box clears it", () => {
  expect(["84", "100", "0", "", "7a"].map(ratingFrom)).toEqual([84, 99, null, null, 7]);
});
