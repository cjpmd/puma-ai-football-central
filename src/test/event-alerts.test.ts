import { afterEach, describe, expect, it, vi } from "vitest";

import { newEventAlert, sendEventAlert, type NewEvent } from "@/lib/event-alerts";

const match: NewEvent = { id: "e", title: "Match", opponent: "Broughty Colts", date: "2999-01-05", startTime: "10:30:00", place: "Riverside Park", count: 1 };
const backend = (invoke: ReturnType<typeof vi.fn>) => ({ functions: { invoke } }) as unknown as Parameters<typeof sendEventAlert>[0];

describe("the alert for a new event", () => {
  afterEach(() => vi.restoreAllMocks());

  it("says who, when and where, and asks", () => {
    expect(newEventAlert({ ...match, date: "2026-12-26" })).toEqual({ title: "New: v Broughty Colts", body: "Sat 26 Dec at 10:30, Riverside Park. Are you going?" });
    expect(newEventAlert({ ...match, title: "Training", opponent: null, date: "2026-12-29", startTime: null, place: null })).toEqual({ title: "New: Training", body: "Tue 29 Dec. Are you going?" });
    expect(newEventAlert({ ...match, title: "Training", opponent: null, date: "2026-12-29", place: null, count: 10 }).body).toBe("10 dates, from Tue 29 Dec at 10:30. Say which you're going to.");
  });

  it("has reply buttons for a single event only", async () => {
    const invoke = vi.fn(async () => ({ error: null }));
    await sendEventAlert(backend(invoke), match, ["mum"]);
    await sendEventAlert(backend(invoke), { ...match, count: 4 }, ["mum"]);
    expect(invoke).toHaveBeenNthCalledWith(1, "send-push-notification", { body: expect.objectContaining({ eventId: "e", userIds: ["mum"], askReply: true }) });
    expect(invoke).toHaveBeenNthCalledWith(2, "send-push-notification", { body: expect.objectContaining({ askReply: false }) });
  });

  it("sends nothing for a day gone by or with nobody to tell, and never fails the event", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const invoke = vi.fn(async () => Promise.reject(new Error("down")));
    await sendEventAlert(backend(invoke), { ...match, date: "2020-01-01" }, ["mum"]);
    await sendEventAlert(backend(invoke), match, []);
    expect(invoke).not.toHaveBeenCalled();
    await expect(sendEventAlert(backend(invoke), match, ["mum"])).resolves.toBeUndefined();
  });
});
