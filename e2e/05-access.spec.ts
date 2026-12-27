import { expect, test } from "playwright/test";
import { as, day, DESK, email, kept, ok, PASSWORD, phone, signUp } from "./people";

const REST = "http://localhost:54321/rest/v1/";
async function token(who: string) { return (await (await fetch("http://localhost:54321/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD }) })).json()).access_token; }
/** What someone gets by asking the database itself, going round the website. */
async function direct(who: string | null, path: string, init: { method?: string; body?: unknown } = {}) {
  const r = await fetch(REST + path, { method: init.method ?? "GET", headers: { "content-type": "application/json", prefer: "return=representation", ...(who ? { authorization: `Bearer ${await token(who)}` } : {}) }, ...(init.body ? { body: JSON.stringify(init.body) } : {}) });
  return { status: r.status, rows: await r.json().catch(() => null) };
}

test("a stranger with an account sees nothing of the club", async ({ browser }) => {
  const page = await (await browser.newContext(DESK)).newPage(); await signUp(page, "Test Stranger", "stranger");
  const p = kept.get("player1"), t = kept.get("team"), a = kept.get("academy");
  for (const [method, path, input] of [
    ["GET", "squad", { teamId: t }], ["GET", `players/${p}`], ["GET", "players", { teamId: t }], ["GET", `fixtures/${kept.get("match")}`], ["GET", "match", { eventId: kept.get("match") }], ["GET", "trip", { id: kept.get("trip") }],
    ["GET", "team-settings", { teamId: t }], ["GET", "staff", { teamId: t }], ["GET", `clubs/${kept.get("club")}`], ["GET", "club-report", { clubId: kept.get("club") }], ["GET", "academy-app", { academyId: a, today: day(0) }], ["GET", "academy-app", { academyId: a, today: day(0), screen: "wellbeing" }],
    ["GET", "academy-plan", { playerId: p }], ["GET", "academy-care", { playerId: p }], ["GET", "users"], ["POST", "players", { teamId: t, name: "X", squadNumber: 1, dateOfBirth: "2012-01-01", goalkeeper: false, fitness: "green", subscriptionType: "full_squad" }],
    ["POST", "player-development", { playerId: p, change: { kind: "comment", text: "x" } }], ["DELETE", "events", { id: kept.get("match") }], ["POST", "academy-app", { academyId: a, today: day(0), action: "add_person", answers: { email: email("stranger"), role: "head_of_academy" } }],
  ] as [any, string, unknown?][]) {
    const r = await phone("stranger", method, path, input);
    const empty = r.status < 300 && !JSON.stringify(r.body).includes("Test");
    expect(r.status >= 400 || (empty && method === "GET"), `${method} ${path}: ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`).toBe(true);
  }
});

test("asking the database itself gets a stranger, or nobody at all, no further", async () => {
  const tables = ["players?select=id,name", "player_medical?select=*", "player_codes?select=*", "events?select=id", "academy_concerns?select=*", "injury_record?select=*", "academy_growth?select=*", "academy_reviews?select=*", "team_trips?select=*", "team_trip_replies?select=*", "checkins?select=*", "academy_prospects?select=*", "academy_scout_visits?select=*", "academy_visit_players?select=*", "academy_open_sessions?select=*", "academy_needs?select=*", "user_players?select=*", "player_attribute_history?select=*"];
  for (const who of ["stranger", null]) for (const table of tables) {
    const r = await direct(who, table);
    expect(r.status >= 400 || r.rows?.length === 0, `${who ?? "nobody"} read ${table}: ${JSON.stringify(r.rows)?.slice(0, 160)}`).toBe(true);
  }
  const me = JSON.parse(Buffer.from((await token("stranger")).split(".")[1], "base64url").toString()).sub;
  for (const [table, body] of [["user_players", { user_id: me, player_id: kept.get("player1"), relationship: "parent" }], ["user_teams", { user_id: me, team_id: kept.get("team"), role: "team_manager" }], ["user_clubs", { user_id: me, club_id: kept.get("club"), role: "club_admin" }], ["user_academies", { user_id: me, academy_id: kept.get("academy"), role: "head_of_academy" }]] as const) {
    expect((await direct("stranger", table, { method: "POST", body })).status, `made themselves part of ${table}`).toBeGreaterThanOrEqual(400);
  }
  const up = await direct("stranger", `profiles?id=eq.${me}`, { method: "PATCH", body: { roles: ["global_admin"] } });
  expect(up.status >= 400 || !JSON.stringify(up.rows).includes("global_admin")).toBe(true);
});

test("a parent sees their own child's private details and nobody else's", async () => {
  expect((await direct("parent", "players?select=date_of_birth")).status).toBeGreaterThanOrEqual(400);
  const own = await direct("parent", "rpc/player_details", { method: "POST", body: { p_players: [1, 2, 3].map((n) => kept.get(`player${n}`)) } });
  expect(own.rows.map((r: any) => r.player_id)).toEqual([kept.get("player1")]);
  for (const table of ["player_medical", "player_codes"]) for (const row of (await direct("parent", `${table}?select=player_id`)).rows) expect(row.player_id).toBe(kept.get("player1"));
  const trip = JSON.stringify(await ok("parent", "GET", "trip", { id: kept.get("trip") }));
  expect(trip).not.toContain(kept.get("player2"));
  for (const [path, input] of [["academy-plan", { playerId: kept.get("player2") }], ["academy-care", { playerId: kept.get("player2") }]] as const) expect((await phone("parent", "GET", path, input)).status, path).toBeGreaterThanOrEqual(400);
  // A parent can't run the team.
  expect((await phone("parent", "POST", "player-development", { playerId: kept.get("player1"), change: { kind: "comment", text: "x" } })).status).toBeGreaterThanOrEqual(400);
  expect((await phone("parent", "POST", "events", { teamId: kept.get("team"), type: "training", date: day(1) })).status).toBeGreaterThanOrEqual(400);
});

test("nobody gets in without signing in", async ({ browser }) => {
  const page = await (await browser.newContext(DESK)).newPage();
  for (const path of ["/dashboard", "/players", `/academy/${kept.get("academy")}`, `/trips/${kept.get("trip")}`]) { await page.goto(path); await expect(page, path).toHaveURL(/\/auth/); }
  for (const path of ["me", "clubs", "trips"]) expect((await phone(null, "GET", path)).status).toBe(401);
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
