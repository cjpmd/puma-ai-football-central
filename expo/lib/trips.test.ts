import { describe, expect, test } from "bun:test";

import { alertWords, itemTimes, keepCopies, nextItem, tripDays, type TripItem } from "./trip-words";

const item = (day: string, startsAt: string, endsAt: string | null = null): TripItem => ({ id: `${day}${startsAt}`, day, startsAt, endsAt, kind: "travel", title: "Bus", place: null, detail: null });

describe("a trip on the phone", () => {
  test("lists every day, the empty ones too, across the end of a month", () => {
    const days = tripDays({ startsOn: "2027-03-27", endsOn: "2027-04-01", items: [item("2027-03-28", "06:00:00")] });
    expect(days.map((entry) => entry.day)).toEqual(["2027-03-27", "2027-03-28", "2027-03-29", "2027-03-30", "2027-03-31", "2027-04-01"]);
    expect(days.map((entry) => entry.items.length)).toEqual([0, 1, 0, 0, 0, 0]);
  });
  test("says what is on now, what is next, and nothing once the plan is done", () => {
    const items = [item("2027-04-01", "06:00:00"), item("2027-04-01", "10:00:00", "11:00:00")];
    expect(nextItem(items, new Date(2027, 3, 1, 5, 0))).toEqual({ item: items[0]!, on: false });
    expect(nextItem(items, new Date(2027, 3, 1, 6, 1))).toEqual({ item: items[1]!, on: false });
    expect(nextItem(items, new Date(2027, 3, 1, 10, 30))).toEqual({ item: items[1]!, on: true });
    expect(nextItem(items, new Date(2027, 3, 1, 11, 0))).toBeNull();
  });
  test("keeps no copy of a trip that is over", () => {
    const at = (endsOn: string) => ({ copy: { trip: { endsOn } } });
    expect(Object.keys(keepCopies({ over: at("2027-03-31"), today: at("2027-04-01") }, "2027-04-01"))).toEqual(["today"]);
  });
  test("never claims an alert that reached nobody", () => {
    expect(alertWords(0)).toContain("another way");
    expect(alertWords(null)).toContain("didn't go");
    expect(alertWords(1)).toBe("Alert sent to 1 device");
    expect(itemTimes(item("2027-04-01", "10:00:00", "11:10:00"))).toBe("10:00 to 11:10");
  });
});
