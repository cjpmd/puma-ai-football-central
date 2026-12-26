import { describe, expect, test } from "bun:test";

import { about, split, waitingWords } from "./family";

const event = (teamId: string, replies: [string | null, boolean | null][]) => ({ teamId, replies: replies.map(([playerId, going]) => ({ playerId, going })) });

describe("a family's screen", () => {
  const club = event("club", [["callum", null]]);
  const academy = event("academy", [["jamie", true]]);
  const shared = event("academy", [["jamie", true], ["ailsa", null]]);
  test("one child's missing reply shows even when another child's team is all answered", () => {
    expect(split([club, academy], null)).toEqual({ owed: [club], settled: [academy], missing: 1 });
  });
  test("with a child chosen, only their own events and replies count", () => {
    expect(about([club, academy, shared], ["jamie"])).toEqual([academy, shared]);
    expect(split([shared], ["jamie"]).missing).toBe(0);
    expect(split([shared], ["ailsa"]).missing).toBe(1);
  });
  test("a child in two teams is one child", () => {
    const local = event("club", [["jamie-club", null]]);
    expect(about([club, academy, local], ["jamie", "jamie-club"])).toEqual([academy, local]);
    expect(split([academy, local], ["jamie", "jamie-club"]).missing).toBe(1);
  });
  test("says what is waiting", () => {
    expect(waitingWords(1, 0)).toBe("1 reply waiting");
    expect(waitingWords(2, 1)).toBe("2 replies and 1 academy thing waiting");
    expect(waitingWords(0, 0)).toBe("Nothing is waiting for you");
  });
});
