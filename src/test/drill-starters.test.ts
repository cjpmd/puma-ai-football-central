import { describe, expect, it } from "vitest";

import { distance, spotsAfter, tokenSize } from "@/lib/drill-board";
import { readBoard } from "@/lib/drill-board-schema";
import { suitsAge } from "@/lib/drill-ages";
import { nameTaken, AGE_BANDS, FORMATS, STARTER_DRILLS, TOPICS } from "@/lib/drill-starters";

describe("the ready-made drills", () => {
  it("has thirty-one, each with its own name", () => {
    expect(new Set(STARTER_DRILLS.map((drill) => drill.name)).size).toBe(31);
  });

  it("has something for every age, game and subject", () => {
    for (const topic of TOPICS) expect(STARTER_DRILLS.some((drill) => drill.topic === topic), topic).toBe(true);
    for (const format of FORMATS) expect(STARTER_DRILLS.filter((drill) => drill.formats.includes(format)).length, format).toBeGreaterThan(4);
    for (const band of AGE_BANDS) expect(STARTER_DRILLS.filter((drill) => drill.ages[0] <= band.to && drill.ages[1] >= band.from).length, band.name).toBeGreaterThan(4);
  });

  it.each(STARTER_DRILLS)("$name can be saved, stays on the pitch and nobody stands on anyone", (drill) => {
    const board = drill.board();
    expect(readBoard(JSON.parse(JSON.stringify(board)))).toEqual(board);
    const people = board.items.filter((item) => item.kind === "player" || item.kind === "coach");
    for (let stage = 0; stage <= board.steps.length; stage++) {
      const spots = spotsAfter(board, stage);
      for (const [index, one] of people.entries()) {
        const at = spots[one.id]!;
        expect(at.x >= 0 && at.x <= board.pitch.w && at.y >= 0 && at.y <= board.pitch.h, `${one.id} at stage ${stage}`).toBe(true);
        for (const other of people.slice(index + 1)) expect(distance(at, spots[other.id]!), `${one.id} and ${other.id} at stage ${stage}`).toBeGreaterThan(tokenSize(board) * 0.75);
      }
    }
  });

  it.each(STARTER_DRILLS)("$name only moves things that are there, at a speed people run", (drill) => {
    const board = drill.board();
    for (const [index, step] of board.steps.entries()) {
      expect(step.note).not.toBe("");
      const before = spotsAfter(board, index);
      const after = spotsAfter(board, index + 1);
      for (const key of Object.keys(step.moves)) {
        expect(before[key], key).toBeDefined();
        const speed = distance(before[key]!, after[key]!) / step.seconds;
        expect(speed, `${key} in move ${index + 1}`).toBeLessThan(board.items.find((item) => item.id === key)!.kind === "ball" ? 19 : 8);
      }
    }
  });

  it("never asks for heading, and says how to make each one easier or harder", () => {
    for (const drill of STARTER_DRILLS) {
      expect(JSON.stringify([drill.words, drill.board().steps.map((step) => step.note)]), drill.name).not.toMatch(/\bhead(er|ers|ing|ed)\b/i);
      expect(drill.words.coach_tips.length).toBeGreaterThan(2);
      expect(drill.words.variations.length).toBeGreaterThan(1);
    }
  });

  it("suits the age groups it names", () => {
    expect(["U8", "U9", "U13", "U14", "Senior"].map((group) => suitsAge("Ages 8 to 12", group))).toEqual([false, true, true, false, false]);
    expect(["U11", "U12", "Senior"].map((group) => suitsAge("Ages 11 to adult", group))).toEqual([false, true, true]);
    expect([suitsAge(null, "U9"), suitsAge("U9", "U9"), suitsAge("U9", "U10"), suitsAge("All Ages", "U10")]).toEqual([false, true, false, true]);
  });
});

describe("the name of a coach's own version", () => {
  it("can't be the original's, whatever the capitals and spaces", () => {
    expect(nameTaken("3 v 2 to goal")).toBe("3 v 2 to goal");
    expect(nameTaken("  3 V 2  to Goal ")).toBe("3 v 2 to goal");
    expect(nameTaken("Our own warm-up", { name: "Our own warm-up", mine: false })).toBe("Our own warm-up");
  });

  it("is free when it is new, or already theirs", () => {
    expect(nameTaken("3 v 2 to goal, U13s")).toBeNull();
    expect(nameTaken("Our own warm-up", { name: "Our own warm-up", mine: true })).toBeNull();
    expect(nameTaken("Rondo, 5 v 2", { name: "Our own warm-up", mine: true })).toBe("Rondo, 5 v 2");
  });
});
