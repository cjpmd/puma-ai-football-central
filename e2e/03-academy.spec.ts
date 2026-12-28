import { expect, test } from "playwright/test";
import { as, day, email, kept, ok, phone, PASSWORD } from "./people";
import { walkAcademy } from "./walk";

const STAFF = { head: "head_of_academy", acoach: "academy_coach", physio: "physio", officer: "academy_welfare_officer", scout: "scout", education: "education_officer", psych: "psychologist" } as const;

test("the club's admin sets up the academy on the website", async ({ browser }) => {
  for (const who of Object.keys(STAFF)) {
    const r = await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD, data: { name: `Test ${who}` } }) });
    expect(r.ok).toBe(true);
  }
  const { page, problems } = await as(browser, "manager");
  await page.goto(`/clubs/${kept.get("club")}`);
  await page.getByRole("tab", { name: "Academy" }).click();
  await page.getByRole("button", { name: "Create an academy" }).click();
  await page.locator("#ac-name").fill("E2E Academy");
  await page.locator("#ac-framework").selectOption("cas");
  await page.locator("#ac-level").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Create academy" }).click();
  await expect(page).toHaveURL(/\/academy\/.*settings/);
  await expect.poll(async () => (await ok("manager", "GET", "academies")).academies.length).toBe(1);
  const academy = (await ok("manager", "GET", "academies")).academies[0].id;
  kept.set({ academy });
  await page.goto(`/academy/${academy}/settings`);
  await page.locator("#s-by").fill("Test Officer"); await page.locator("#s-on").fill(day(-1));
  await page.getByRole("button", { name: "Record assessment" }).click();
  await expect(page.getByText("Assessment recorded").first()).toBeVisible();
  await page.goto(`/academy/${academy}/teams`);
  await page.getByRole("button", { name: "Add a team", exact: true }).click(); await page.getByRole("button", { name: "One the club has" }).click();
  await page.locator("#t-existing").selectOption({ label: "E2E U14, U14" }); await page.getByRole("button", { name: "Add to the academy" }).click();
  await expect(page.getByRole("heading", { name: "E2E U14", level: 2 })).toBeVisible();
  expect(problems).toEqual([]);
});

test("academy staff are given their roles", async () => {
  const A = kept.get("academy");
  for (const [who, role] of Object.entries(STAFF)) {
    await ok("manager", "POST", "academy-app", { academyId: A, today: day(0), action: "add_person", answers: { email: email(who), role } });
    expect((await ok(who, "GET", "academies")).academies).toHaveLength(1);
  }
  const settings = JSON.stringify(await ok("manager", "GET", "academy-app", { academyId: A, today: day(0), screen: "settings" }));
  const keys = [...settings.matchAll(/"key":"(\w+_enabled)","on":"yes"/g)].map((m) => m[1]);
  expect(keys.length).toBeGreaterThan(3);
  for (const key of keys) await ok("manager", "POST", "academy-app", { academyId: A, today: day(0), action: "switch_feature", answers: { key, on: "yes" } });
});

test("every academy screen opens and every form saves, for each member of staff", async () => {
  test.setTimeout(600_000);
  const { failures, screens, used } = await walkAcademy(kept.get("academy"), Object.keys(STAFF));
  console.log(`${screens} screens opened, ${used} forms and buttons used`);
  expect(failures.join("\n")).toBe("");
});

test("a family sees its own child's academy pages and can report a concern", async () => {
  const p = kept.get("player1");
  for (const path of ["academy-plan", "academy-care", "academy-growing"]) await ok("parent", "GET", path, { playerId: p });
  await ok("parent", "POST", "academy-care", { playerId: p, change: { kind: "agree", agree: true } });
  await ok("parent", "POST", "academy-growing", { playerId: p, change: { kind: "practice", day: day(0), where: "home", minutes: 30, what: "Wall passes" } });
  await ok("parent", "POST", "academy-growing", { playerId: p, change: { kind: "exam", what: "Maths", from: day(30), to: day(31) } });
  await ok("parent", "POST", "academy-concern", { academyId: kept.get("academy"), playerId: p, about: "", body: "A made-up worry" });
  const officer = JSON.stringify(await ok("officer", "GET", "academy-app", { academyId: kept.get("academy"), today: day(0), screen: "wellbeing" }));
  expect(officer).toContain("Concern 1");
  expect(officer, "the words stay closed until the officer opens them").not.toContain("made-up worry");
  for (const who of ["acoach", "physio", "scout"]) expect(JSON.stringify((await phone(who, "GET", "academy-app", { academyId: kept.get("academy"), today: day(0), screen: "wellbeing" })).body), `${who} must not see that there is a concern`).not.toMatch(/Concern 1|made-up worry/);
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
