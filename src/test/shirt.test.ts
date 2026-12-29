import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { drawShirt, type ShirtDesign, shirtNumber } from "@/lib/shirt";
import { designedKit, KIT_PATTERNS } from "@/lib/phone-rules";

const design: ShirtDesign = {
  shirtColor: "#f97316",
  sleeveColor: "#1e3a8a",
  stripeColor: "#1e3a8a",
  collarColor: "#1e3a8a",
  pattern: "solid",
  numberColor: "#000000",
  collarStyle: "crew",
  longSleeves: false,
};

describe("the shirt drawing", () => {
  it("is the same file on the website and the phone", () => {
    const read = (file: string) => readFileSync(path.resolve(__dirname, "../..", file), "utf8");
    expect(read("expo/lib/shirt.ts")).toBe(read("src/lib/shirt.ts"));
  });

  it("draws every pattern a kit can be saved with", () => {
    for (const pattern of KIT_PATTERNS) {
      if (pattern === "solid") continue;
      expect(drawShirt({ ...design, pattern }, "back").pattern, pattern).not.toBe("");
    }
    expect(drawShirt({ ...design, pattern: "from a newer build" }, "back").pattern).toBe("");
  });

  it("never lets a number vanish into the shirt", () => {
    expect(drawShirt({ ...design, numberColor: design.shirtColor }, "back").numberColor).toBe("#000000");
    expect(drawShirt({ ...design, numberColor: "#ffffff" }, "back").numberColor).toBe("#ffffff");
  });

  it("outlines the number where a pattern runs behind it", () => {
    expect(drawShirt(design, "back").numberOutline).toBeNull();
    expect(drawShirt({ ...design, pattern: "stripes" }, "back").numberOutline).toBe(design.shirtColor);
  });

  it("fits one, two and three figures, and none", () => {
    expect([7, 10, 100, null].map((n) => shirtNumber(n).length)).toEqual([1, 2, 3, 0]);
    expect(shirtNumber(100)[0]!.scale).toBeLessThan(shirtNumber(10)[0]!.scale);
  });
});

describe("the kit a phone opens with", () => {
  it("is the team's home kit, and nothing where nobody has designed one", () => {
    expect(designedKit({ home: { shirtColor: "#dc2626" } })?.shirtColor).toBe("#dc2626");
    for (const none of [null, undefined, "", {}, { away: { shirtColor: "#dc2626" } }, { home: null }]) expect(designedKit(none)).toBeNull();
  });
});
