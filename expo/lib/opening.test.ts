import { describe, expect, test } from "bun:test";

import { AWAY, beenAway, nextOpening, shirtName, shirtToHang } from "./opening";
import { drawnLetters } from "./shirt-letters";

const kit = (shirtColor: string) => ({ shirtColor, sleeveColor: shirtColor, stripeColor: "#ffffff", collarColor: "#ffffff", pattern: "solid", numberColor: "#ffffff", collarStyle: "crew", longSleeves: false });
const today = "2027-01-09";
const match = (teamId: string, replies: { playerId: string | null; going: boolean | null }[], over = {}) => ({ teamId, isMatch: true, date: today, replies, ...over });
const parent = {
  name: "Shona McDonald",
  teams: [
    { id: "red", isStaff: false, kit: kit("#dc2626") },
    { id: "blue", isStaff: false, kit: kit("#3b82f6") },
  ],
  players: [
    { id: "p1", name: "Andrew M", squadNumber: 7, teamId: "red" },
    { id: "p2", name: "Skye M", squadNumber: 4, teamId: "blue" },
  ],
};
const coach = { name: "Chris McDonald", teams: [{ id: "red", isStaff: true, kit: kit("#dc2626") }, { id: "blue", isStaff: true, kit: kit("#3b82f6") }], players: [] };

test("greets someone who has been away eight hours, and not before", () => {
  expect(beenAway(null, 5)).toBe(true);
  expect(beenAway(1000, 1000 + AWAY)).toBe(true);
  expect(beenAway(1000, 999 + AWAY)).toBe(false);
  expect(beenAway(5000, 1000)).toBe(false);
});

describe("whose turn", () => {
  const { shirt } = shirtToHang(coach, [], today, 0, "red");
  test("kick-off first, then round in order", () => {
    expect(nextOpening(null, shirt, false)).toBe("kickoff");
    expect(nextOpening("kickoff", shirt, false)).toBe("lights");
    expect(nextOpening("lights", shirt, false)).toBe("corner");
    expect(nextOpening("corner", shirt, false)).toBe("kickoff");
  });
  test("without a kit the other two take turns", () => {
    expect(nextOpening("kickoff", null, false)).toBe("corner");
    expect(nextOpening("corner", null, false)).toBe("kickoff");
    expect(nextOpening("kickoff", null, true)).toBe("corner");
  });
  test("match day is for the shirt", () => {
    for (const last of [null, "kickoff", "lights", "corner"] as const) expect(nextOpening(last, shirt, true)).toBe("lights");
  });
});

describe("whose shirt", () => {
  test("the child playing today", () => {
    for (const turn of [0, 1, 2]) {
      const hung = shirtToHang(parent, [match("blue", [{ playerId: "p2", going: null }])], today, turn, "red");
      expect(hung.playing).toBe(true);
      expect(hung.shirt?.name).toBe("SKYE");
      expect(hung.shirt?.number).toBe(4);
      expect(hung.shirt?.design.shirtColor).toBe("#3b82f6");
    }
  });
  test("children take turns on other days", () => {
    expect([0, 1, 2].map((turn) => shirtToHang(parent, [], today, turn, "red").shirt?.name)).toEqual(["ANDREW", "SKYE", "ANDREW"]);
  });
  test("one who can't make it isn't playing, nor is training or another day a match", () => {
    expect(shirtToHang(parent, [match("red", [{ playerId: "p1", going: false }])], today, 0, "red").playing).toBe(false);
    expect(shirtToHang(parent, [match("red", [{ playerId: "p1", going: true }], { isMatch: false })], today, 0, "red").playing).toBe(false);
    expect(shirtToHang(parent, [match("red", [{ playerId: "p1", going: true }], { date: "2027-01-10" })], today, 0, "red").playing).toBe(false);
  });
  test("one called up wears the other squad's shirt", () => {
    expect(shirtToHang(parent, [match("blue", [{ playerId: "p1", going: true }])], today, 0, "red").shirt).toMatchObject({ name: "ANDREW", design: { shirtColor: "#3b82f6" } });
  });
  test("a coach has their own name and no number, in the team that plays today or the one they chose", () => {
    expect(shirtToHang(coach, [], today, 0, "red").shirt).toMatchObject({ name: "CHRIS", number: null, design: { shirtColor: "#dc2626" } });
    expect(shirtToHang(coach, [match("blue", [{ playerId: null, going: null }])], today, 0, "red").shirt?.design.shirtColor).toBe("#3b82f6");
  });
  test("nobody, no kit, or what an older build saved", () => {
    expect(shirtToHang(null, [], today, 0, null)).toEqual({ shirt: null, playing: false });
    const old = { ...parent, teams: parent.teams.map(({ id, isStaff }) => ({ id, isStaff })) };
    expect(shirtToHang(old, [match("red", [{ playerId: "p1", going: true }])], today, 0, "red").shirt).toBeNull();
  });
});

test("a name on the shoulders", () => {
  expect(shirtName("Zoë Kerr")).toBe("ZOË");
  expect(shirtName("someone@example.com")).toBe("");
  expect(drawnLetters("ZOË")).toHaveLength(3);
  expect(drawnLetters("O'NEIL-ŁUCJA")).toHaveLength(12);
  const reach = (name: string) => Math.max(...drawnLetters(name).map((letter) => Math.abs(letter.x)));
  expect(reach("CHRISTOPHER-ALEXANDER")).toBeLessThan(44);
  // Outside the letters there are, nothing is drawn rather than half a name.
  expect(drawnLetters("李")).toEqual([]);
});
