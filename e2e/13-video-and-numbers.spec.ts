import { expect, test, type Page } from "playwright/test";
import { as, day, direct, email, kept, ok, phone, PASSWORD, PHONE } from "./people";

/** Permission to film and wear a tracker, video links, tracker files and what a family is shown, from switching it on to changing a mind. */
test.describe.configure({ mode: "serial" });
const T = () => kept.get("team");
const player = (n: number) => kept.get(`player${n}`);
const media = (who: string, screen = "home", id: string | null = null) => ok(who, "GET", "media", { today: day(0), screen, id }).then((r) => r.screen);
const does = (who: string, action: string, answers: Record<string, string>) => phone(who, "POST", "media", { today: day(0), action, answers });
const family = async (who: string, n = 1) => (await direct(who, "rpc/my_family_media", { method: "POST", body: {} })).body.find((c: any) => c.player === player(n));
const team = async (who: string) => (await direct(who, "rpc/open_team_media", { method: "POST", body: { p_team: T() } })).body;
const said = (page: Page, words: string | RegExp) => expect(page.getByText(words).first()).toBeVisible();
/** A question the browser asks before something goes for good. */
const yes = (page: Page) => page.on("dialog", (d) => void d.accept());
/** Opens the page at one of the things a person can see. With only one there is nothing to choose. */
async function showing(page: Page, label: string | null) {
  await page.goto("/video-numbers");
  await expect(page.getByRole("heading", { name: "Video and numbers", level: 1 })).toBeVisible();
  if (label) await page.getByLabel("Showing").selectOption({ label });
}
async function joins(who: string, name: string, n: number, relation: "parent" | "player") {
  const made = await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD, data: { name } }) });
  expect(made.ok).toBe(true);
  const codes = JSON.parse(JSON.stringify(await ok("coach", "GET", `players/${player(n)}`)));
  const find = (o: any, key: string): string | null => (o && typeof o === "object" ? (typeof o[key] === "string" ? o[key] : Object.values(o).map((v) => find(v, key)).find(Boolean) ?? null) : null);
  await ok(who, "POST", "join", { as: relation, playerCode: find(codes, relation === "parent" ? "parentCode" : "playerCode") });
}

test("nothing is offered until the club has a signed assessment", async ({ browser }) => {
  await joins("dad", "Test Dad", 1, "parent");
  await joins("ally", "Ally Test", 1, "player");
  await joins("benmum", "Ben's Mum", 2, "parent");
  expect(await ok("parent", "GET", "media-summary")).toEqual({ shown: false, waiting: 0 });
  expect((await does("coach", "save_video", { team: T(), kind: "clip", title: "Too soon", url: "https://example.com/v", looked: "yes" })).status).toBe(400);
  for (const who of ["coach", "parent", "head", "stranger"]) expect((await does(who, "save_club", { club: kept.get("club"), nation: "scotland", by: "Me", on: day(0), video: "yes", numbers: "yes" })).status, `${who} can't switch a club on`).toBe(403);

  const { page, problems } = await as(browser, "manager");
  await showing(page, "E2E City: club settings");
  const video = page.getByRole("switch", { name: "Match video and team clips" }), numbers = page.getByRole("switch", { name: "Tracker numbers" });
  await expect(video).toBeDisabled(); await expect(numbers).toBeDisabled();
  await page.getByLabel("Signed by").fill("Test Officer"); await page.getByLabel("Signed on").fill(day(-1));
  await video.click(); await numbers.click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await said(page, "Club settings saved");
  await showing(page, "E2E City: club settings");
  await expect(video).toBeChecked(); await expect(numbers).toBeChecked();
  await expect(page.getByRole("switch", { name: "Families can watch full matches" })).not.toBeChecked();
  await expect(page.getByLabel("Nation")).toHaveValue("scotland");
  expect(problems).toEqual([]);
});

