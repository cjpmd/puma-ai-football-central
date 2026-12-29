import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { addStep, bendMove, bendTo, type BoardItem, clearMove, distance, type DrillBoard, emptyBoard, equipmentOf, extrasOf, pathsOf, kitFor, playingTime, put, removeItem, resize, spotsAfter, spotsAt, spotsDuring, STARTERS, along } from "@/lib/drill-board";
import { readBoard } from "@/lib/drill-board-schema";
import { addThing, dragTo, finishLine, flatThingAt, nearest, startLine } from "@/lib/drill-edit";
import { cameraFor, ON_END } from "@/lib/drill-scene";

const two = (): DrillBoard => ({
  ...emptyBoard(),
  items: [
    { id: "a", kind: "player", team: 0, number: 1, x: 5, y: 10 },
    { id: "b", kind: "player", team: 0, number: 2, x: 20, y: 10 },
    { id: "ball", kind: "ball", x: 5, y: 10, on: "a" },
  ],
});

describe("the drill board", () => {
  it("is the same file on the website and the phone", () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, "../..", file), "utf8");
    for (const file of ["drill-board.ts", "drill-scene.ts", "drill-edit.ts", "drill-starters.ts", "drill-voice.ts", "drill-3d.ts", "drill-3d-figure.ts", "drill-3d-stage.ts", "drill-voice-clips.ts", "use-narration.ts"]) expect(read(`expo/lib/${file}`), file).toBe(read(`src/lib/${file}`));
  });

  it("brings enough of everything for the drill that needs most, not for all of them at once", () => {
    const boards = [STARTERS[1]!.board(), STARTERS[2]!.board(), STARTERS[1]!.board()];
    expect(kitFor(boards).map((kit) => [kit.one, kit.count])).toEqual([["ball", 1], ["cone", 4], ["bib", 2], ["youth goal", 1], ["mannequin", 1]]);
  });

  it("keeps what a coach wrote down when the drawing's own kit is counted again", () => {
    const board = STARTERS[1]!.board();
    expect(extrasOf([...equipmentOf(board), "Spare balls"], board)).toEqual(["Spare balls"]);
    expect(extrasOf(["8 cones", "3 balls"], null)).toEqual(["8 cones", "3 balls"]);
  });

  it("reads back every starter it offers, and refuses anything else", () => {
    for (const starter of STARTERS) expect(readBoard(JSON.parse(JSON.stringify(starter.board()))), starter.name).toEqual(starter.board());
    expect(readBoard(null)).toBeNull();
    expect(readBoard({ v: 2 })).toBeNull();
    expect(readBoard({ ...two(), items: [{ id: "x", kind: "player", name: "A child" }] })).toBeNull();
  });

  it("drops anything that isn't part of the drawing, such as a name", () => {
    const board = readBoard({ ...two(), items: [{ ...two().items[0], name: "A child" }] });
    expect(JSON.stringify(board)).not.toContain("A child");
  });

  it("makes a ball dropped on a player a pass to them, into their run", () => {
    let board = addStep(two(), 0);
    board = put(board, "ball", 1, { x: 20.4, y: 10.2 });
    expect(board.steps[0]!.moves["ball"]?.on).toBe("b");
    board = put(board, "b", 1, { x: 25, y: 4 });
    const after = spotsAfter(board, 1);
    expect(distance(after["ball"]!, { x: 25, y: 4 })).toBeLessThan(1.5);
    expect(pathsOf(board, 0).map((path) => path.kind).sort()).toEqual(["pass", "run"]);
  });

  it("takes the ball along when the player who has it moves", () => {
    const board = put(addStep(two(), 0), "a", 1, { x: 12, y: 3 });
    expect(pathsOf(board, 0)[0]!.kind).toBe("dribble");
    for (const part of [0, 0.3, 0.7, 1]) {
      const spots = spotsDuring(board, 0, part);
      expect(distance(spots["ball"]!, spots["a"]!)).toBeLessThan(1.5);
    }
  });

  it("forgets a move when someone is put back where they were", () => {
    let board = put(addStep(two(), 0), "a", 1, { x: 12, y: 3 });
    board = put(board, "a", 1, { x: 5, y: 10 });
    expect(board.steps[0]!.moves).toEqual({});
    board = put(board, "ball", 1, { x: 20, y: 10 });
    board = put(board, "ball", 1, { x: 5, y: 10 });
    expect(board.steps[0]!.moves).toEqual({});
    expect(clearMove(put(board, "a", 1, { x: 9, y: 9 }), "a", 1).steps[0]!.moves).toEqual({});
  });

  it("never jumps between one move and the next", () => {
    for (const starter of STARTERS.slice(1)) {
      const board = starter.board();
      const length = playingTime(board);
      let before = spotsAt(board, 0).spots;
      for (let time = 0.02; time <= length + 0.02; time += 0.02) {
        const now = spotsAt(board, time).spots;
        for (const item of board.items) expect(distance(before[item.id]!, now[item.id]!), `${starter.name}, ${item.id} at ${time.toFixed(2)}`).toBeLessThan(1.6);
        before = now;
      }
    }
  });

  it("leaves the ball where it was when its player is taken away", () => {
    let board = put(addStep(two(), 0), "ball", 1, { x: 20, y: 10 });
    const was = spotsAfter(board, 1)["ball"]!;
    board = removeItem(board, "b");
    expect(board.steps[0]!.moves["ball"]?.on).toBeUndefined();
    expect(distance(spotsAfter(board, 1)["ball"]!, was)).toBeLessThan(0.05);
    board = removeItem(board, "a");
    expect(readBoard(JSON.parse(JSON.stringify(board)))).not.toBeNull();
  });

  it("bends a line to where its handle was dragged", () => {
    const from = { x: 2, y: 3 };
    const to = { x: 12, y: 9 };
    const bend = bendTo(from, to, along(from, to, 2.5, 0.5));
    expect(bend).toBeCloseTo(2.5);
    const board = bendMove(put(addStep(two(), 0), "a", 1, { x: 15, y: 10 }), "a", 1, 3);
    expect(spotsDuring(board, 0, 0.5)["a"]!.y).toBeCloseTo(7);
  });

  it("keeps everything on the pitch when it changes size", () => {
    const board = resize(STARTERS[1]!.board(), 10, 8);
    for (const item of board.items as BoardItem[]) {
      expect(item.x + (item.kind === "area" ? item.w : 0)).toBeLessThanOrEqual(10);
      expect(item.y + (item.kind === "area" ? item.h : 0)).toBeLessThanOrEqual(8);
    }
    expect(readBoard(board)).not.toBeNull();
  });

  it("keeps a whole line on the pitch, whichever way it was drawn", () => {
    const line = (dx: number, dy: number): DrillBoard => ({ ...two(), items: [{ id: "l", kind: "line", x: 15, y: 10, dx, dy, colour: "#ffffff", dotted: true }] });
    for (const [dx, dy] of [[10, 0], [-10, 0], [4, -8]] as const) {
      for (const to of [{ x: -5, y: -5 }, { x: 99, y: 99 }]) {
        const [item] = put(line(dx, dy), "l", 0, to).items;
        if (item?.kind !== "line") throw new Error("the line went missing");
        for (const x of [item.x, item.x + item.dx]) expect(x >= 0 && x <= 30).toBe(true);
        for (const y of [item.y, item.y + item.dy]) expect(y >= 0 && y <= 20).toBe(true);
        expect([item.dx, item.dy]).toEqual([dx, dy]);
      }
    }
    expect(resize(line(10, 4), 60, 40).items[0]).toMatchObject({ dx: 20, dy: 8 });
    expect(readBoard(line(10, 0))).toEqual(line(10, 0));
  });

  it("counts what to bring, with bibs for all but the biggest team", () => {
    expect(equipmentOf(STARTERS[1]!.board())).toEqual(["1 ball", "4 cones", "2 bibs"]);
  });

  it("reads a tap back to the place it was drawn, from above and tilted", () => {
    for (const tilt of [0, 0.4, 1]) {
      const camera = cameraFor(STARTERS[3]!.board(), tilt);
      const back = camera.ground(camera.at(37, 9));
      expect(back.x).toBeCloseTo(37);
      expect(back.y).toBeCloseTo(9);
    }
  });
});

