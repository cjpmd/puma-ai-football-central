import { expect, test, type Page } from "playwright/test";
import { walkAcademy } from "./walk";
import { as, day, direct, email, kept, ok, phone, PASSWORD, PHONE } from "./people";

/** An academy's teams from nothing: making them, a season's fixtures, a player called up to another squad, and everyone moving up at the end of the year. */
test.describe.configure({ mode: "serial" });
const A = () => kept.get("squadsAcademy");
const act = (who: string, action: string, answers: Record<string, string>) => phone(who, "POST", "academy-app", { academyId: A(), today: day(0), action, answers });
const sees = async (who: string, screen: string, id: string | null = null) => (await ok(who, "GET", "academy-app", { academyId: A(), today: day(0), screen, id })).screen;
const rpc = async (who: string, name: string, body: object = {}) => { const r = await direct(who, `rpc/${name}`, { method: "POST", body }); expect(r.status, `${name}: ${r.text}`).toBeLessThan(300); return r.body; };
const area = async (page: Page, name: string, title: string) => { await page.goto(`/academy/${A()}/${name}`); await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible(); };
const said = (page: Page, words: string | RegExp) => expect(page.getByText(words).first()).toBeVisible();
const press = (page: Page, name: string | RegExp, exact = true) => page.getByRole("button", { name, exact }).click();
const pick = (page: Page, id: string, label: string) => page.locator(`#${id}`).selectOption({ label });
const type = (page: Page, id: string, value: string) => page.locator(`#${id}`).fill(value);
const gone = (page: Page) => expect(page.getByRole("dialog")).toHaveCount(0);
const team = (name: string) => kept.get(`squads ${name}`);
const child = (name: string) => kept.get(`squads ${name}`);
const season = new Date().getUTCFullYear() - (new Date().getUTCMonth() < 6 ? 1 : 0);

test("somebody running an academy makes its teams on one page, and runs every one", async ({ browser }) => {
  for (const who of ["qowner", "qhead", "qred", "qblue", "qmum"]) {
    const made = await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD, data: { name: `Test ${who}` } }) });
    expect(made.ok, who).toBe(true);
  }
  const { id } = await ok("qowner", "POST", "clubs", { name: "Squad City", level: "amateur_professional", nation: "scotland" });
  kept.set({ squadsAcademy: await rpc("qowner", "create_academy", { p_club: id, p_name: "Squad City Academy", p_level: "elite", p_framework: "cas" }) });
  expect((await act("qowner", "add_person", { email: email("qhead"), role: "head_of_academy" })).status).toBe(200);
  for (const who of ["qred", "qblue"]) expect((await act("qowner", "add_person", { email: email(who), role: "academy_coach" })).status).toBe(200);
  // The head has no part in the club and no team of their own.
  const { page, problems } = await as(browser, "qhead");
  await area(page, "teams", "Teams");
  await said(page, "No teams yet. Add one for each age group.");
  for (const [age, format] of [["U13", "9-a-side"], ["U14", "11-a-side"]] as const) {
    await press(page, "Add a team");
    await pick(page, "t-age", age); await pick(page, "t-format", format);
    await expect(page.locator("#t-name")).toHaveValue(`${age}s`);
    await press(page, "Add the team"); await gone(page);
    await expect(page.getByRole("heading", { name: `${age}s`, level: 2 })).toBeVisible();
  }
  await press(page, "Add a team"); await pick(page, "t-age", "U13"); await pick(page, "t-format", "9-a-side"); await press(page, "Add the team");
  await said(page, "Your academy already has a team with that name."); expect(problems.splice(0)).toEqual(["409 POST /rest/v1/rpc/create_academy_team"]); await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click(); await gone(page);
  // Coaches, from the people already here.
  for (const [name, who] of [["U13s", "Test qred"], ["U14s", "Test qblue"]] as const) {
    await press(page, `${name} coaches`);
    await said(page, "Nobody yet.");
    await pick(page, "k-who", who); await press(page, "Add");
    await expect(page.getByRole("dialog").getByRole("button", { name: `Remove ${who}` })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click(); await gone(page);
  }
  for (const row of await rpc("qhead", "academy_teams", { p_academy: A() })) kept.set({ [`squads ${row.team_name}`]: row.team_id });
  // Coaches here for one squad each. One added for every squad would read them all, and still run only their own.
  for (const [who, name] of [["qred", "U13s"], ["qblue", "U14s"]] as const) expect((await act("qowner", "add_person", { email: email(who), role: "academy_coach", teams: team(name) })).status).toBe(200);
  // The same head opens a team's squad, as its own manager would.
  await press(page, "U14s squad");
  await expect(page).toHaveURL(/\/players/);
  expect(problems).toEqual([]);
});

