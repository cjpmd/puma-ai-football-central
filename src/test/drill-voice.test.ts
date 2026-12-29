import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { STARTER_DRILLS } from "@/lib/drill-starters";
import { clipOf, clipPath, isRecorded, linesFor, sentences, spoken } from "@/lib/drill-voice";

describe("reading a drill out", () => {
  it("says football shorthand in words", () => {
    expect(spoken("4 v 4 on 30 × 20 m")).toBe("4 versus 4 on 30 by 20 metres");
    expect(spoken("A 10 m square, 7-a-side")).toBe("A 10 metre square, 7 a side");
    expect(spoken("An 18 × 12 m pitch")).toBe("An 18 by 12 metre pitch");
    expect(spoken("Two 10 m squares with a 6 m gap")).toBe("Two 10 metre squares with a 6 metre gap");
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

  it("has a recording of every ready-made drill, and never one recording for two different lines", () => {
    const heard = new Map<string, string>();
    for (const { board, words, name } of STARTER_DRILLS) {
      const lines = linesFor(board(), { about: words.description, setUp: words.practice_design, points: words.coach_tips });
      expect(isRecorded(lines), `${name}: run scripts/record-drill-voice.py`).toBe(true);
      for (const { text } of lines) {
        expect(existsSync(`public${clipPath(text)}`), text).toBe(true);
        expect(heard.get(clipOf(text)) ?? spoken(text)).toBe(spoken(text));
        heard.set(clipOf(text), spoken(text));
      }
    }
  });

  it("leaves a drill with a line of the coach's own to the device's voice", () => {
    const { board, words } = STARTER_DRILLS[0]!;
    expect(isRecorded(linesFor(board(), { about: words.description }))).toBe(true);
    expect(isRecorded(linesFor(board(), { about: "Something a coach typed." }))).toBe(false);
  });

  it("copes with a drill that has no words", () => {
    expect(sentences(null)).toEqual([]);
    expect(linesFor({ ...STARTER_DRILLS[0]!.board(), steps: [] })).toEqual([]);
  });
});
