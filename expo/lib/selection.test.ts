import { describe, expect, test } from "bun:test";

import { dropPlayer, minutesOf, type PickedPeriod, placeOf, toggleBench, withFormation } from "./selection";

const period: PickedPeriod = { number: 1, formation: "1-2-3-1", minutes: 25, starters: [{ slot: 0, playerId: "a" }, { slot: 1, playerId: "b" }], substitutes: ["c"] };

describe("picking a period", () => {
  test("two players on the pitch change places", () => {
    const next = dropPlayer(period, "a", { slot: 1 });
    expect(placeOf(next, "a")).toEqual({ slot: 1 });
    expect(placeOf(next, "b")).toEqual({ slot: 0 });
    expect(next.substitutes).toEqual(["c"]);
  });

  test("a substitute and a starter change places, whichever is dropped on the other", () => {
    const on = dropPlayer(period, "c", { slot: 1 });
    expect(placeOf(on, "c")).toEqual({ slot: 1 });
    expect(on.substitutes).toEqual(["b"]);
    expect(dropPlayer(period, "b", { benchPlayer: "c" })).toEqual(on);
  });

  test("someone not picked yet sends whoever stood there to the bench", () => {
    const next = dropPlayer(period, "d", { slot: 1 });
    expect(placeOf(next, "d")).toEqual({ slot: 1 });
    expect(next.substitutes).toEqual(["c", "b"]);
  });

  test("a player moved to an empty position leaves the first one empty, and the bench takes anyone", () => {
    expect(dropPlayer(period, "a", { slot: 4 }).starters).toEqual([{ slot: 1, playerId: "b" }, { slot: 4, playerId: "a" }]);
    expect(dropPlayer(period, "a", "bench")).toMatchObject({ starters: [{ slot: 1, playerId: "b" }], substitutes: ["c", "a"] });
    expect(dropPlayer(period, "c", "bench")).toBe(period);
    expect(dropPlayer(period, "c", { benchPlayer: "c" })).toBe(period);
  });

  test("time on the pitch adds up over the periods, and the bench counts for nothing", () => {
    const team = { number: 1, categoryId: null, captainId: null, periods: [period, { ...dropPlayer(period, "c", { slot: 1 }), number: 2, minutes: 10 }] };
    expect(minutesOf(team)).toEqual([{ playerId: "a", minutes: 35 }, { playerId: "b", minutes: 25 }, { playerId: "c", minutes: 10 }]);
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