test("a parent answers on a phone, and nobody's yes counts for another", async ({ browser }) => {
  expect(await ok("parent", "GET", "media-summary")).toEqual({ shown: true, waiting: 2 });
  const { page, problems } = await as(browser, "parent", PHONE);
  yes(page);
  await page.goto("/dashboard");
  await page.getByText("Video and numbers").first().click();
  await expect(page).toHaveURL(/video-numbers/);
  // Two children in one team, one after the other: each answer is the child's it sits beside.
  const ally = page.locator("section").filter({ has: page.getByRole("heading", { name: /^Test A,/ }) });
  for (const [kind, title] of [["filming", "Being filmed for coaching"], ["tracker", "Wearing a tracker"]] as const) {
    const card = ally.getByRole("listitem").filter({ hasText: title });
    await expect(card.getByText("Not answered")).toBeVisible();
    await expect(card.getByRole("button", { name: "Yes", exact: true }), "the child is asked first").toBeDisabled();
    await card.getByRole("checkbox").click();
    await card.getByRole("button", { name: "Yes", exact: true }).click();
    await expect(card.getByRole("button", { name: "Change to no" })).toBeVisible();
    expect((await family("parent")).permissions.find((p: any) => p.kind === kind)).toMatchObject({ state: "yes", mine: true });
  }
  const outside = ally.getByRole("listitem").filter({ hasText: "Clips used outside the club" });
  await outside.getByRole("button", { name: "No", exact: true }).click();
  await expect(outside.getByRole("button", { name: "No", exact: true })).toHaveCount(0);
  await expect(page.getByText("Nothing has been shared yet.")).toHaveCount(4);
  expect(await ok("parent", "GET", "media-summary")).toEqual({ shown: true, waiting: 1 });
  expect((await family("parent", 2)).permissions.map((p: any) => p.state)).toEqual(["waiting", "waiting", "waiting"]);

  // Only for their own child, and a child's own yes waits for a parent.
  expect((await does("parent", "say_yes", { player: player(3), kind: "tracker", asked: "yes" })).status).toBe(403);
  expect((await does("coach", "say_yes", { player: player(3), kind: "tracker", asked: "yes" })).status).toBe(403);
  expect((await does("benmum", "say_yes", { player: player(2), kind: "tracker", asked: "" })).status).toBe(400);
  const players = Object.fromEntries((await team("coach")).players.map((p: any) => [p.id, p]));
  expect([players[player(1)].tracker, players[player(2)].tracker]).toEqual(["yes", "waiting"]);
  expect(JSON.stringify(players)).not.toContain("Test Parent");
  expect(problems).toEqual([]);
});

const FILE = [
  "Session;v E2E Rovers", "Exported;today", "",
  "First Name;Last Name;Time (h:mm:ss);Distance (km);HSR (m);Sprint Distance (m);Sprints;Max Speed (m/s)",
  "Ally;Test;1:05:00;6,25;520;140;9;7,5", "Ben;Test;1:05:00;5,9;410;90;6;7,1", "Vest;12;0:30:00;2,8;150;20;2;6,2", "Cal;Test;1:05:00;99,1;10;5;1;7", "Average;;0:55:00;5,1;360;83;5;7", "",
].join("\r\n");

