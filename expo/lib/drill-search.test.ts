import { describe, expect, test } from "bun:test";

import { type Drill, filterDrills } from "./drill-search";

const drill = (name: string, tags: string[], description: string | null = null): Drill => ({
  id: name, name, description, minutes: null, difficulty: null, ageGroup: null, practiceDesign: null, howToPlay: null,
  coachTips: [], playerTips: [], variations: [], equipment: [], tags: tags.map((tag) => ({ id: tag, name: tag })), hasVideo: false,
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
});
