import { expect, test } from "playwright/test";
import { as, day, email, kept, ok, phone, PASSWORD } from "./people";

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
  await page.getByText("E2E U14").locator("xpath=ancestor::label").getByRole("switch").click();
  await expect(page.getByText("E2E U14 added").first()).toBeVisible();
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

/** An answer that fits a form's field. */
function answer(f: any): string {
  if (f.value) return f.value;
  const label = f.label.toLowerCase();
  switch (f.kind) {
    case "text": return f.key === "start" ? "1:05" : `${f.label} test`.slice(0, f.max ?? 40);
    case "long": return `Words typed for ${label}`;
    case "number": return ({ predicted: "178", height: "151", weight: "41", hours: "2" } as Record<string, string>)[f.key] ?? "4";
    case "email": return email("scout");
    case "phone": return "01382 000000";
    case "link": return "https://example.com/clip";
    case "date": return day(/due|until|next|review|tell/.test(f.key) ? 20 : -1);
    case "time": return "18:30";
    case "choice": return f.options.find((o: any) => o.value)?.value ?? "";
    case "tick": return "yes";
    case "people": return f.options.slice(0, 2).map((o: any) => o.value).join(",");
    default: return "";
  }
}
const buttons = (s: any) => [...s.buttons, ...s.sections.flatMap((x: any) => [...x.buttons, ...x.rows.flatMap((r: any) => r.buttons)])];

test("every academy screen opens and every form saves, for each member of staff", async () => {
  test.setTimeout(600_000);
  const A = kept.get("academy"), today = day(0), failures: string[] = [], done = new Set<string>(); let screens = 0;
  const get = (who: string, screen?: string, id: string | null = null) => phone(who, "GET", "academy-app", { academyId: A, today, ...(screen ? { screen, id } : {}) });
  const last = /^(remove|end|cancel|review_sign)/;
  for (let round = 0; round < 3; round++) for (const who of Object.keys(STAFF)) {
    const home = await get(who); if (home.status !== 200) { failures.push(`${who}: home ${home.status} ${JSON.stringify(home.body)}`); continue; }
    const queue: [string, string | null][] = home.body.menu.flatMap((m: any) => m.areas.map((a: any) => [a.area, null])); const seen = new Set<string>(); const later: any[] = [];
    for (const b of buttons(home.body.screen)) if (b.go && b.go.screen !== "concern") queue.push([b.go.screen, b.go.id || null]);
    while (queue.length) {
      const [screen, id] = queue.shift()!; if (seen.has(screen + id)) continue; seen.add(screen + id); screens++;
      const r = await get(who, screen, id); if (r.status !== 200) { failures.push(`${who} can't open ${screen}: ${r.status} ${JSON.stringify(r.body)}`); continue; }
      for (const b of buttons(r.body.screen)) { if (b.go && b.go.screen !== "concern") queue.push([b.go.screen, b.go.id || null]); if (b.form || b.act) later.push([screen, b]); }
    }
    later.sort((a, b) => +last.test((a[1].form ?? a[1].act).action) - +last.test((b[1].form ?? b[1].act).action));
    for (const [screen, b] of later) {
      const act = b.form ?? b.act; if (["remove_person", "set_squad", "switch_feature"].includes(act.action)) continue;
      const key = who + act.action + JSON.stringify(Object.keys(act.fixed)) + (act.fixed.on ?? act.fixed.status ?? ""); if (done.has(key)) continue; done.add(key);
      const answers: Record<string, string> = Object.fromEntries((b.form?.fields ?? []).map((f: any) => [f.key, answer(f)]));
      for (const f of b.form?.fields ?? []) if (f.when && !f.when.is.includes(answers[f.when.key])) answers[f.key] = "";
      const r = await phone(who, "POST", "academy-app", { academyId: A, today, action: act.action, answers: { ...answers, ...act.fixed } });
      // The button is there for whoever may have set the change; someone else is told who can end it.
      if (act.action === "end_change" && JSON.stringify(r.body).includes("Only the person who set this")) continue;
      if (r.status !== 200) failures.push(`${who} on ${screen}, "${b.label}" [${act.action}]: ${r.status} ${JSON.stringify(r.body)}`);
    }
  }
  console.log(`${screens} screens opened, ${done.size} forms and buttons used`);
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