test("a coach sees their own team only, and the label shows where teams are listed", async ({ browser }) => {
  const coach = await as(browser, "qred", PHONE);
  await area(coach.page, "teams", "Teams");
  await expect(coach.page.getByRole("heading", { name: "U13s", level: 2 })).toBeVisible();
  await expect(coach.page.getByRole("heading", { name: "U14s", level: 2 })).toHaveCount(0);
  await expect(coach.page.getByRole("button", { name: "Add a team" })).toHaveCount(0);
  expect((await act("qred", "create_team", { name: "Mine", age: "U15", format: "11-a-side" })).status).toBe(403);
  expect((await act("qred", "set_team_staff", { team: team("U14s"), person: (await rpc("qred", "academy_staff", { p_academy: A() }))[0].user_id, role: "team_coach" })).status).toBeGreaterThanOrEqual(400);
  // The owner runs the club, which also has an ordinary team.
  const owner = await as(browser, "qowner");
  await direct("qowner", "teams", { method: "POST", body: { name: "Community", age_group: "U13", game_format: "9-a-side", season_start: `${season}-08-01`, season_end: `${season + 1}-06-30`, club_id: (await direct("qowner", `academies?select=club_id&id=eq.${A()}`)).body[0].club_id } });
  await owner.page.goto("/teams");
  await expect(owner.page.getByText("Academy", { exact: true }).first()).toBeVisible();
  expect([...coach.problems, ...owner.problems]).toEqual([]);
});

