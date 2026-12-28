import { existsSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "playwright/test";
import { as, DESK, direct, email, kept, PASSWORD, PHONE } from "./people";

// axe-core is not one of the app's packages: AXE says where a copy is (npm i axe-core, then node_modules/axe-core/axe.min.js).
const axe = process.env.AXE ?? "/home/claude/rig/axe/node_modules/axe-core/axe.min.js";

const pages: [string, object, string[]][] = [
  ["coach", DESK, ["/dashboard", "/players", "/calendar", "/training", "/drill-builder", "/trips", "/staff", "/profile", "game-day"]],
  ["parent", PHONE, ["/dashboard", "/family-teams", "/child-progress", "/players", "/calendar", "/training", "/my-team", "/account-linking", "/profile"]],
  ["head", DESK, ["academy", "academy/players", "academy/playing", "academy/injuries", "academy/meeting", "academy/recruitment", "academy/season", "academy/settings"]],
];
for (const [who, size, list] of pages) test(`${who}: every control has a name and every word can be read`, async ({ browser }) => {
  test.skip(!existsSync(axe), "axe-core is not here");
  test.setTimeout(180_000);
  const { page, context } = await as(browser, who, size);
  const wrong: string[] = [];
  for (const path of list) {
    await page.goto(path === "game-day" ? `/game-day/${kept.get("match")}` : path.replace(/^academy/, `/academy/${kept.get("academy")}`));
    await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(600);
    await page.evaluate(readFileSync(axe, "utf8"));
    const found = await page.evaluate(async () => (await (window as any).axe.run(document, { runOnly: ["wcag2a", "wcag2aa"], rules: { "scrollable-region-focusable": { enabled: false } } })).violations.map((v: any) => `${v.id}: ${v.nodes.map((n: any) => n.html.slice(0, 140)).join(" ; ")}`));
    wrong.push(...found.map((line: string) => `${path} ${line}`));
  }
  expect(wrong).toEqual([]);
  await context.close();
});

const focused = (page: Page) => page.evaluate(() => { const e = document.activeElement as HTMLElement; const s = getComputedStyle(e); return { name: (e.getAttribute("aria-label") ?? e.innerText ?? "").trim(), shown: s.outlineStyle !== "none" || s.boxShadow !== "none" }; });
/** Tab until something with this name has the focus. */
async function tabTo(page: Page, name: RegExp, most = 120) {
  for (let i = 0; i < most; i++) { await page.keyboard.press("Tab"); const at = await focused(page); if (name.test(at.name)) { expect(at.shown, `where you are is not shown on ${at.name}`).toBe(true); return; } }
  throw new Error(`Tab never reached ${name}`);
}

test("signing in, replying for a child and recording a goal need no mouse", async ({ browser }) => {
  test.setTimeout(120_000);
  let context = await browser.newContext(DESK), page = await context.newPage();
  await page.goto("/auth"); await page.getByLabel("Email", { exact: true }).focus();
  await page.keyboard.type(email("parent")); await page.keyboard.press("Tab"); await page.keyboard.type(PASSWORD); await page.keyboard.press("Enter");
  await expect(page).not.toHaveURL(/\/auth/, { timeout: 30_000 });
  await page.goto("/calendar"); await expect(page.getByRole("button", { name: /^(Going|Not going): / }).first()).toBeVisible({ timeout: 20_000 });
  await tabTo(page, /^Going: /);
  await page.keyboard.press("Enter");
  await expect(page.locator(":focus")).toHaveAttribute("aria-pressed", "true");
  await context.close();

  ({ page, context } = await as(browser, "coach"));
  const event_id = kept.get("match"), goals = async () => (await direct("coach", `match_events?event_id=eq.${event_id}&event_type=eq.goal`)).body.length;
  const before = await goals();
  await page.goto(`/game-day/${event_id}`); await expect(page.getByRole("button", { name: /record a match event/ }).first()).toBeVisible({ timeout: 20_000 });
  await tabTo(page, /record a match event/); await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await tabTo(page, /goal/i, 12); await page.keyboard.press("Enter");
  await expect.poll(goals).toBe(before + 1);
  await context.close();
});
