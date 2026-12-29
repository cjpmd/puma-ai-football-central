import { describe, expect, test } from "bun:test";

import { STARTERS } from "./drill-board";
import { type Drill, drawingOf, filterDrills } from "./drill-search";

const drill = (name: string, tags: string[], description: string | null = null): Drill => ({
  id: name, name, description, minutes: null, difficulty: null, ageGroup: null, practiceDesign: null, howToPlay: null,
  coachTips: [], playerTips: [], variations: [], equipment: [], tags: tags.map((tag) => ({ id: tag, name: tag })), hasVideo: false, mine: false, drawing: null, board: null,
});
const library = [drill("Transition rondo", ["Passing"], "8v8 with quick switches"), drill("1v1 duels", ["Defending"]), drill("Finishing circuit", ["Shooting", "Passing"])];

describe("searching the drill library", () => {
  test("matches every word typed against names, descriptions and tags", () => {
    expect(filterDrills(library, "rondo 8v8", null).map((d) => d.name)).toEqual(["Transition rondo"]);
    expect(filterDrills(library, "passing", null).map((d) => d.name)).toEqual(["Transition rondo", "Finishing circuit"]);
    expect(filterDrills(library, "rondo shooting", null)).toEqual([]);
  });

  test("narrows to a chosen tag", () => {
    expect(filterDrills(library, "", "Defending").map((d) => d.name)).toEqual(["1v1 duels"]);
    expect(filterDrills(library, "circuit", "Passing").map((d) => d.name)).toEqual(["Finishing circuit"]);
  });

  test("shows only the person's own, together with a tag", () => {
    const own = library.map((one, index) => ({ ...one, mine: index > 0 }));
    expect(filterDrills(own, "", null, true).map((d) => d.name)).toEqual(["1v1 duels", "Finishing circuit"]);
    expect(filterDrills(own, "", "Passing", true).map((d) => d.name)).toEqual(["Finishing circuit"]);
  });
});

describe("the drawing that comes with a drill", () => {
  const board = STARTERS[1]!.board();
  test("is read when this build knows everything in it", () => {
    expect(drawingOf({ drawing: JSON.stringify(board) })).toEqual(JSON.parse(JSON.stringify(board)));
    expect(drawingOf({ drawing: null })).toBeNull();
  });
  test("is left out, and nothing breaks, when it comes from a newer website", () => {
    expect(drawingOf({ drawing: JSON.stringify({ ...board, items: [{ id: "x", kind: "hoop", x: 1, y: 1 }] }) })).toBeNull();
    expect(drawingOf({ drawing: JSON.stringify({ ...board, v: 2 }) })).toBeNull();
    expect(drawingOf({ drawing: "{" })).toBeNull();
  });
});