test("a season's list goes in at once, with a wrong line left out and nothing added twice", async ({ browser }) => {
  let number = 1;
  for (const [name, squad, age, keeper] of [["Kit Keeper", "U13s", 13, true], ["Ada Brown", "U13s", 13, false], ["Bea Green", "U13s", 13, false], ["Cal White", "U14s", 14, false], ["Dan Black", "U14s", 14, true]] as const) {
    const made = await ok(squad === "U13s" ? "qred" : "qblue", "POST", "players", { teamId: team(squad), name, squadNumber: number++, dateOfBirth: `${season - age + 1}-05-15`, goalkeeper: keeper, fitness: "green", subscriptionType: "full_squad" });
    kept.set({ [`squads ${name}`]: made.id });
  }
  const code = (await direct("qred", `player_codes?select=parent_linking_code&player_id=eq.${child("Ada Brown")}`)).body[0].parent_linking_code;
  await ok("qmum", "POST", "join", { as: "parent", playerCode: code });
  const { page, problems } = await as(browser, "qhead");
  await area(page, "fixtures", "Fixtures");
  const uk = (from: number) => day(from).split("-").reverse().join("/");
  const list = `Squad\tDate\tKick-off\tOpponent\tHome or away\tVenue\nU13\t${uk(12)}\t10:30\tRovers\tHome\tMain pitch\nU14s\t${uk(12)}\t10:00\tCity\tAway\tCity Park\nU14\t${uk(19)}\t11:00\tWanderers\tHome\t\nU16\t${uk(20)}\t11:00\tNobody\tHome\t`;
  await press(page, "Add a season's list");
  await type(page, "l-text", list);
  await said(page, "3 ready, 1 left out until it is put right"); await said(page, 'No single squad matches "U16"');
  await press(page, "Add 3 fixtures"); await gone(page);
  await said(page, "U13s: v Rovers"); await said(page, "U14s: v City");
  // Pasted again by mistake.
  await press(page, "Add a season's list"); await type(page, "l-text", list); await press(page, "Add 3 fixtures"); await gone(page);
  await expect(page.getByText("U13s: v Rovers")).toHaveCount(1);
  // One by hand, changed, and taken out.
  await press(page, "Add a fixture"); await pick(page, "f-team", "U13s"); await pick(page, "f-kind", "Friendly"); await type(page, "f-name", "Locals"); await type(page, "f-date", day(5)); await type(page, "f-start", "14:00"); await press(page, "Add the fixture"); await gone(page);
  await press(page, "Change U13s v Locals"); await type(page, "f-place", "The park"); await press(page, "Save"); await gone(page);
  await said(page, /The park/);
  await press(page, "Change U13s v Locals"); await press(page, "Remove this fixture"); await press(page, "Yes, remove it"); await gone(page);
  await expect(page.getByText("U13s: v Locals")).toHaveCount(0);
  for (const row of await rpc("qhead", "academy_fixtures", { p_academy: A(), p_from: day(0), p_to: day(60) })) kept.set({ [`squads v ${row.opponent}`]: row.id });
  // The family has it, and is asked.
  const family = await ok("qmum", "GET", "family", { today: day(0) });
  expect(family.upcoming.map((event: any) => [event.title, event.replies.length])).toEqual([["Rovers", 1]]);
  // Nobody asks the head if they're going.
  expect(await rpc("qhead", "events_asking_me", { p_events: [kept.get("squads v Rovers")] })).toEqual([]);
  expect(problems).toEqual([]);
});

test("a coach asks another squad for a player, and is told of the clash", async ({ browser }) => {
  const { page, problems } = await as(browser, "qblue", PHONE);
  await area(page, "fixtures", "Fixtures");
  await expect(page.getByText("U13s: v Rovers")).toHaveCount(0);
  await press(page, "Call up a player for U14s v City");
  await said(page, "U13s v Rovers at the same time, 10:30");
  await press(page, "Ask for Brown", false);
  await type(page, "cu-note", "Short at the back"); await press(page, "Ask");
  await said(page, "Waiting for an answer");
  expect((await ok("qmum", "GET", "family", { today: day(0) })).upcoming, "nobody tells the family before it's agreed").toHaveLength(1);
  // The one who asked can't also agree.
  const [mine] = await rpc("qblue", "academy_call_ups", { p_academy: A() });
  expect(mine).toMatchObject({ status: "asked", may_answer: false, may_end: true });
  expect((await direct("qblue", "rpc/answer_call_up", { method: "POST", body: { p_id: mine.id, p_agree: true } })).status).toBeGreaterThanOrEqual(400);
  expect(problems).toEqual([]);
});

