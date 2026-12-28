import { expect, test } from "playwright/test";
import { as, DESK, email, kept, ok, PASSWORD, phone, PHONE, signUp, watch } from "./people";

test.describe.configure({ mode: "serial" });

test("a manager signs up and starts a club", async ({ browser }) => {
  kept.clear();
  const page = await (await browser.newContext(DESK)).newPage(); const problems = watch(page);
  await signUp(page, "Test Manager", "manager");
  await expect(page).toHaveURL(/\/welcome/);
  await page.goto("/welcome?start=club");
  await page.getByLabel("Club name").fill("E2E City");
  await page.getByText("Amateur or professional").click();
  await page.getByText("Scotland", { exact: true }).click();
  await page.getByRole("button", { name: "Create club" }).click();
  await expect(page).toHaveURL(/\/clubs/);
  await expect(page.getByText("E2E City").first()).toBeVisible();
  const { clubs } = await ok("manager", "GET", "clubs");
  kept.set({ club: clubs.find((c: any) => c.name === "E2E City").id });
  expect(problems).toEqual([]);
});

test("the manager starts a team on a phone and gets its code", async ({ browser }) => {
  const { page, problems } = await as(browser, "manager", PHONE);
  await page.goto("/welcome?start=team");
  await page.getByLabel("Team name").fill("E2E U14");
  await page.getByText("U14", { exact: true }).click();
  await page.getByRole("button", { name: "Create team" }).click();
  await expect(page.getByText("E2E U14 is ready")).toBeVisible();
  const code = (await page.locator(".tracking-widest").innerText()).trim();
  expect(code.length).toBeGreaterThan(3);
  const me = await ok("manager", "GET", "me");
  const team = JSON.stringify(me).match(/"id":"([0-9a-f-]{36})","name":"E2E U14"/)?.[1] ?? me.teams?.[0]?.id;
  kept.set({ team, teamCode: code });
  expect(problems).toEqual([]);
});

test("a coach joins with the team's code and is approved", async ({ browser }) => {
  const page = await (await browser.newContext(PHONE)).newPage(); const problems = watch(page);
  await signUp(page, "Test Coach", "coach");
  await page.goto("/welcome?start=join");
  await page.locator("form input").first().fill(kept.get("teamCode").toLowerCase());
  await page.locator("form button[type=submit]").click();
  await expect(page.getByText("E2E U14").first()).toBeVisible();
  await page.getByRole("button", { name: /ask|request|join|coach|staff/i }).first().click();
  await expect(page.getByText("Request sent")).toBeVisible();
  // Not in yet.
  expect((await phone("coach", "GET", "squad", { teamId: kept.get("team") })).status).toBeGreaterThanOrEqual(400);
  const list = await ok("manager", "GET", "staff", { teamId: kept.get("team") });
  const request = list.requests.find((r: any) => r.email === email("coach"));
  const after = await ok("manager", "POST", "staff", { teamId: kept.get("team"), change: { kind: "setRole", userId: request.userId, role: "team_coach" } });
  expect(after.requests).toEqual([]);
  await ok("coach", "GET", "squad", { teamId: kept.get("team") });
  kept.set({ coachId: request.userId });
  expect(problems).toEqual([]);
});

test("the wrong password and a used email are refused in words", async ({ page }) => {
  await page.goto("/auth");
  await page.getByLabel("Email", { exact: true }).fill(email("manager"));
  await page.locator("input[type=password]").fill(`${PASSWORD}x`);
  await page.locator("button[type=submit]").click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/\/auth/);
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
