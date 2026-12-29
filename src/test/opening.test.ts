import { describe, expect, it } from "vitest";

import { AWAY, beenAway, isWayIn } from "@/lib/opening";
import { AWAY as PHONE_AWAY } from "../../expo/lib/opening";

describe("the greeting on the website", () => {
  it("waits as long as the phone app does", () => {
    expect(AWAY).toBe(PHONE_AWAY);
    expect(beenAway(null, 5)).toBe(true);
    expect(beenAway(1000, 1000 + AWAY)).toBe(true);
    expect(beenAway(1000, 999 + AWAY)).toBe(false);
    expect(beenAway(5000, 1000)).toBe(false);
  });

  it("is for the way in, and never delays a link to something", () => {
    for (const path of ["/", "/auth", "/dashboard", "/dashboard/"])
      expect(isWayIn(path, ""), path).toBe(true);
    expect(isWayIn("/auth", "?view=sign-up&start=club")).toBe(true);
    expect(isWayIn("/auth", "?invitation=abc")).toBe(false);
    for (const path of [
      "/calendar",
      "/trips/1",
      "/reset-password",
      "/passport/1",
      "/academy/1",
    ])
      expect(isWayIn(path, "?eventId=1"), path).toBe(false);
  });
});