test("the main coach agrees, and the family sees both squads under one child", async ({ browser }) => {
  const coach = await as(browser, "qred");
  await coach.page.goto(`/academy/${A()}`);
  await said(coach.page, "call-up to answer");
  await area(coach.page, "callups", "Call-ups");
  await press(coach.page, "Answer for Brown", false);
  await said(coach.page, '"Short at the back"'); await said(coach.page, "U13s v Rovers at the same time, 10:30");
  await type(coach.page, "an-note", "She'd love it"); await press(coach.page, "Agree"); await gone(coach.page);
  await expect(coach.page.getByText("Agreed", { exact: true })).toBeVisible();

  const family = await ok("qmum", "GET", "family", { today: day(0) });
  expect(family.children).toHaveLength(1);
  expect(family.upcoming.map((event: any) => [event.title, event.squad]).sort()).toEqual([["City", "U14s"], ["Rovers", null]]);
  expect(family.clashes).toHaveLength(2);
  const mum = await as(browser, "qmum");
  await said(mum.page, "Called up to U14s"); await said(mum.page, /also has v (City|Rovers) at/);
  const line = mum.page.getByRole("listitem").filter({ hasText: "Called up to U14s" });
  await line.getByRole("button", { name: "Going", exact: true }).click();
  await expect(line.getByRole("button", { name: "Going", exact: true })).toHaveAttribute("aria-pressed", "true");
  // The calendar has it too, on a computer and on a phone, and nothing else of that squad's.
  await mum.page.goto("/calendar"); await said(mum.page, "Called up to U14s"); await expect(mum.page.getByText("Wanderers")).toHaveCount(0);
  const small = await as(browser, "qmum", PHONE); await small.page.goto("/calendar"); await said(small.page, "Called up to U14s");
  expect(await direct("qmum", `events?select=opponent&team_id=eq.${team("U14s")}`).then((r) => r.body)).toEqual([{ opponent: "City" }]);
  expect(await direct("qmum", `players?select=name&team_id=eq.${team("U14s")}`).then((r) => r.body), "nobody else's children").toEqual([]);
  // The phone's own calendar and event page.
  expect((await ok("qmum", "GET", "calendar", { teamId: team("U13s"), from: day(0), to: day(30) })).events.map((event: any) => event.squad)).toEqual(["U14s", null]);
  expect((await ok("qmum", "GET", "fixtures/" + kept.get("squads v City"))).fixture).toMatchObject({ squad: "U14s", replies: [{ going: true }] });
  expect((await phone("qmum", "GET", "fixtures/" + kept.get("squads v Wanderers"))).status).toBeGreaterThanOrEqual(400);
  expect([...coach.problems, ...mum.problems, ...small.problems]).toEqual([]);
});

test("the borrowed player is picked, plays, and keeps one record", async ({ browser }) => {
  const id = kept.get("squads v City"), ada = child("Ada Brown");
  const { page, problems } = await as(browser, "qblue");
  await page.goto(`/calendar?eventId=${id}`);
  const box = page.getByRole("dialog");
  await expect(box.getByText(/Brown \(U13s\)/)).toBeVisible();
  await expect(box.getByRole("button", { name: "Players from other squads" })).toBeVisible();
  await expect(box.getByText("U13s", { exact: true }).first()).toBeVisible();
  const selection = await ok("qblue", "GET", "selection", { eventId: id });
  expect(selection.squad.find((player: any) => player.id === ada)).toMatchObject({ name: expect.stringContaining("(U13s)"), going: true });
  await ok("qblue", "POST", "selection", { eventId: id, teams: [{ number: 1, categoryId: null, captainId: null, periods: [{ number: 1, formation: selection.formations[0].id, minutes: 40, starters: [{ slot: 1, playerId: ada }], substitutes: [] }] }] });
  // A coach who runs neither squad's match has no say in it.
  expect((await phone("qred", "GET", "selection", { eventId: id })).status).toBe(404);
  // What the borrowing coach may read about her.
  expect((await direct("qblue", `player_medical?select=player_id&player_id=eq.${ada}`)).body).toEqual([]);
  expect(await rpc("qblue", "player_details", { p_players: [ada] })).toEqual([]);
  expect((await direct("qblue", `academy_goals?select=id&player_id=eq.${ada}`)).body).toEqual([]);
  expect(problems).toEqual([]);
});

