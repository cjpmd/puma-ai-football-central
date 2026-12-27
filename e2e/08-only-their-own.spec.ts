import { expect, test } from "playwright/test";
import { as, day, DESK, email, kept, ok, PASSWORD, PHONE } from "./people";

const REST = "http://localhost:54321/rest/v1/";
const tokens = new Map<string, string>();
async function direct(who: string, path: string, init: { method?: string; body?: unknown; accept?: string } = {}) {
  if (!tokens.has(who)) tokens.set(who, (await (await fetch("http://localhost:54321/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD }) })).json()).access_token);
  const r = await fetch(REST + path, { method: init.method ?? "GET", headers: { "content-type": "application/json", prefer: "return=representation", authorization: `Bearer ${tokens.get(who)}`, ...(init.accept ? { accept: init.accept } : {}) }, ...(init.body ? { body: JSON.stringify(init.body) } : {}) });
  const text = await r.text();
  let body: any = text; try { body = JSON.parse(text); } catch { /* shown as it came */ }
  return { status: r.status, body, text };
}

test("no database function tells a stranger, or does for them, anything about a team", async () => {
  test.setTimeout(240_000);
  const id: Record<string, string> = { player: kept.get("player1"), event: kept.get("match"), session: kept.get("match"), team: kept.get("team"), club: kept.get("club"), academy: kept.get("academy"), trip: kept.get("trip"), user: kept.get("coachId"), owner: kept.get("coachId") };
  const before = async () => Object.fromEntries([
    ["match", { ...(await ok("coach", "GET", "match", { eventId: id.event })), serverTime: null }],
    ...(await Promise.all(["event_availability", "team_squads", "event_selections", "user_teams", "user_players", "team_staff", "event_invitations"].map(async (table) => [table, (await direct("coach", `${table}?order=id`)).body]))),
    ["players", (await direct("coach", "players?select=id,team_id,match_stats,photo_url&order=id")).body],
  ]);
  const was = await before();
  const list = (await direct("stranger", "", { accept: "application/openapi+json" })).body.paths;
  const names = Object.keys(list).filter((path) => path.startsWith("/rpc/")).map((path) => path.slice(5)).filter((name) => name !== "delete_my_account");
  expect(names.length).toBeGreaterThan(100);
  const secrets = [...Object.entries(kept.all()).filter(([key]) => /^player\d+$|coachId/.test(key)).map(([, value]) => value), "@example.com", "E2E Rovers"];
  const told: string[] = [];
  for (const name of names) {
    const wanted = list[`/rpc/${name}`].post.parameters.find((p: any) => p.in === "body")?.schema?.properties ?? {};
    const value = (key: string, { type, format = "" }: { type?: string; format?: string }): unknown => {
      if (type === "array" || format.endsWith("[]")) return format.startsWith("uuid") ? [id.player] : ["x"];
      if (format === "uuid") return id[Object.keys(id).find((word) => key.toLowerCase().includes(word)) ?? ""] ?? id.event;
      if (/json/.test(format)) return {};
      if (/date|timestamp/.test(format)) return day(0);
      if (/^time/.test(format)) return "10:00";
      if (type === "integer" || type === "number") return 1;
      if (type === "boolean") return false;
      return /mail/.test(key) ? email("coach") : /inet/.test(format) ? null : "available";
    };
    const r = await direct("stranger", `rpc/${name}`, { method: "POST", body: Object.fromEntries(Object.entries(wanted).map(([key, schema]) => [key, value(key, schema as any)])) });
    if (r.status < 300 && secrets.some((secret) => r.text.includes(secret))) told.push(`${name}: ${r.text.slice(0, 200)}`);
  }
  expect(told).toEqual([]);
  expect(await before(), "a stranger changed something").toEqual(was);
});

test("the functions still work for the people they are for", async () => {
  const p_event_id = kept.get("match"), p_team_id = kept.get("team");
  const staff = await direct("coach", "rpc/get_consolidated_team_staff", { method: "POST", body: { p_team_id } });
  expect(staff.text).toContain(email("coach"));
  const seenByFamily = await direct("parent", "rpc/get_consolidated_team_staff", { method: "POST", body: { p_team_id } });
  expect(seenByFamily.body.length).toBe(staff.body.length);
  expect(seenByFamily.text, "a family sees names, not addresses").not.toContain("@example.com");
  for (const [name, body] of [["calculate_event_score", { event_uuid: p_event_id }], ["update_player_match_stats", { player_uuid: kept.get("player5") }], ["get_user_event_roles", { p_event_id, p_user_id: kept.get("coachId") }], ["validate_user_permissions", { p_user_id: kept.get("coachId") }]] as const)
    expect((await direct("coach", `rpc/${name}`, { method: "POST", body })).status, name).toBeLessThan(300);
});

test("a parent of two answers for the child named beside the button", async ({ browser }) => {
  test.setTimeout(150_000);
  const mine = (await direct("parent", "user_players?select=player_id,players(name)")).body as { player_id: string; players: { name: string } }[];
  expect(mine.length, "this parent has two children in the team").toBe(2);
  const place = `E2E pitch ${Date.now()}`;
  const { id } = await ok("coach", "POST", "events", { teamId: kept.get("team"), type: "training", date: day(1), startTime: "18:30", place, invite: { kind: "everyone" } });
  const asked = (await direct("coach", `event_invitations?event_id=eq.${id}&select=player_id`)).body.map((row: any) => row.player_id);
  for (const child of mine) expect(asked, "both are invited, with the rest of the team").toContain(child.player_id);
  expect(asked.length).toBeGreaterThan(12);
  const answers = async () => Object.fromEntries((await direct("coach", `event_availability?event_id=eq.${id}&role=eq.player&select=player_id,status`)).body.map((row: any) => [row.player_id, row.status]));
  expect(await answers()).toEqual({ [mine[0]!.player_id]: "pending", [mine[1]!.player_id]: "pending" });
  for (const [size, second, first] of [[PHONE, "unavailable", "available"], [DESK, "available", "unavailable"]] as const) {
    const { page, problems, context } = await as(browser, "parent", size);
    await page.goto(size === PHONE ? `/calendar?eventId=${id}` : "/calendar");
    const label = { available: "Going", unavailable: "Not going" };
    for (const [child, status] of [[mine[1]!, second], [mine[0]!, first]] as const) {
      const named = page.locator(`button[aria-label^="${label[status]}: Test ${child.players.name[0]}"]`);
      // The innermost box that holds both this event's place and the button.
      await (size === PHONE ? named.first() : page.locator("div").filter({ hasText: place }).filter({ has: named }).last().locator(named)).click();
      await expect.poll(async () => (await answers())[child.player_id]).toBe(status);
    }
    expect(await answers()).toMatchObject({ [mine[0]!.player_id]: first, [mine[1]!.player_id]: second });
    expect(problems).toEqual([]);
    await context.close();
  }
});

test("a parent's calendar opens without hundreds of requests", async ({ browser }) => {
  for (const size of [PHONE, DESK]) {
    const { page, context } = await as(browser, "parent", size);
    await page.goto("/dashboard"); await page.waitForTimeout(6000);
    let asked = 0; page.on("request", (r) => { if (r.url().includes("/rest/v1/") && r.method() !== "OPTIONS") asked++; });
    await page.goto("/calendar"); await page.waitForTimeout(8000);
    console.log(`calendar requests: ${asked}`);
    expect(asked).toBeLessThan(80);
    await context.close();
  }
});

test("a club's plan isn't the club's to change", async () => {
  const club = `clubs?id=eq.${kept.get("club")}`, team = `teams?id=eq.${kept.get("team")}`;
  for (const path of [club, team]) {
    expect((await direct("manager", path, { method: "PATCH", body: { subscription_type: "pro" } })).text).toContain("plan_not_yours");
    expect((await direct("manager", `${path}&select=subscription_type`)).body).toEqual([{ subscription_type: "free" }]);
  }
  expect((await direct("manager", club, { method: "PATCH", body: { reference_number: "E2E-1", subscription_type: "free" } })).status, "their own details still save").toBeLessThan(300);
  expect((await direct("manager", "teams", { method: "POST", body: { name: "E2E Paid", age_group: "U9", season_start: day(0), season_end: day(300), game_format: "7-a-side", subscription_type: "pro" } })).text).not.toContain('"pro"');
  expect((await direct("manager", "team_subscriptions", { method: "POST", body: { team_id: kept.get("team"), subscription_type: "pro", start_date: day(0) } })).status).toBeGreaterThanOrEqual(400);
});
