import { readFileSync, writeFileSync } from "node:fs";
import { expect, type Browser, type BrowserContext, type Page } from "playwright/test";

/** Made-up people. Their password exists only in the throwaway copy. */
export const PASSWORD = "Only-for-the-copy-1";
export const email = (who: string) => `e2e-${who}@example.com`;

const file = "/tmp/e2e-state.json";
/** What one journey made and a later one needs: ids and codes. */
export const kept = {
  all: (): Record<string, string> => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return {}; } },
  get: (key: string) => { const found = kept.all()[key]; if (!found) throw new Error(`Nothing kept as ${key}: did an earlier journey fail?`); return found; },
  set: (values: Record<string, string>) => writeFileSync(file, JSON.stringify({ ...kept.all(), ...values }, null, 1)),
  clear: () => writeFileSync(file, "{}"),
};

/** Problems the browser met on a page: script errors and failed requests. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`script: ${String(e).slice(0, 200)}`));
  page.on("response", (r) => { if (r.status() >= 400 && !/favicon|\.map$/.test(r.url())) problems.push(`${r.status()} ${r.request().method()} ${decodeURIComponent(r.url()).replace(/^https?:\/\/[^/]+/, "").slice(0, 160)}`); });
  return problems;
}

export const PHONE = { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true };
export const DESK = { viewport: { width: 1366, height: 900 } };

export async function signUp(page: Page, name: string, who: string) {
  await page.goto("/auth");
  await page.getByRole("button", { name: /create (an )?account|sign up/i }).first().click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email(who));
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).not.toHaveURL(/\/auth/, { timeout: 30_000 });
}

export async function signIn(page: Page, who: string) {
  await page.goto("/auth");
  await page.getByLabel("Email", { exact: true }).fill(email(who));
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await expect(page).not.toHaveURL(/\/auth/, { timeout: 30_000 });
}

export async function as(browser: Browser, who: string, size: object = DESK): Promise<{ page: Page; problems: string[]; context: BrowserContext }> {
  const context = await browser.newContext(size);
  const page = await context.newPage();
  const problems = watch(page);
  await signIn(page, who);
  return { page, problems, context };
}

const tokens = new Map<string, string>();
async function tokenFor(who: string) {
  if (!tokens.has(who)) {
    const r = await fetch("http://localhost:54321/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD }) });
    if (!r.ok) throw new Error(`${who} can't sign in`);
    tokens.set(who, (await r.json()).access_token);
  }
  return tokens.get(who)!;
}
/** The database, or a server function, asked straight: what someone could do without the app. */
export async function direct(who: string, path: string, init: { method?: string; body?: unknown; accept?: string; prefer?: string; base?: string } = {}) {
  const r = await fetch((init.base ?? "http://localhost:54321/rest/v1/") + path, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", prefer: `return=representation${init.prefer ? `,${init.prefer}` : ""}`, authorization: `Bearer ${await tokenFor(who)}`, ...(init.accept ? { accept: init.accept } : {}) },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const text = await r.text();
  let body: any = text; try { body = JSON.parse(text); } catch { /* shown as it came */ }
  return { status: r.status, body, text };
}
/** The phone app's own requests, as one of the people. */
export async function phone(who: string | null, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, input?: unknown) {
  const token = who ? await tokenFor(who) : null;
  const query = input !== undefined && (method === "GET" || method === "DELETE") ? `?input=${encodeURIComponent(JSON.stringify(input))}` : "";
  const r = await fetch(`${process.env.E2E_SITE ?? "http://127.0.0.1:8090"}/api/public/${path}${query}`, {
    method, headers: { "content-type": "application/json", "api-version": "999", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(query || input === undefined ? {} : { body: JSON.stringify(input) }),
  });
  const text = await r.text();
  let body: any = text; try { body = JSON.parse(text); } catch { /* shown as it came */ }
  return { status: r.status, body };
}
/** The same, where only a success will do. */
export async function ok(who: string | null, method: Parameters<typeof phone>[1], path: string, input?: unknown) {
  const r = await phone(who, method, path, input);
  if (r.status >= 300) throw new Error(`${method} ${path} as ${who}: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
}
export const day = (from: number) => new Date(Date.now() + from * 86400_000).toISOString().slice(0, 10);
