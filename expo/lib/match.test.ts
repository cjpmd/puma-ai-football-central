import { describe, expect, test } from "bun:test";

import { clockSeconds, clockText, type MatchEvent, type MatchPeriod, sidesAfterSubstitutions } from "./match";

const player = (id: string, position = "") => ({ id, name: id, squadNumber: 1, position });
const period: MatchPeriod = { number: 1, formation: null, minutes: 25, starters: [player("a", "GK"), player("b", "DC")], substitutes: [player("c"), player("d")] };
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
