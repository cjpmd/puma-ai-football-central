import { describe, expect, it } from "vitest";
import { headlineOf, overall, scoresOf } from "@/lib/event-scores";
import type { DatabaseEvent } from "@/types/event";

const match = (over: Record<string, unknown>) => ({ id: "e", event_type: "match", title: "League match", opponent: "Rovers", is_home: true, ...over }) as unknown as DatabaseEvent;

describe("a match's scores, ours first", () => {
  it("reads every team of a split squad, with the name each one has", () => {
    const scores = scoresOf(match({ scores: { team_1: 3, opponent_1: 1, team_2: "0", opponent_2: "2" } }), { "1": "Purples" });
    expect(scores.map(({ name, ours, theirs, outcome }) => [name, ours, theirs, outcome])).toEqual([["Purples", 3, 1, "win"], [null, 0, 2, "loss"]]);
    expect(overall(scores)).toBe("draw");
  });
  it("turns an older home and away score round for an away match", () => {
    expect(scoresOf(match({ is_home: false, scores: { home: 4, away: 1 } }))[0]).toMatchObject({ ours: 1, theirs: 4, outcome: "loss" });
  });
  it("has none for training, or before a match", () => {
    expect(scoresOf(match({ event_type: "training", scores: { home: 1, away: 1 } }))).toEqual([]);
    expect(overall(scoresOf(match({ scores: null })))).toBeNull();
  });
  it("names a match by its opponent and anything else by its title", () => {
    expect(headlineOf(match({}))).toBe("v Rovers");
    expect(headlineOf(match({ event_type: "training", title: "Training" }))).toBe("Training");
  });
});
