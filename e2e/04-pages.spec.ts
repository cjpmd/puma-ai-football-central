import { expect, test } from "playwright/test";
import { as, DESK, kept, PHONE } from "./people";

const staffPages = ["/dashboard", "/players", "/calendar", "/calendar?eventId={match}", "/training", "/analytics", "/teams", "/team-settings/{team}", "/staff", "/trips", "/trips/{trip}", "/trips/{trip}/pack", "/clubs", "/clubs/{club}", "/players/{player1}", "/profile", "/my-team", "/individual-training", "/fitness-testing", "/game-day/{match}", "/subscriptions"];
const familyPages = ["/dashboard", "/players", "/calendar", "/training", "/my-team", "/family-teams", "/child-progress", "/trips", "/trips/{trip}", "/profile", "/account-linking", "/players/{player1}", "/passport/{player1}", "/privacy"];
const areas = ["", "/players", "/players/{player1}", "/playing", "/growth", "/injuries", "/late", "/meeting", "/mind", "/recruitment", "/school", "/season", "/settings", "/standards", "/steps", "/tests", "/video", "/wellbeing", "/food", "/coaches"];
const people: [string, string[]][] = [["manager", staffPages], ["coach", staffPages], ["parent", familyPages], ["head", ["/dashboard", ...areas.map((a) => `/academy/{academy}${a}`)]]];
const fill = (path: string) => path.replace(/\{(\w+)\}/g, (_, key) => kept.get(key));

for (const [who, paths] of people) for (const [size, view] of [["computer", DESK], ["phone", PHONE]] as const) {
  test(`${who}'s pages open without a fault on a ${size}`, async ({ browser }) => {
    test.setTimeout(400_000);
    const { page, problems } = await as(browser, who, view); const faults: string[] = [];
    for (const path of paths) {
      problems.length = 0;
      await page.goto(fill(path)); await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {}); await page.waitForTimeout(700);
      const words = await page.locator("body").innerText();
      const said = /Something went wrong|Page not found|Failed to|Couldn't|couldn't be|fetch failed|Error loading|undefined|NaN|\[object/.exec(words)?.[0];
      const wide = view === PHONE ? await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) : 0;
      if (said) faults.push(`${path}: says "${words.slice(Math.max(0, words.indexOf(said) - 60), words.indexOf(said) + 90).replace(/\s+/g, " ")}"`);
      if (wide > 2) faults.push(`${path}: ${wide}px wider than the screen`);
      for (const p of new Set(problems)) faults.push(`${path}: ${p}`);
      await page.screenshot({ path: `/tmp/e2e-shots/${who}-${size}-${path.replace(/[^a-z]+/gi, "_")}.png` });
    }
    expect(faults.join("\n")).toBe("");
  });
}

test("someone who runs a club finds it in the menu", async ({ browser }) => {
  const { page } = await as(browser, "manager");
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /club/i }).first()).toBeVisible();
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