test("a coach imports a tracker file, and only players with permission go in", async ({ browser }) => {
  const { page, problems } = await as(browser, "coach");
  yes(page);
  await showing(page, null);
  await page.getByRole("tab", { name: "Permission" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Test A" }).getByText("Yes")).toHaveCount(2);
  await page.getByRole("tab", { name: "Numbers" }).click();
  await page.getByRole("button", { name: "Import a file" }).click();
  await page.getByLabel("Which trackers?").selectOption("catapult");
  await page.locator("#event").selectOption(kept.get("match"));
  await expect(page.locator("#label")).toHaveValue("v E2E Rovers");
  const next = page.getByRole("button", { name: "Next: check the columns" });
  await page.locator("#file").setInputFiles({ name: "match.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
  await expect(page.getByRole("alert").filter({ hasText: "CSV" })).toBeVisible(); await expect(next).toBeDisabled();
  await page.locator("#file").setInputFiles({ name: "match.csv", mimeType: "text/csv", buffer: Buffer.from(`\ufeff${FILE}`) });
  await next.click();
  // Origin's guesses: names in two columns, kilometres, and metres a second.
  await said(page, "First line reads as: Ally Test, minutes 65, distance 6250 m, high-speed distance 520 m, sprint distance 140 m, number of sprints 9, top speed 27 km/h");
  await page.getByRole("button", { name: "Next: check the players" }).click();
  const line = (name: string) => page.getByRole("listitem").filter({ has: page.getByLabel(name, { exact: true }) });
  await expect(page.getByLabel("Ally Test", { exact: true })).toHaveValue(player(1));
  await expect(line("Ben Test").getByText("No permission for a tracker, so left out.")).toBeVisible();
  await expect(line("Vest 12").getByText("No player has this name")).toBeVisible();
  await expect(line("Cal Test").getByText("Distance looks wrong. Check the unit.")).toBeVisible();
  await expect(page.getByLabel("Average", { exact: true })).toHaveCount(0);
  const go = page.getByRole("button", { name: "Import 1 player" });
  await expect(go).toBeDisabled();
  await page.getByRole("checkbox", { name: "I've checked who wore each one" }).click();
  await go.click();
  await said(page, "Imported. Families see nothing until it is shared.");
  await expect(page.getByRole("row").filter({ hasText: "6.3 km" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Ready to share" }), "sharing is the manager's to begin with").toHaveCount(0);
  await page.getByRole("tab", { name: "What families see" }).click();
  await said(page, "The team manager decides what families see.");
  expect((await family("parent")).numbers).toEqual([]);
  expect(problems).toEqual([]);

  // Asked straight, the database holds the same line.
  const rows = (n: number, more = {}) => ({ p_team: T(), p_event: null, p_day: day(0), p_label: "Straight in", p_supplier: "catapult", p_rows: [{ name: "x", player: player(n), distance: 3000, ...more }] });
  expect((await direct("coach", "rpc/import_tracker", { method: "POST", body: rows(2) })).text).toContain("no_permission");
  for (const who of ["parent", "stranger", "physio", "officer"]) expect((await direct(who, "rpc/import_tracker", { method: "POST", body: rows(1) })).text, who).toContain("not_allowed");
  expect((await direct("coach", "rpc/import_tracker", { method: "POST", body: { ...rows(1), p_label: "v E2E Rovers" } })).text).toContain("already_imported");
});

test("the manager shares, and a family sees only its own player and only what was chosen", async ({ browser }) => {
  const { page, problems } = await as(browser, "manager");
  await showing(page, "E2E U14 (E2E City)");
  await page.getByRole("tab", { name: "Numbers" }).click();
  await page.getByRole("button", { name: "Ready to share" }).click();
  await expect(page.getByText("Shared with families")).toBeVisible();
  expect((await family("parent")).numbers).toEqual([expect.objectContaining({ minutes: 65, label: "v E2E Rovers" })]);
  expect(JSON.stringify((await family("parent")).numbers)).not.toMatch(/distance|sprints|topSpeed/i);
  await page.getByRole("tab", { name: "What families see" }).click();
  for (const name of ["Distance", "Sprints", "Speed"]) await page.getByRole("switch", { name, exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await family("parent")).numbers[0].distance).toBe(6250);
  await said(page, "Test Coach");
  expect(problems).toEqual([]);
  // Five more, so a sixth can be put beside what is usual.
  for (const [i, metres] of [4000, 4200, 4400, 4600, 4800].entries()) {
    const made = await direct("coach", "rpc/import_tracker", { method: "POST", body: { p_team: T(), p_event: null, p_day: day(-7 * (i + 1)), p_label: `Training ${i + 1}`, p_supplier: "catapult", p_rows: [{ name: "Ally Test", player: player(1), minutes: 60, distance: metres }] } });
    expect(made.status, made.text).toBe(200);
    expect((await direct("coach", "rpc/share_tracker", { method: "POST", body: { p_session: made.body, p_share: true } })).status, "a coach may not share").toBeGreaterThanOrEqual(400);
    await direct("manager", "rpc/share_tracker", { method: "POST", body: { p_session: made.body, p_share: true } });
  }
  const parent = await as(browser, "parent", PHONE);
  await parent.page.goto("/video-numbers");
  const latest = parent.page.getByRole("listitem").filter({ hasText: "v E2E Rovers" });
  await expect(latest).toContainText("6.3 km"); await expect(latest).toContainText("more than usual, 4.2 km to 4.6 km"); await expect(latest).toContainText("27.0 km/h");
  await parent.page.getByRole("button", { name: "Show all 6" }).click();
  await expect(parent.page.getByText("Training 5")).toBeVisible();
  expect(parent.problems).toEqual([]);
  expect((await family("benmum", 2)).numbers).toEqual([]);
  // The phone says the same.
  expect(JSON.stringify(await media("parent", "child", player(1)))).toContain("Distance: 6.3 km, more than usual (4.2 km to 4.6 km)");
});

test("video links: a clip, a full match, and who may watch", async ({ browser }) => {
  const { page, problems } = await as(browser, "manager");
  yes(page);
  await showing(page, "E2E U14 (E2E City)");
  const add = async (kind: string, title: string, url: string, told: boolean) => {
    await page.getByRole("button", { name: "Add video" }).click();
    await page.getByLabel("What is it?").selectOption(kind);
    await page.locator("#video-event").selectOption(kept.get("match"));
    await expect(page.getByLabel("Title")).toHaveValue("v E2E Rovers");
    await page.getByLabel("Title").fill(title); await page.getByLabel("Link", { exact: true }).fill(url);
    await page.getByLabel("Starts at").fill("12:75"); await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.getByLabel("Starts at").fill("12:30");
    if (kind === "match") await expect(page.getByRole("button", { name: "Save", exact: true }), "the other team is told first").toBeDisabled();
    if (told) await page.locator("#told").click();
    await page.getByRole("switch", { name: "Show it to families" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
  };
  await add("clip", "A press", "http://example.com/clip", false);
  await said(page, "Paste a full link that starts with https://");
  await page.getByLabel("Link", { exact: true }).fill("https://example.com/clip");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("link", { name: "Watch A press" })).toHaveAttribute("href", "https://example.com/clip");
  await add("match", "The whole match", "https://example.com/match", true);
  await expect(page.getByRole("link", { name: "Watch The whole match" })).toBeVisible();
  expect((await family("parent")).videos.map((v: any) => v.title)).toEqual(["A press"]);

  // A full match opens only when the club and then the manager both say so.
  await showing(page, "E2E City: club settings");
  await page.getByRole("switch", { name: "Families can watch full matches" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click(); await said(page, "Club settings saved");
  expect((await family("parent")).videos).toHaveLength(1);
  await showing(page, "E2E U14 (E2E City)");
  await page.getByRole("tab", { name: "What families see" }).click();
  await page.getByRole("switch", { name: "Full matches" }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await family("parent")).videos.length).toBe(2);
  expect(await family("parent")).toMatchObject({ numbers: expect.arrayContaining([expect.objectContaining({ distance: 6250 })]) });
  const parent = await as(browser, "parent");
  await parent.page.goto("/video-numbers");
  await expect(parent.page.getByText("Full match, from 12:30").first()).toBeVisible();
  expect([...problems, ...parent.problems].filter((p) => !p.includes("save_match_video"))).toEqual([]);
  for (const who of ["stranger", "education", "officer"]) expect((await direct(who, "rpc/open_team_media", { method: "POST", body: { p_team: T() } })).text, who).toContain("not_allowed");
});

test("the player says no: film is hidden until staff look, and numbers go", async ({ browser }) => {
  const child = await as(browser, "ally", PHONE);
  yes(child.page);
  await child.page.goto("/video-numbers");
  const card = (title: string) => child.page.getByRole("listitem").filter({ hasText: title });
  await card("Being filmed for coaching").getByRole("button", { name: "No", exact: true }).click();
  await expect.poll(async () => (await family("parent")).videos).toEqual([]);
  expect(JSON.stringify(await team("coach"))).not.toMatch(/who said|Ally Test said/);
  expect((await family("parent")).permissions[0]).toMatchObject({ state: "no", mine: true });
  const parent = await as(browser, "parent");
  yes(parent.page);
  await parent.page.goto("/video-numbers");
  await expect(parent.page.getByText(/has said no. That stands until they change it/)).toBeVisible();

  const staff = await as(browser, "manager");
  yes(staff.page);
  await showing(staff.page, "E2E U14 (E2E City)");
  await expect(staff.page.getByText(/A player has since said no to being filmed/)).toHaveCount(2);
  await staff.page.getByRole("button", { name: "Change A press" }).click();
  await staff.page.getByRole("switch", { name: "Show it to families" }).click();
  await expect(staff.page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await staff.page.getByRole("checkbox", { name: /nobody who isn't to be filmed is in it/ }).click();
  await staff.page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await family("benmum", 2)).videos.map((v: any) => v.title)).toEqual(["A press"]);
  await staff.page.getByRole("button", { name: "Delete The whole match" }).click();
  await expect(staff.page.getByRole("link", { name: "Watch The whole match" })).toHaveCount(0);

  // One parent stops the tracker, whatever the other says.
  expect((await team("coach")).sessions).toHaveLength(6);
  await ok("dad", "POST", "media", { today: day(0), action: "say_no", answers: { player: player(1), kind: "tracker" } });
  expect((await team("coach")).sessions.flatMap((s: any) => s.rows)).toEqual([]);
  expect((await team("coach")).names).toEqual([]);
  expect((await family("parent")).numbers).toEqual([]);
  expect((await family("parent")).permissions[1]).toMatchObject({ state: "no", mine: true });
  await staff.page.getByRole("tab", { name: "Numbers" }).click();
  expect([...child.problems, ...parent.problems, ...staff.problems]).toEqual([]);
});

test("speed is kept from families of under-13s, and trackers from under-8s until the manager says", async () => {
  const add = async (key: string, name: string, born: string, n: number) => {
    const { id } = await ok("coach", "POST", "players", { teamId: T(), name, squadNumber: n, dateOfBirth: born, goalkeeper: false, fitness: "green", subscriptionType: "full_squad" });
    kept.set({ [key]: id });
  };
  const years = (n: number) => `${new Date().getFullYear() - n}-01-02`;
  await add("player51", "Young Test", years(11), 51); await add("player52", "Tiny Test", years(6), 52); await add("player53", "Grown Test", years(19), 53);
  for (const [who, n] of [["youngmum", 51], ["tinymum", 52], ["grownmum", 53]] as const) await joins(who, `Test ${who}`, n, "parent");
  await joins("grown", "Grown Test", 53, "player");
  for (const [who, n] of [["youngmum", 51], ["tinymum", 52]] as const) await ok(who, "POST", "media", { today: day(0), action: "say_yes", answers: { player: player(n), kind: "tracker", asked: "yes" } });
  const put = (n: number, label: string) => direct("coach", "rpc/import_tracker", { method: "POST", body: { p_team: T(), p_event: null, p_day: day(0), p_label: label, p_supplier: "other", p_rows: [{ name: label, player: player(n), distance: 2000, sprints: 4, highSpeed: 200, topSpeed: 20 }] } });
  const share = async (id: string) => expect((await direct("manager", "rpc/share_tracker", { method: "POST", body: { p_session: id, p_share: true } })).status).toBeLessThan(300);
  await share((await put(51, "Eleven")).body);
  const eleven = (await family("youngmum", 51)).numbers[0];
  expect(eleven).toMatchObject({ distance: 2000, sprints: 4 }); expect(eleven).not.toHaveProperty("topSpeed"); expect(eleven).not.toHaveProperty("highSpeed");
  expect((await put(52, "Six")).text).toContain("no_permission");
  expect(JSON.stringify(await media("coach", "permission", T()))).toContain("Tracker: off under 8");
  const form = (await media("manager", "sharing", T())).sections[0].buttons[0].form;
  await ok("manager", "POST", "media", { today: day(0), action: form.action, answers: { ...Object.fromEntries(form.fields.map((f: any) => [f.key, f.value])), eights: "yes", ...form.fixed } });
  expect((await put(52, "Six")).status).toBe(200);
  // An adult answers alone.
  expect((await does("grownmum", "say_yes", { player: player(53), kind: "tracker", asked: "yes" })).body.error).toContain("only they can answer");
  await ok("grown", "POST", "media", { today: day(0), action: "say_yes", answers: { player: player(53), kind: "tracker", asked: "" } });
  expect((await put(53, "Nineteen")).status).toBe(200);
});

/** Every button a described screen offers, followed and used as the phone would. */
const buttons = (s: any) => [...s.buttons, ...s.sections.flatMap((x: any) => [...x.buttons, ...x.rows.flatMap((r: any) => r.buttons)])];
test("every Video and numbers screen on the phone opens and every button works, for each kind of person", async () => {
  test.setTimeout(240_000);
  const failures: string[] = []; let screens = 0, used = 0;
  for (const who of ["parent", "ally", "dad", "grownmum", "grown", "coach", "manager", "head", "acoach", "physio", "scout", "stranger"]) {
    const queue: [string, string | null][] = [["home", null]], seen = new Set<string>(), later: any[] = [];
    while (queue.length) {
      const [name, id] = queue.shift()!; if (seen.has(`${name} ${id}`)) continue; seen.add(`${name} ${id}`); screens++;
      const r = await phone(who, "GET", "media", { today: day(0), screen: name, id });
      if (r.status !== 200) { failures.push(`${who} can't open ${name}: ${r.status} ${JSON.stringify(r.body)}`); continue; }
      for (const b of buttons(r.body.screen)) { if (b.go) queue.push([b.go.screen, b.go.id]); if (b.form || b.act) later.push([name, b]); }
    }
    later.sort((a, b) => +/remove|say_no/.test((a[1].form ?? a[1].act).action) - +/remove|say_no/.test((b[1].form ?? b[1].act).action));
    for (const [name, b] of later) {
      const act = b.form ?? b.act; used++;
      const answers = Object.fromEntries((b.form?.fields ?? []).map((f: any) => [f.key, f.value || ({ title: "From the phone", url: "https://example.com/p", asked: "yes", looked: "yes", told: "yes" } as Record<string, string>)[f.key] || ""]));
      const r = await does(who, act.action, { ...answers, ...act.fixed });
      if (r.status !== 200) failures.push(`${who} on ${name}, "${b.label}" [${act.action}]: ${r.status} ${JSON.stringify(r.body)}`);
    }
  }
  console.log(`${screens} screens opened, ${used} buttons used`);
  expect(failures.join("\n")).toBe("");
});

test("match minutes and season totals: staff see the squad, a family its own player", async ({ browser }) => {
  const who = async (person: string) => [...new Set((await direct(person, `event_player_stats?select=player_id&event_id=eq.${kept.get("match")}`)).body.map((r: any) => r.player_id))];
  expect((await who("coach")).length).toBeGreaterThan(5);
  expect((await who("parent")).sort()).toEqual([player(1), player(2)].sort());
  expect(await who("stranger")).toEqual([]);
  expect((await direct("parent", `players?select=match_stats&team_id=eq.${T()}`)).status, "season totals aren't read straight").toBe(403);
  const { page, problems } = await as(browser, "parent");
  await page.goto("/analytics"); await page.waitForLoadState("networkidle");
  for (const name of ["Cal Test", "Dan Test", "Finn Test"]) await expect(page.getByText(name)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("the tables themselves are closed to everyone", async () => {
  for (const who of ["parent", "coach", "manager", "stranger"]) for (const table of ["club_media", "team_sharing", "player_permissions", "player_permission_log", "match_videos", "tracker_sessions", "tracker_numbers", "tracker_names", "team_media_opened"])
    expect((await direct(who, `${table}?select=*`)).status, `${who} reading ${table}`).toBe(403);
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
