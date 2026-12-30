import { describe, expect, it } from "vitest";

import { playingTime, spotsAfter } from "@/lib/drill-board";
import { readBoard } from "@/lib/drill-board-schema";
import type { SavedPeriod } from "@/lib/line-up";
import { lineupKits } from "@/lib/phone-rules";
import { buildTactic, dress, lineOf, READY, readyFor, shapesFor, TACTIC_FORMATS } from "@/lib/tactics";
import { lineupFrom } from "@/lib/tactics-data";

const every = TACTIC_FORMATS.flatMap((format) => shapesFor(format).flatMap((ours) => shapesFor(format).map((theirs) => ({ format, ours, theirs }))));

describe("tactics", () => {
  it("are laid out for every pair of formations, with nobody on top of anybody or off the pitch", () => {
    for (const { format, ours, theirs } of every) {
      for (const one of [...READY.filter((ready) => !ready.only || ready.only === format), null]) {
        const board = buildTactic(one, format, ours.id, theirs.id);
        const what = `${one?.id} ${format} ${ours.id} v ${theirs.id}`;
        expect(readBoard(JSON.parse(JSON.stringify(board))), what).toEqual(board);
        expect(board.items.filter((item) => item.kind === "player"), what).toHaveLength(ours.positions.length + theirs.positions.length);
        for (let stage = 0; stage <= board.steps.length; stage++) {
          const spots = Object.entries(spotsAfter(board, stage)).filter(([id]) => /^[ut]\d/.test(id));
          for (const [a, [, p]] of spots.entries()) {
            expect(p.x >= 0 && p.x <= board.pitch.w && p.y >= 0 && p.y <= board.pitch.h, what).toBe(true);
            for (const [, q] of spots.slice(a + 1)) if (Math.hypot(p.x - q.x, p.y - q.y) < board.pitch.w * 0.036) throw new Error(`${what}: two players in one place in move ${stage}`);
          }
        }
      }
    }
  });

  it("say something in every move and to every line, without heading or offside", () => {
    for (const one of READY) {
      expect(playingTime(buildTactic(one, "11-a-side"))).toBeGreaterThan(3);
      expect(one.stages.slice(1).every((stage) => stage.n), one.id).toBe(true);
      expect(Object.values(one.jobs).every(Boolean), one.id).toBe(true);
      expect(JSON.stringify(one)).not.toMatch(/\bhead(er|ing|s)?\b|offside/i);
    }
  });

  it("have their own for nine-a-side, shown first and only there", () => {
    expect(readyFor("9-a-side")[0]).toMatchObject({ name: "Made for 9-a-side", tactics: { length: 6 } });
    expect(readyFor("7-a-side").flatMap((group) => group.tactics)).toHaveLength(9);
    expect(readyFor("9-a-side").flatMap((group) => group.tactics)).toHaveLength(15);
  });

  it("wear the team's kit, and never leave the two sides looking alike", () => {
    const board = buildTactic(READY[0]!, "9-a-side");
    const red = dress(board, null, null, lineupKits({ home: { shirtColor: "#ef4444" }, goalkeeper: { shirtColor: "#10b981" } }, "home")).board;
    expect(red.teams[0]).toBe("#ef4444");
    expect(red.teams[1]).not.toBe("#dc2626");
    expect(red.teams[3]).not.toBe("#16a34a");
    const striped = dress(board, null, null, lineupKits({ home: { shirtColor: "#ffffff", stripeColor: "#000000", pattern: "stripes" } }, "home")).board;
    expect(striped.kits?.[0]).toMatchObject({ pattern: "stripes", stripeColor: "#000000" });
    expect(striped.teams[1]).toBe("#dc2626");
    expect(readBoard(striped)).not.toHaveProperty("kits");
  });

  it("know which line a place in the formation is in", () => {
    expect([0, 1, 4, 5, 9].map((slot) => lineOf("11-a-side", "1-4-4-2", slot))).toEqual(["gk", "def", "def", "mid", "fwd"]);
    expect([0, 1, 3, 6].map((slot) => lineOf("7-a-side", "1-2-3-1", slot))).toEqual(["gk", "def", "mid", "fwd"]);
  });
});

describe("the names on a tactic", () => {
  const formation = shapesFor("7-a-side").find((one) => one.id === "1-2-3-1")!;
  const row = (team: number, period: number, ids: string[]): SavedPeriod => ({
    team_number: team, period_number: period, formation: formation.id, duration_minutes: 25, captain_id: null, performance_category_id: null, staff_selection: [], substitute_players: [],
    player_positions: ids.map((id, i) => ({ playerId: id, position: formation.positions[i]!.position, x: formation.positions[i]!.x, y: formation.positions[i]!.y })),
  });
  const who = (id: string) => ({ name: id.toUpperCase(), number: 30 });
  const board = buildTactic(READY[0]!, "7-a-side", "1-2-3-1");

  it("come from the team the viewer's own player starts in, and are never in the drawing", () => {
    const lineup = lineupFrom([row(1, 1, ["a", "b"]), row(2, 1, ["c", "d"])], "7-a-side", ["d"], who);
    const shown = dress(board, "1-2-3-1", lineup);
    expect(shown.names).toEqual({ u0: "C", u1: "D" });
    expect(shown.mine).toEqual(["u1"]);
    expect(shown.board.items.find((item) => item.id === "u1")).toMatchObject({ number: 30 });
    expect(JSON.stringify(shown.board)).not.toContain('"D"');
    expect(board.items.find((item) => item.id === "u1")).toMatchObject({ number: 2 });
  });

  it("stay off when the line-up is kept back, or plays another shape", () => {
    expect(lineupFrom([], "7-a-side", ["d"], who)).toBeNull();
    expect(dress(board, "1-2-3-1", null)).toEqual({ board, names: {}, mine: [] });
    expect(dress(board, "1-3-2-1", lineupFrom([row(1, 1, ["a"])], "7-a-side", [], who)).names).toEqual({});
    expect(dress(board, null, lineupFrom([row(1, 1, ["a"])], "7-a-side", [], who)).names).toEqual({});
  });
});
