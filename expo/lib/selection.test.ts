import { describe, expect, test } from "bun:test";

import { type PickedPeriod, placeInSlot, placeOf, toggleBench, withFormation } from "./selection";

const period: PickedPeriod = { number: 1, formation: "1-2-3-1", minutes: 25, starters: [{ slot: 0, playerId: "a" }, { slot: 1, playerId: "b" }], substitutes: ["c"] };

describe("picking a period", () => {
  test("a player placed in a taken position sends its holder to the bench", () => {
    const next = placeInSlot(period, 1, "c");
    expect(placeOf(next, "c")).toEqual({ slot: 1 });
    expect(placeOf(next, "b")).toBe("bench");
    expect(next.starters).toHaveLength(2);
  });

  test("a player moved to another position leaves the first one empty", () => {
    const next = placeInSlot(period, 4, "a");
    expect(next.starters.filter((entry) => entry.playerId === "a")).toEqual([{ slot: 4, playerId: "a" }]);
  });

  test("a tap with no position chosen benches an unpicked player and takes a picked one out", () => {
    expect(placeOf(toggleBench(period, "d"), "d")).toBe("bench");
    expect(placeOf(toggleBench(period, "c"), "c")).toBeNull();
    expect(placeOf(toggleBench(period, "a"), "a")).toBeNull();
  });

  test("a smaller formation benches the players whose positions are gone", () => {
    const next = withFormation({ ...period, starters: [...period.starters, { slot: 6, playerId: "z" }] }, "1-1-2-1", 5);
    expect(next.starters.map((entry) => entry.playerId)).toEqual(["a", "b"]);
    expect(next.substitutes).toEqual(["c", "z"]);
  });
});