describe("a pitch standing on end, for a phone", () => {
  const board = { ...emptyBoard(30, 20) };
  it.each([0, 0.4, 1])("reads a tap back to the same place, tilted %s", (tilt) => {
    for (const spin of [0, ON_END, 0.8, -2.4]) {
      const camera = cameraFor(board, tilt, spin);
      for (const [x, y] of [[0, 0], [30, 20], [7, 13], [22.5, 4]] as const) {
        const back = camera.ground(camera.at(x, y));
        expect(back.x).toBeCloseTo(x, 6);
        expect(back.y).toBeCloseTo(y, 6);
      }
    }
  });

  it("is taller than it is wide, with the right-hand end at the top", () => {
    const camera = cameraFor(board, 0, ON_END);
    expect(camera.box.h).toBeGreaterThan(camera.box.w);
    expect(camera.at(30, 10).y).toBeLessThan(camera.at(0, 10).y);
    expect(camera.at(15, 20).x).toBeGreaterThan(camera.at(15, 0).x);
  });
});

describe("what a coach's hand does", () => {
  const start = addThing(addThing(emptyBoard(), "team0", { x: 5, y: 10 })!.board, "team0", { x: 20, y: 6 })!.board;
  const [one, other] = start.items.map((item) => item.id) as [string, string];
  const withBall = addThing(start, "ball", { x: 5.3, y: 10.2 })!;

  it("numbers players and gives a ball to whoever it is put on", () => {
    expect(start.items.map((item) => item.kind === "player" && item.number)).toEqual([1, 2]);
    expect(withBall.board.items.find((item) => item.id === withBall.id)).toMatchObject({ kind: "ball", on: one });
  });

  it("drags a pass onto a player, and keeps the grip it had", () => {
    const moved = addStep(withBall.board, 0);
    const passed = dragTo(moved, { what: "item", id: withBall.id, grab: { x: 0, y: 0 } }, 1, { x: 20.4, y: 6.2 });
    expect(passed.steps[0]!.moves[withBall.id]).toMatchObject({ on: other });
    const run = dragTo(moved, { what: "item", id: one, grab: { x: 1, y: -1 } }, 1, { x: 9, y: 9 });
    expect(run.steps[0]!.moves[one]).toMatchObject({ x: 10, y: 8 });
  });

  it("picks the closest thing to a finger, and nothing when it is far from everything", () => {
    const look = { board: withBall.board, spots: spotsAfter(withBall.board, 0), paths: [], stage: 0, selected: null, seen: (at: { x: number; y: number }) => ({ x: at.x * 13, y: at.y * 13 }) };
    const ball = look.spots[withBall.id]!;
    expect(nearest(look, { x: ball.x * 13 + 4, y: ball.y * 13 + 4 })).toMatchObject({ what: "item", key: withBall.id });
    expect(nearest(look, { x: 20 * 13 - 12, y: 6 * 13 })).toMatchObject({ what: "item", key: other });
    expect(nearest(look, { x: 13 * 13, y: 18 * 13 })).toBeNull();
  });

  it("draws a line right across when it was only tapped, and finds areas and lines under a finger", () => {
    const line = startLine(emptyBoard(), { x: 12, y: 7 })!;
    const across = finishLine(line.board, line.id);
    expect(across.items[0]).toMatchObject({ x: 12, y: 0, dx: 0, dy: 20 });
    expect(flatThingAt(across, { x: 12.3, y: 15 }, 0.8)).toBe(line.id);
    expect(flatThingAt(across, { x: 15, y: 15 }, 0.8)).toBeNull();
    const area = addThing(across, "area", { x: 22, y: 10 })!;
    expect(flatThingAt(area.board, { x: 22, y: 10 }, 0.8)).toBe(area.id);
  });
});

describe("going to a move", () => {
  it("lands in that move, not at the end of the one before", async () => {
    const { STARTER_DRILLS } = await import("@/lib/drill-starters");
    const { spotsAt } = await import("@/lib/drill-board");
    for (const drill of STARTER_DRILLS) {
      const board = drill.board();
      let start = 0;
      board.steps.forEach((step, index) => {
        expect(spotsAt(board, start).step, `${drill.name}, move ${index + 1}`).toBe(index);
        start += step.seconds;
      });
    }
  });
});
