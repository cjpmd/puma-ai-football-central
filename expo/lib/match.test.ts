import { describe, expect, test } from "bun:test";

import { cameOnFor, changesBetween, clockSeconds, clockText, type MatchEvent, type MatchPeriod, periodAt, sidesAfterSubstitutions } from "./match";

const player = (id: string, position = "") => ({ id, name: id, squadNumber: 1, position, x: id.charCodeAt(0), y: 50, goalkeeper: false });
const period: MatchPeriod = { number: 1, formation: null, minutes: 25, captainId: null, starters: [player("a", "GK"), player("b", "DC")], substitutes: [player("c"), player("d")] };
const sub = (off: string, on: string, periodNumber = 1): MatchEvent => ({
  id: `${off}-${on}`, type: "substitution", playerId: off, playerName: off, playerOnId: on, playerOnName: on, minute: 10, period: periodNumber, note: null,
});

describe("the match clock on the phone", () => {
  test("counts from the shared start time and stands still when paused", () => {
    expect(clockSeconds({ startedAt: "2026-01-10T10:00:00Z", pausedElapsedSeconds: 60, running: true }, Date.parse("2026-01-10T10:02:05Z"))).toBe(185);
    expect(clockSeconds({ startedAt: null, pausedElapsedSeconds: 60, running: false }, Date.parse("2026-01-10T10:02:05Z"))).toBe(60);
    expect(clockText(185)).toBe("3:05");
  });
});

describe("substitutions", () => {
  test("the player coming on takes the position of the player going off", () => {
    const { pitch, bench } = sidesAfterSubstitutions(period, [sub("b", "c")]);
    expect(pitch.map((p) => `${p.id}:${p.position}`)).toEqual(["a:GK", "c:DC"]);
    expect(bench.map((p) => p.id)).toEqual(["b", "d"]);
  });

  test("a player who went off can come back on", () => {
    const { pitch } = sidesAfterSubstitutions(period, [sub("b", "c"), sub("c", "b")]);
    expect(pitch.map((p) => p.id)).toEqual(["a", "b"]);
  });

  test("another period's substitutions are left out", () => {
    expect(sidesAfterSubstitutions(period, [sub("b", "c", 2)]).pitch.map((p) => p.id)).toEqual(["a", "b"]);
  });
});

describe("periods on Game Day", () => {
  const at = (id: string, place: string) => ({ ...player(id), x: place.charCodeAt(0) });
  const second: MatchPeriod = { ...period, number: 2, minutes: 10, starters: [at("a", "a"), at("d", "b")], substitutes: [player("b"), player("c")] };

  test("the clock says which period it is, and stays in the last one", () => {
    expect([0, 24, 25, 34, 60].map((minute) => periodAt([period, second], minute))).toEqual([0, 0, 1, 1, 1]);
  });

  test("the next changes start from who is really on the pitch", () => {
    expect([...changesBetween(sidesAfterSubstitutions(period, []).pitch, second.starters)]).toEqual([["d", "b"]]);
    expect([...changesBetween(sidesAfterSubstitutions(period, [sub("b", "c")]).pitch, second.starters)]).toEqual([["d", "c"]]);
  });

  test("a player on the pitch says whom they came on for, planned or recorded", () => {
    expect([...cameOnFor([period, second], 1, [])]).toEqual([["d", "b"]]);
    expect([...cameOnFor([period, second], 0, [sub("b", "c")])]).toEqual([["c", "b"]]);
  });
});
