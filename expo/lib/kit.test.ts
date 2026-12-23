import { expect, test } from "bun:test";

import { kitColourName, recolour, sizesFromText } from "./kit";

test("sizes are split on commas and lines, trimmed, without repeats", () => {
  expect(sizesFromText("S, M ,m\nL,, ")).toEqual(["S", "M", "L"]);
});
test("a colour outside the set reads as its code", () => {
  expect(kitColourName("#DC2626")).toBe("Red");
  expect(kitColourName("#123456")).toBe("#123456");
});

test("a new shirt colour takes matching sleeves and an unchosen number with it", () => {
  const design = { shirtColor: "#ffffff", sleeveColor: "#ffffff", stripeColor: "#dc2626", collarColor: "#dc2626", numberColor: "#000000", shortsColor: "#000000", socksColor: "#000000" };
  expect(recolour(design, "shirtColor", "#1e3a8a")).toEqual({ shirtColor: "#1e3a8a", sleeveColor: "#1e3a8a", numberColor: "#ffffff" });
  expect(recolour({ ...design, sleeveColor: "#dc2626", numberColor: "#dc2626" }, "shirtColor", "#1e3a8a")).toEqual({ shirtColor: "#1e3a8a" });
  expect(recolour(design, "numberColor", "#dc2626")).toEqual({ numberColor: "#dc2626" });
});
