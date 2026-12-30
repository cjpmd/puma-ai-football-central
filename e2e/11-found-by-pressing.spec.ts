import { expect, test } from "playwright/test";
import { as, day, DESK, direct, kept, ok, PASSWORD, PHONE, signUp } from "./people";

// A player with an account of their own, joined with their own code.
test.beforeAll(async ({ browser }) => {
  const known = await fetch("http://localhost:54321/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: "e2e-player@example.com", password: PASSWORD }) });
  if (known.ok) return;
  const context = await browser.newContext(PHONE);
  await signUp(await context.newPage(), "Test Player", "player");
  const playerCode = /"playerCode":"([^"]+)"/.exec(JSON.stringify(await ok("coach", "GET", `players/${kept.get("player3")}`)))?.[1];
  await ok("player", "POST", "join", { as: "player", playerCode });
  await context.close();
});

// Faults found by pressing every button as every kind of person, kept from coming back.

test("staff notes reach the staff and nobody else", async () => {
  const eventId = kept.get("match"), words = "Tired legs, keep this between us";
  await ok("coach", "POST", "match-report", { eventId, teams: [{ number: 1, scored: 2, conceded: 1, playerOfMatchId: null }], coachNotes: "A good win", staffNotes: words });
  expect((await ok("coach", "GET", "match", { eventId })).staffNotes).toBe(words);
  for (const who of ["parent", "player", "stranger"]) {
    expect((await direct(who, `event_staff_notes?select=*`)).body, who).toEqual([]);
    expect((await direct(who, `events?id=eq.${eventId}&select=*`)).text, who).not.toContain(words);
    expect((await direct(who, "event_staff_notes", { method: "POST", body: { event_id: eventId, notes: "mine" } })).status, who).toBeGreaterThanOrEqual(400);
  }
});

test("only whoever runs the team is offered its Edit, Delete and Add", async ({ browser }) => {
  for (const size of [DESK, PHONE]) for (const [who, runs] of [["parent", false], ["player", false], ["coach", true]] as const) {
    const { page, context, problems } = await as(browser, who, size);
    await page.goto(size === DESK ? "/calendar" : `/calendar?eventId=${kept.get("match")}`);
    await expect(page.getByText(/E2E Rovers|Rovers/i).first()).toBeVisible({ timeout: 20_000 });
    if (size === DESK) {
      await expect(page.getByRole("button", { name: "Add Event" })).toHaveCount(runs ? 1 : 0);
const more = page.getByRole("button", { name: /^More for / });
      if (runs) { await more.first().click(); await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible(); await page.keyboard.press("Escape"); }
      else { await page.waitForTimeout(1500); for (const button of await more.all()) { await button.click(); await expect(page.getByRole("menuitem", { name: /^(Edit|Delete|Match report)$/ })).toHaveCount(0); await page.keyboard.press("Escape"); } }
    } else await expect(page.getByRole("button", { name: "SETUP" })).toHaveCount(runs ? 1 : 0);
    expect(problems).toEqual([]);
    await context.close();
  }
});

test("a new player's shirt name and sizes are saved with them", async ({ browser }) => {
  const team_id = kept.get("team"), number = String(40 + (Date.now() % 59));
  const items = await direct("manager", `team_kit_items?team_id=eq.${team_id}&select=name`);
  if (!items.body.length) await direct("manager", "team_kit_items", { method: "POST", body: { team_id, name: "Home shirt", category: "shirt", kit_type: "playing", available_sizes: ["YM", "YL"] } });
  const { page, context, problems } = await as(browser, "manager");
  await page.goto("/players");
  await page.getByRole("button", { name: "Add Player" }).first().click();
  const window = page.getByRole("dialog");
  await window.getByLabel("First Name").fill("Kit"); await window.getByLabel("Surname").fill("Tester");
  await window.getByLabel(/Date of Birth/i).fill("2012-03-04"); await window.getByLabel(/Squad Number/i).fill(number);
  await expect(window.getByLabel("Name on Shirt")).toHaveValue("Tester");
  await window.getByLabel("Name on Shirt").fill("KT");
  await window.getByRole("combobox").last().click(); await page.getByRole("option").last().click();
  await window.getByRole("button", { name: "Add Player" }).click();
  await expect.poll(async () => (await direct("manager", `players?squad_number=eq.${number}&team_id=eq.${team_id}&select=kit_sizes`)).body[0]?.kit_sizes?.nameOnShirt).toBe("KT");
  const saved = (await direct("manager", `players?squad_number=eq.${number}&team_id=eq.${team_id}&select=id,kit_sizes`)).body[0];
  expect(Object.keys(saved.kit_sizes).length).toBeGreaterThan(1);
  expect(problems).toEqual([]);
  await context.close();
});

