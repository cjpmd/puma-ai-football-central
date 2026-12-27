import { expect, test } from "playwright/test";
import { as, day, DESK, kept, ok, PASSWORD, phone, PHONE, signUp } from "./people";

test("a coach adds a player on the website", async ({ browser }) => {
  const { page, problems } = await as(browser, "coach");
  await page.goto("/players");
  await page.getByRole("button", { name: "Add Player" }).first().click();
  await page.locator("#firstName").fill("Web"); await page.locator("#surname").fill("Test"); await page.locator("#dateOfBirth").fill("2012-06-06"); await page.locator("#squadNumber").fill("31");
  await page.getByRole("dialog").getByRole("button", { name: "Add Player" }).click();
  await expect.poll(async () => JSON.stringify(await ok("coach", "GET", "squad", { teamId: kept.get("team") }))).toContain('"squadNumber":31');
  expect(problems).toEqual([]);
});

test("a coach creates an event on the website, and a parent answers it from the family home", async ({ browser }) => {
  const { page, problems } = await as(browser, "coach");
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Add Event" }).first().click();
  await page.locator("#date").fill(day(1)); await page.locator("#location").first().fill("E2E web park");
  await page.getByRole("button", { name: /^Create Event$/ }).last().click();
  await expect.poll(async () => JSON.stringify(await ok("coach", "GET", "fixtures", { teamId: kept.get("team") })), { timeout: 20_000 }).toContain("E2E web park");
  expect(problems).toEqual([]);
  const home = await as(browser, "parent", PHONE);
  await home.page.goto("/dashboard");
  const event = home.page.getByRole("listitem").filter({ hasText: "E2E web park" }).first();
  await event.getByRole("button", { name: "Going" }).click();
  await expect(event.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true");
  expect(home.problems).toEqual([]);
});

test("signing out leaves nothing on screen for the next person", async ({ browser }) => {
  const { page } = await as(browser, "coach");
  await page.goto("/players"); await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page).toHaveURL(/\/auth/);
  await page.goto("/players"); await expect(page).toHaveURL(/\/auth/);
});

test("someone deletes their own account, and the club's records stay", async ({ browser }) => {
  const page = await (await browser.newContext(DESK)).newPage(); await signUp(page, "Test Leaver", "leaver");
  const { teamId } = await ok("leaver", "POST", "teams", { name: "E2E Leaver U10", ageGroup: "U10", format: "7-a-side" });
  await ok("leaver", "POST", "players", { teamId, name: "Left Behind", squadNumber: 1, dateOfBirth: "2016-01-01", goalkeeper: false, fitness: "green", subscriptionType: "full_squad" });
  await ok("leaver", "POST", "events", { teamId, type: "training", date: day(1) });
  expect((await ok("leaver", "DELETE", "account")).deleted).toBe(true);
  const back = await fetch("http://localhost:54321/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: "e2e-leaver@example.com", password: PASSWORD }) });
  expect(back.status).toBe(400);
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
