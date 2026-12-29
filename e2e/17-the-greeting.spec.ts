import { expect, test, type Page } from "playwright/test";
import { email, PASSWORD, watch } from "./people";

const cover = (page: Page) => page.locator("[data-greeting]");

test("the greeting is for someone signing in or long away, and can be skipped", async ({ page }) => {
  const problems = watch(page);
  // A visitor goes straight to the form.
  await page.goto("/auth");
  await page.getByLabel("Email", { exact: true }).fill(email("manager"));
  await expect(cover(page)).toHaveCount(0);
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await expect(cover(page)).toBeVisible();
  await expect(cover(page)).toHaveCount(0, { timeout: 5000 });
  await expect(page).toHaveURL(/\/dashboard/);

  // Said again as each page opens, because the one before it writes the time as it closes.
  await page.addInitScript(() => localStorage.setItem("origin.opening.usedAt", String(Date.now() - 9 * 3_600_000)));
  await page.goto("/dashboard");
  await expect(cover(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(cover(page)).toHaveCount(0, { timeout: 1000 });
  // Never over a link to something.
  await page.goto("/calendar");
  await page.waitForLoadState("networkidle");
  await expect(cover(page)).toHaveCount(0);
  expect(problems).toEqual([]);
});
