import { describe, expect, test } from "bun:test";

import { CAPTION_HEIGHT, layoutPitch, PITCH_HEIGHT, PITCH_WIDTH } from "./pitch";

const at = (...spots: [number, number][]) => spots.map(([x, y]) => ({ x, y }));
const back4 = [20, 40, 60, 80].map((x) => [x, 62] as [number, number]);

function covered(players: { x: number; y: number }[], format: string) {
  const { width, spots } = layoutPitch(players, format);
  const height = width * 1.2 + CAPTION_HEIGHT;
  return spots.some((a, i) => spots.some((b, j) => i < j && Math.abs(a.x - b.x) < width * 0.97 - 0.01 && Math.abs(a.top - b.top) < height - 0.01));
}

describe("a line-up on the pitch", () => {
  test("shirts grow as the game gets smaller", () => {
    const one = at([50, 88]);
    expect(["11-a-side", "9-a-side", "7-a-side", "5-a-side", "4-a-side"].map((format) => layoutPitch(one, format).width)).toEqual([64, 76, 86, 96, 112]);
  });

  test("the busiest formations keep their size and nobody covers anybody", () => {
    const elevens = at([50, 88], ...back4, [40, 46], [60, 46], [22, 31], [50, 31], [78, 31], [50, 14]);
    const nines = at([50, 88], [30, 64], [70, 64], [22, 46], [50, 46], [78, 46], [35, 31], [65, 31], [50, 14]);
    expect(layoutPitch(elevens, "11-a-side").width).toBe(64);
    expect(covered(elevens, "11-a-side")).toBe(false);
    expect(layoutPitch(nines, "9-a-side").width).toBe(76);
    expect(covered(nines, "9-a-side")).toBe(false);
  });

  test("players placed close together get smaller shirts, not hidden ones", () => {
    const crowd = at([50, 88], [50, 74], [50, 60], [50, 46], [50, 32], [50, 18]);
    expect(layoutPitch(crowd, "7-a-side").width).toBeLessThan(86);
    expect(covered(crowd, "7-a-side")).toBe(false);
  });

  test("players on top of one another are still all drawn, on the pitch", () => {
    const { spots } = layoutPitch(Array.from({ length: 11 }, () => ({ x: 50, y: 50 })), "11-a-side");
    expect(spots).toHaveLength(11);
    for (const spot of spots) {
      expect(spot.x > 0 && spot.x < PITCH_WIDTH && spot.top > 0 && spot.top < PITCH_HEIGHT).toBe(true);
    }
  });

  test("an unnamed format goes by the number of players", () => {
    expect(layoutPitch(at([50, 90], [50, 60], [25, 28], [75, 28], [50, 13]), null).width).toBe(96);
  });
});