test("own training opens at once, for the family and the coach", async () => {
  const mine = kept.get("player1"), notMine = kept.get("player5");
  const plan = (who: string, player_id: string, visibility = "coach") => direct(who, "individual_training_plans", { method: "POST", body: { player_id, title: "Rules check", start_date: day(0), end_date: day(7), visibility, plan_type: "self" } });
  const whole = "id,individual_training_sessions(id,individual_session_drills(id),individual_session_completions(id))";
  const own = await plan("parent", mine); expect(own.status).toBe(201);
  const hidden = await plan("parent", mine, "private"); expect(hidden.status).toBe(201);
  expect((await plan("parent", notMine)).status).toBe(403);
  const id = own.body[0].id;
  expect((await direct("parent", "individual_training_sessions", { method: "POST", body: { plan_id: id, title: "Wall" } })).status).toBe(201);
  const began = Date.now();
  expect((await direct("parent", `individual_training_plans?id=eq.${id}&select=${whole}`)).body[0].individual_training_sessions).toHaveLength(1);
  expect(Date.now() - began, "the rules are nested again").toBeLessThan(1500);
  expect((await direct("coach", `individual_training_plans?id=eq.${id}&select=${whole}`)).body[0].individual_training_sessions).toHaveLength(1);
  expect((await direct("coach", `individual_training_plans?id=eq.${hidden.body[0].id}`)).body).toEqual([]);
  for (const who of ["stranger", "player"]) {
    expect((await direct(who, `individual_training_plans?id=eq.${id}`)).body, who).toEqual([]);
    expect((await direct(who, `individual_training_sessions?plan_id=eq.${id}`)).body, who).toEqual([]);
    expect((await direct(who, "individual_plan_assignments", { method: "POST", body: { plan_id: id, assigned_by: kept.get("coachId") } })).status, who).toBe(403);
  }
  for (const one of [id, hidden.body[0].id]) await direct("parent", `individual_training_plans?id=eq.${one}`, { method: "DELETE" });
});

test("a parent or a player changes nothing that belongs to the team, however they ask", async () => {
  const tables = ["events", "event_teams", "event_selections", "event_player_stats", "match_events", "training_sessions", "training_session_drills", "training_groups", "team_equipment", "team_kit_items", "team_kit_issues", "performance_categories", "facility_availability", "team_staff", "team_privacy_settings", "teams", "clubs"];
  const all = async () => Object.fromEntries(await Promise.all(tables.map(async (table) => [table, (await direct("coach", `${table}?select=*`)).body])));
  // The stranger runs a team of their own, and may do as they like there.
  const ours = (row: any) => !row.team_id || row.team_id === kept.get("team");
  const before = await all(), taken: string[] = [];
  for (const who of ["parent", "player", "stranger"]) for (const table of tables) {
    const gone = await direct(who, `${table}?created_at=not.is.null`, { method: "DELETE" });
    if (Array.isArray(gone.body) && gone.body.some(ours)) taken.push(`${who} removed ${table}`);
  }
  expect(taken).toEqual([]);
  const team_id = kept.get("team");
  for (const who of ["parent", "player", "stranger"]) for (const [table, row] of [["team_staff", { team_id, name: "Me", email: "me@example.com", role: "team_coach" }], ["training_sessions", { team_id, event_id: kept.get("training") }], ["team_equipment", { team_id, name: "Ball", quantity: 1 }], ["performance_categories", { team_id, name: "Mine" }]] as const)
    expect((await direct(who, table, { method: "POST", body: row })).status, `${who} added to ${table}`).toBe(403);
  expect(await all()).toEqual(before);
});
