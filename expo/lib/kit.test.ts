import { expect, test } from "bun:test";

import { kitColourName, sizesFromText } from "./kit";

test("sizes are split on commas and lines, trimmed, without repeats", () => {
  expect(sizesFromText("S, M ,m\nL,, ")).toEqual(["S", "M", "L"]);
});
test("a colour outside the set reads as its code", () => {
  expect(kitColourName("#DC2626")).toBe("Red");
  expect(kitColourName("#123456")).toBe("#123456");
});