test("Scotland's playing-down rule is held, and the head can make a player available", async ({ browser }) => {
  const rovers = kept.get("squads v Rovers");
  const asked = await direct("qred", "rpc/call_up", { method: "POST", body: { p_player: child("Cal White"), p_event: rovers } });
  expect(asked.status).toBe(400); expect(asked.text).toContain("call_up_play_down");
  const { page, problems } = await as(browser, "qhead");
  await area(page, "fixtures", "Fixtures"); await press(page, "Call up a player for U13s v Rovers");
  await said(page, "Too old for this squad until playing down is approved");
  await expect(page.getByRole("button", { name: /White/ })).toBeDisabled();
  await area(page, "callups", "Call-ups");
  await press(page, "Make a player available"); await page.locator("#av-player").selectOption(child("Bea Green")); await pick(page, "av-team", "U14s"); await press(page, "Save"); await gone(page);
  await said(page, "Also U14s");
  // Now her coach needn't be asked, on the phone either.
  const choices = await sees("qblue", "callup", kept.get("squads v Wanderers"));
  expect(choices.sections[0].title).toBe("Available to this squad");
  const { act: call } = choices.sections[0].rows[0].buttons[0];
  expect((await act("qblue", call.action, call.fixed)).body.message).toContain("Called up");
  expect((await sees("qblue", "fixture", kept.get("squads v Wanderers"))).sections[1].rows[0].tags[0].text).toBe("Agreed");
  expect(problems).toEqual([]);
});

test("everyone moves up on one day, families too, and it can be undone", async ({ browser }) => {
  const { page, problems } = await as(browser, "qhead");
  await area(page, "yearmove", "End of year");
  await press(page, "Plan the move");
  await said(page, /moving|staying/);
  await type(page, "y-day", day(0)); await press(page, "Change the day");
  // Everyone's birthday says their squad is right today, so the head moves one by hand and lets one go.
  await page.locator(`#m-${child("Ada Brown")}`).selectOption({ label: "Move to U14s" });
  await said(page, "Your choice");
  await page.locator(`#m-${child("Dan Black")}`).selectOption({ label: "Leave the academy" });
  await expect(page.getByText(/1 moving, \d+ staying, 1 leaving/).first()).toBeVisible();
  await press(page, "Confirm the move"); await press(page, "Move everyone now");
  await said(page, /1 moved and 1 left/);
  const at = async (name: string) => (await direct("qowner", `players?select=team_id,status&id=eq.${child(name)}`)).body[0];
  expect(await at("Ada Brown")).toEqual({ team_id: team("U14s"), status: "active" }); expect((await at("Dan Black")).status).toBe("left");
  const after = await ok("qmum", "GET", "family", { today: day(0) });
  expect(after.players[0].teamId).toBe(team("U14s")); expect(after.upcoming.map((event: any) => event.title)).not.toContain("Rovers");
  // The old coach still reads the name in last year's results.
  expect((await direct("qred", `players?select=name&id=eq.${child("Ada Brown")}`)).body).toEqual([{ name: "Ada Brown" }]);
  expect((await direct("qred", `rpc/undo_year_move`, { method: "POST", body: { p_move: (await rpc("qhead", "read_year_move", { p_academy: A() })).last.id } })).status).toBeGreaterThanOrEqual(400);
  await press(page, "Undo it"); await press(page, "Yes, put everyone back"); await gone(page);
  await expect(page.getByRole("button", { name: "Plan the move" })).toBeVisible();
  expect(await at("Ada Brown")).toEqual({ team_id: team("U13s"), status: "active" }); expect((await at("Dan Black")).status).toBe("active");
  expect((await ok("qmum", "GET", "family", { today: day(0) })).upcoming.map((event: any) => event.title)).toContain("Rovers");
  expect(problems).toEqual([]);
});

test("every new screen on the phone opens and every button on it works", async () => {
  expect((await act("qhead", "create_team", { name: "U15s", age: "U15", format: "11-a-side" })).body.go).toMatchObject({ screen: "team" });
  const { failures, screens } = await walkAcademy(A(), ["qhead", "qred", "qblue"], []);
  expect(failures.join("\n")).toBe(""); expect(screens).toBeGreaterThan(60);
});
