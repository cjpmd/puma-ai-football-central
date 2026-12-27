import { chromium } from "playwright/test";
/** The first visit to a development copy compiles its pages; a button pressed before that does nothing. */
export default async function warm() {
  const browser = await chromium.launch(); const page = await browser.newPage();
  const site = process.env.E2E_SITE ?? "http://127.0.0.1:8090";
  for (const path of ["/auth", "/welcome", "/dashboard", "/clubs", "/teams", "/auth"]) { await page.goto(site + path); await page.waitForLoadState("networkidle").catch(() => {}); await page.waitForTimeout(1500); }
  await browser.close();
}
