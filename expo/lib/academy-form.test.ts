import { describe, expect, test } from "bun:test";

import { asDate, asTime, forNext, missing, settled, showing, startingAnswers, toggled, toSend, type FormField } from "./academy-form";

const field = (key: string, over: Partial<FormField> = {}): FormField => ({ key, label: key, kind: "text", value: "", needed: false, options: [], when: null, ...over });

describe("academy forms", () => {
  const outcome = field("outcome", { kind: "choice", value: "stay" });
  const why = field("why", { needed: true, when: { key: "outcome", is: ["leave"] } });
  test("a question is asked, needed and sent only while it is on show", () => {
    const fields = [outcome, why];
    const start = startingAnswers(fields);
    expect(showing(why, start)).toBe(false);
    expect(missing(fields, start)).toBeNull();
    const leaving = { outcome: "leave", why: "" };
    expect(missing(fields, leaving)).toBe('Fill in "why" first.');
    expect(toSend(fields, { outcome: "stay", why: "typed, then hidden" }, { player: "p1", gone: undefined })).toEqual({ outcome: "stay", why: "", player: "p1" });
  });
  test("links and amounts are checked before they are sent", () => {
    expect(missing([field("Link", { kind: "link" })], { Link: "example.com" })).toContain("https://");
    expect(missing([field("Height", { kind: "number" })], { Height: "tall" })).toBe("Height needs to be a number.");
    expect(missing([field("Height", { kind: "number" })], { Height: "151,5" })).toBeNull();
    expect(missing([field("Checked with the office", { kind: "tick", needed: true })], {})).toBe("Confirm: checked with the office.");
  });
  test("one after another: the next player, the same day, nothing else carried over", () => {
    const fields = [field("player", { kind: "choice", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] }), field("day", { kind: "date" }), field("height", { kind: "number" })];
    const next = forNext(fields, { player: "a", day: "2026-12-26", height: "151" }, "player");
    expect(next).toEqual({ player: "b", day: "2026-12-26", height: "" });
    expect(forNext(fields, next, "player").player).toBe("");
  });
  test("days and times survive the picker", () => {
    expect(asTime(asDate("time", "09:05"))).toBe("09:05");
    const day = asDate("date", "2026-02-28");
    expect([day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([2026, 1, 28]);
  });
  test("people are ticked and unticked", () => {
    expect(toggled("a,b", "a")).toBe("b");
    expect(toggled("", "c")).toBe("c");
    expect(settled({ a: "1", b: undefined })).toEqual({ a: "1" });
  });
});
