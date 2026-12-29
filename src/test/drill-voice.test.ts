import { describe, expect, it } from "vitest";

import { STARTER_DRILLS } from "@/lib/drill-starters";
import { linesFor, sentences, spoken } from "@/lib/drill-voice";

describe("reading a drill out", () => {
  it("says football shorthand in words", () => {
    expect(spoken("4 v 4 on 30 × 20 m")).toBe("4 versus 4 on 30 by 20 metres");
    expect(spoken("A 10 m square, 7-a-side")).toBe("A 10 metre square, 7 a side");
  });

  it("keeps each piece short, and in order: set-up, every move, then the points", () => {
    for (const { board, words, name } of STARTER_DRILLS) {
      const drawn = board();
      const lines = linesFor(drawn, { about: words.description, setUp: words.practice_design, points: words.coach_tips });
      const moves = lines.map((line) => line.move);
      expect(moves, name).toEqual([...moves].sort((a, b) => a - b));
      expect(moves.filter((move) => move >= 0 && move < drawn.steps.length)).toHaveLength(drawn.steps.length);
      for (const line of lines) expect(line.text.length, line.text).toBeLessThan(230);
    }
  });

  it("copes with a drill that has no words", () => {
    expect(sentences(null)).toEqual([]);
    expect(linesFor({ ...STARTER_DRILLS[0]!.board(), steps: [] })).toEqual([]);
  });
});
