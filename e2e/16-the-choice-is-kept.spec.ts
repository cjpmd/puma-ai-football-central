import { expect, test, type Browser, type Page } from "playwright/test";
import { DESK, email, PASSWORD, PHONE, signIn, watch } from "./people";

test.describe.configure({ mode: "serial" });
const fresh = async (browser: Browser, size: object = DESK) => { const page = await (await browser.newContext(size)).newPage(); return { page, problems: watch(page) }; };
const fill = async (page: Page, name: string, who: string) => {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email(who));
  await page.locator("input[type=password]").fill(PASSWORD);
};

for (const [button, words, way, heading] of [
  [/^Join a team/, "Then join your team with a code.", "join", "Join a team"],
  [/^Start a team/, "Then start your team.", "team", /start a (new )?team/i],
  [/^Start a club/, "Then start your club.", "club", "Start a club"],
] as const) test(`the front page's "${way}" button leads straight there`, async ({ browser }) => {
  const { page, problems } = await fresh(browser, way === "join" ? PHONE : DESK);
  await page.goto("/");
  await page.getByRole("link", { name: button }).click();
  await expect(page.getByText(words)).toBeVisible();
  await fill(page, "Test Chooser", `chooser-${way}`);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(new RegExp(`/welcome\\?start=${way}`), { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  // Back still leads to all three.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByText("What would you like to do?")).toBeVisible();
  await expect(page.getByText("Ask its admin to invite you")).toBeVisible();
  expect(problems).toEqual([]);
});

test("the choice is remembered on another device, once", async ({ browser }) => {
  // What the website sends when the account is made; the confirmation email is then opened somewhere else.
  const made = await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", headers: { "Content-Type": "application/json", apikey: "x" }, body: JSON.stringify({ email: email("chooser-away"), password: PASSWORD, data: { name: "Test Away", full_name: "Test Away", start: "club" } }) });
  expect(made.ok).toBe(true);
  const first = await fresh(browser, PHONE);
  const cleared = first.page.waitForResponse((r) => r.url().endsWith("/auth/v1/user") && r.request().method() === "PUT");
  await signIn(first.page, "chooser-away");
  await expect(first.page).toHaveURL(/\/welcome\?start=club/, { timeout: 30_000 });
  await first.page.getByLabel("Club name").fill("Half typed");
  expect((await cleared).ok()).toBe(true);
  // Forgetting it doesn't disturb the form.
  await first.page.waitForTimeout(1000);
  await expect(first.page.getByLabel("Club name")).toHaveValue("Half typed");
  const next = await fresh(browser);
  await signIn(next.page, "chooser-away");
  await expect(next.page.getByText("What would you like to do?")).toBeVisible({ timeout: 30_000 });
  await expect(next.page).toHaveURL(/\/welcome$/);
  expect([...first.problems, ...next.problems]).toEqual([]);
});

test("an odd choice in the address is ignored", async ({ browser }) => {
  const { page } = await fresh(browser);
  await page.goto("/auth?view=sign-up&start=//evil.example");
  await expect(page.getByText("Then join your team, or start a new one.")).toBeVisible();
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
