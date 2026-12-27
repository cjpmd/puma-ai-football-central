import { defineConfig } from "playwright/test";

// Runs against a local copy of the site and database (see README.md). Never point this at the live site.
const site = process.env.E2E_SITE ?? "http://127.0.0.1:8090";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(site)) throw new Error("These tests make and change data: run them on a local copy only.");

export default defineConfig({
  testDir: ".",
  globalSetup: "./warm.ts",
  outputDir: process.env.E2E_OUT ?? "/tmp/e2e-results",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    launchOptions: { args: ["--disable-dev-shm-usage"] }, baseURL: site, screenshot: "only-on-failure", actionTimeout: 15_000, navigationTimeout: 45_000, locale: "en-GB", timezoneId: "Europe/London" },
});
