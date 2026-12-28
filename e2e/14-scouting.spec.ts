import { expect, test, type Page } from "playwright/test";
import { walkAcademy } from "./walk";
import { as, day, direct, email, kept, ok, phone, PASSWORD, PHONE } from "./people";

/** Finding a player and giving them a trial, from a scout's checks to the last feedback, by Scotland's rules and then by England's. */
test.describe.configure({ mode: "serial" });
const does = (who: string, academy: string, action: string, answers: Record<string, string>) => phone(who, "POST", "academy-app", { academyId: kept.get(academy), today: day(0), action, answers });
const sees = async (who: string, academy: string, screen: string, id: string | null = null) => (await ok(who, "GET", "academy-app", { academyId: kept.get(academy), today: day(0), screen, id })).screen;
const said = (page: Page, words: string | RegExp) => expect(page.getByText(words).first()).toBeVisible();
const pick = (page: Page, id: string, value: string) => page.locator(`#${id}`).selectOption(value);
const type = (page: Page, id: string, value: string) => page.locator(`#${id}`).fill(value);
const press = (page: Page, name: string | RegExp, exact = true) => page.getByRole("button", { name, exact }).click();
const recruitment = async (page: Page, academy: string, view?: string) => { await page.goto(`/academy/${kept.get(academy)}/recruitment`); await expect(page.getByRole("heading", { name: "Recruitment", level: 1 })).toBeVisible(); if (view) await press(page, view); };
const open = async (page: Page, name: string) => { await page.getByRole("button", { name: new RegExp(`^${name}`) }).first().click(); await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible(); };
/** Closes whatever was opened last. */
const close = (page: Page) => page.getByRole("dialog").last().getByRole("button", { name: "Close", exact: true }).click();
const shut = async (page: Page) => { await close(page); await expect(page.getByRole("dialog")).toHaveCount(0); };
const prospectId = async (who: string, academy: string, name: string) => (await direct(who, `academy_prospects?select=id&academy_id=eq.${kept.get(academy)}&name=eq.${encodeURIComponent(name)}`)).body[0]?.id;

async function begin(key: string, boss: string, club: string, framework: string, level: string, nation: string, staff: Record<string, string>) {
  for (const who of [boss, ...Object.keys(staff)]) {
    const made = await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD, data: { name: `Test ${who}` } }) });
    expect(made.ok, who).toBe(true);
  }
  const { id } = await ok(boss, "POST", "clubs", { name: club, level: "amateur_professional", nation });
  const made = await direct(boss, "rpc/create_academy", { method: "POST", body: { p_club: id, p_name: `${club} Academy`, p_level: level || null, p_framework: framework } });
  expect(made.status, made.text).toBe(200);
  kept.set({ [key]: made.body, [`${key}Club`]: id });
  for (const [who, role] of Object.entries(staff)) expect((await does(boss, key, "add_person", { email: email(who), role })).status, who).toBe(200);
}

test("a scout can't start until the head of academy has recorded every check", async ({ browser }) => {
  await begin("scots", "sboss", "Scout City", "cas", "elite", "scotland", { chief: "head_of_academy", scouta: "scout", scoutb: "scout" });
  const scout = await as(browser, "scouta");
  await recruitment(scout.page, "scots");
  await said(scout.page, /You can't scout yet. Still needed: PVG membership, references, wellbeing training, code of conduct, talent ID course, ID card/);
  await expect(scout.page.getByRole("button", { name: "Add a player" })).toHaveCount(0);
  await expect(scout.page.getByRole("button", { name: "Scouts", exact: true })).toHaveCount(0);
  expect((await does("scouta", "scots", "add_prospect", { name: "Too Soon", age: "U13", found: "match" })).status).toBeGreaterThanOrEqual(400);

  const head = await as(browser, "chief");
  await recruitment(head.page, "scots", "Scouts");
  await head.page.getByRole("listitem").filter({ hasText: "Test scouta" }).getByRole("button", { name: "Record checks" }).click();
  await type(head.page, "k-area", "Tayside"); await pick(head.page, "k-talent", "working");
  for (const check of ["background_on", "references_on", "wellbeing_on", "code_on"]) await type(head.page, `k-${check}`, day(-10));
  await expect(head.page.locator("#k-league_on"), "England's check isn't asked for here").toHaveCount(0);
  await type(head.page, "k-card", day(-1)); await press(head.page, "Save");
  await said(head.page, "Missing: ID card renewal");
  await head.page.getByRole("listitem").filter({ hasText: "Test scouta" }).getByRole("button", { name: "Record checks" }).click();
  await type(head.page, "k-card", day(200)); await press(head.page, "Save");
  await expect(head.page.getByRole("listitem").filter({ hasText: "Test scouta" }).getByText("Can scout", { exact: true })).toBeVisible();
  // The other from the phone. Nobody signs off their own, or a check that hasn't happened.
  const other = (await sees("chief", "scots", "scouts")).sections.flatMap((s: any) => s.rows).find((r: any) => r.title === "Test scoutb");
  const form = other.buttons[0].form, checks = { talent: "level1", background_on: day(-9), references_on: day(-9), wellbeing_on: day(-9), code_on: day(-9), card: day(100) };
  expect((await does("chief", "scots", form.action, { ...checks, background_on: day(9), ...form.fixed })).status).toBe(400);
  expect((await does("chief", "scots", form.action, { ...checks, ...form.fixed })).status).toBe(200);
  expect((await does("scoutb", "scots", form.action, { ...checks, ...form.fixed })).status).toBeGreaterThanOrEqual(400);
  expect([...scout.problems, ...head.problems]).toEqual([]);
});

test("a scout adds a player and a report, and a second scout is sent without seeing it", async ({ browser }) => {
  const one = await as(browser, "scouta", PHONE);
  await recruitment(one.page, "scots");
  await press(one.page, "Add a player");
  await expect(one.page.locator("#p-age option", { hasText: "Under 9" })).toHaveCount(0);
  await type(one.page, "p-name", "Sam Found"); await pick(one.page, "p-age", "U13"); await type(one.page, "p-position", "Winger"); await type(one.page, "p-club", "Mill Boys"); await pick(one.page, "p-registered", "grassroots");
  await one.page.getByRole("dialog").getByRole("button", { name: "Add player" }).click();
  await expect(one.page.getByRole("dialog")).toHaveCount(0);
  await open(one.page, "Sam Found");
  await expect(one.page.getByText("Before a trial")).toHaveCount(0);
  await type(one.page, "r-minutes", "60"); await pick(one.page, "r-on_ball", "often"); await pick(one.page, "r-decisions", "sometimes"); await type(one.page, "r-body", "Beat three players and passed.");
  await press(one.page, "Save report");
  await expect(one.page.getByText("Beat three players and passed.")).toHaveCount(1);
  await expect(one.page.locator("#r-body")).toHaveValue("");
  expect(await direct("scoutb", "academy_prospects?select=id").then((r) => r.body)).toEqual([]);

  const head = await as(browser, "chief");
  await recruitment(head.page, "scots", "Visits");
  const plan = async (kind: string, when: string, time: string, host: string, watch = false) => {
    await press(head.page, "Plan a visit");
    await head.page.locator("#v-scout").selectOption({ label: "Test scoutb" }); await pick(head.page, "v-kind", kind); await type(head.page, "v-day", when); await type(head.page, "v-time", time); await type(head.page, "v-host", host); await type(head.page, "v-opponent", "Rovers");
    if (watch) await head.page.getByRole("checkbox", { name: /Sam Found/ }).check();
    await press(head.page, "Plan it"); await expect(head.page.getByRole("dialog")).toHaveCount(0);
  };
  const visit = (host: string) => head.page.getByRole("listitem").filter({ hasText: host });
  await plan("academy_match", day(10), "14:00", "Notice Academy");
  await expect(visit("Notice Academy").getByText(/^Tell them by/)).toBeVisible();
  await visit("Notice Academy").getByRole("button", { name: "Notice to the host club" }).click();
  await expect(head.page.locator("#letter")).toHaveValue(/Test scoutb will be there for Scout City Academy/); await shut(head.page);
  await visit("Notice Academy").getByRole("button", { name: "Host told now" }).click();
  await expect(visit("Notice Academy").getByText("Host told", { exact: true })).toBeVisible();
  await plan("academy_match", day(1), "14:00", "Late Academy");
  await expect(visit("Late Academy").getByText("Too late to give notice")).toBeVisible();
  await visit("Late Academy").getByRole("button", { name: "Host told now" }).click();
  await expect(visit("Late Academy").getByText("Told late: go only if they agree")).toBeVisible();
  await visit("Late Academy").getByRole("button", { name: "Host agreed" }).click();
  await expect(visit("Late Academy").getByText("Host agreed", { exact: true })).toBeVisible();
  await plan("club_training", day(5), "18:00", "Training FC");
  await expect(visit("Training FC").getByText("Needs their agreement first")).toBeVisible();
  await plan("club_match", day(-1), "10:00", "Mill Boys", true);
  await expect(visit("Mill Boys").getByText("No notice needed")).toBeVisible();

  const two = await as(browser, "scoutb");
  await recruitment(two.page, "scots");
  await open(two.page, "Sam Found");
  await expect(two.page.getByText("None yet.")).toBeVisible(); await expect(two.page.getByText("Beat three players")).toHaveCount(0);
  await pick(two.page, "r-on_ball", "rarely"); await pick(two.page, "r-advice", "trial"); await type(two.page, "r-body", "Quiet game on the left."); await press(two.page, "Save report");
  await expect(two.page.locator("#r-body")).toHaveValue(""); await shut(two.page);
  await press(two.page, "Visits");
  await two.page.getByRole("listitem").filter({ hasText: "Mill Boys" }).getByRole("button", { name: "Write it up" }).click();
  await type(two.page, "w-summary", "Friendly hosts."); await press(two.page, "Done");
  await said(two.page, "Friendly hosts.");
  await expect(two.page.getByRole("button", { name: /Remove/ })).toHaveCount(0);
  expect(JSON.stringify(await sees("scoutb", "scots", "prospect", await prospectId("scoutb", "scots", "Sam Found")))).not.toContain("Beat three");
  expect([...one.problems, ...head.problems, ...two.problems]).toEqual([]);
});

test("a trial in Scotland: the club first, then the parents, five matches, and feedback at the end", async ({ browser }) => {
  const { page, problems } = await as(browser, "chief");
  await recruitment(page, "scots");
  await open(page, "Sam Found");
  await said(page, "Write to their club before you speak to anyone else.");
  await expect(page.getByText("Talk about this")).toHaveCount(1);
  await expect(page.locator("#d-stage option", { hasText: "On trial" })).toHaveCount(0);
  // The database refuses a word with the parents before the club agrees, and the screen says why.
  await page.getByRole("checkbox", { name: "Parents agreed to the trial" }).click();
  await said(page, "Not saved"); await expect(page.getByRole("checkbox", { name: "Parents agreed to the trial" })).not.toBeChecked();
  await press(page, "Letter to their club"); await expect(page.locator("#letter")).toHaveValue(/Hello Mill Boys,[\s\S]*Sam Found[\s\S]*written permission/); await close(page);
  await type(page, "c-asked", day(-3)); await type(page, "c-agreedOn", day(-1)); await type(page, "c-by", "Mill Secretary"); await type(page, "c-told", day(0));
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await said(page, "Speak to their parents or carers.");
  for (const name of ["Not registered or pre-registered with another academy", "Parents agreed to the trial", "Medical details and emergency contact received", "Parents told how the decision will be made"]) { await page.getByRole("checkbox", { name }).click(); await expect(page.getByRole("checkbox", { name })).toBeChecked(); }
  await said(page, "Ready for a trial.");
  await pick(page, "d-stage", "trial");
  const save = page.getByRole("button", { name: "Save", exact: true }).last();
  await expect(save, "a trial has a named person").toBeDisabled();
  await type(page, "d-contact", "Test chief"); await type(page, "d-ends", day(30)); await save.click();
  await said(page, "Trial matches: 0 of 5. Training: 0");
  for (let n = 1; n <= 5; n++) { await type(page, "t-opponent", `Side ${n}`); await press(page, "Add this day"); await said(page, `Trial matches: ${n} of 5. Training: 0`); }
  await said(page, "Every trial match is used. Decide before they play again.");
  await expect(page.locator("#t-kind option", { hasText: "Match" })).toHaveCount(0);
  await press(page, "Add this day"); await said(page, "Trial matches: 5 of 5. Training: 1");
  const sam = await prospectId("chief", "scots", "Sam Found");
  expect((await does("chief", "scots", "add_trial_match", { id: sam, kind: "match", day: day(0) })).status, "nor a sixth from the phone").toBe(400);
  await pick(page, "d-stage", "not_now");
  await expect(save, "no ending without feedback").toBeDisabled();
  await type(page, "d-feedback", "Lovely first touch. Work on looking up."); await type(page, "d-given", day(0)); await type(page, "d-again", day(120));
  await press(page, "Feedback after a trial"); await expect(page.locator("#letter")).toHaveValue(/Dear Sam Found and family,[\s\S]*Lovely first touch/); await close(page);
  await save.click();
  await said(page, /Look again on/);
  await expect.poll(async () => (await direct("chief", `academy_prospects?select=stage&id=eq.${sam}`)).body[0].stage, "saved, before the phone changes it").toBe("not_now");
  expect(problems.filter((p) => !/^4\d\d PATCH .*academy_prospects/.test(p))).toEqual([]);
  expect((await does("chief", "scots", "change_prospect", { id: sam, stage: "trial", ends: day(20), contact: "Me" })).status, "Scotland allows another go").toBe(200);
  expect((await does("chief", "scots", "change_prospect", { id: sam, stage: "watching" })).status, "which needs feedback of its own").toBe(400);
  expect((await does("chief", "scots", "change_prospect", { id: sam, stage: "signed" })).status).toBe(200);
});

test("another academy's player is left alone, and young children are named only with a parent's yes", async ({ browser }) => {
  await ok("chief", "POST", "academy-app", { academyId: kept.get("scots"), today: day(0), action: "add_prospect", answers: { name: "Other Academy", age: "U14", registered: "academy", found: "staff" } });
  const { page, problems } = await as(browser, "chief");
  await recruitment(page, "scots"); await open(page, "Other Academy");
  await said(page, "Nobody may contact this player or their family while they are registered there.");
  await expect(page.getByRole("button", { name: /^Letter/ })).toHaveCount(0); await shut(page);
  const other = await prospectId("chief", "scots", "Other Academy");
  expect((await does("chief", "scots", "prospect_check", { id: other, check: "parents_agreed_on", done: "yes" })).status).toBe(400);
  // Early years: off until the assessment is signed and the switch is on.
  expect((await does("chief", "scots", "add_prospect", { name: "Wee One", age: "U8", registered: "none", parents: day(0), found: "open_session" })).status).toBe(400);
  expect((await does("sboss", "scots", "switch_feature", { key: "early_years_enabled", on: "yes" })).status, "no assessment yet").toBe(400);
  await ok("sboss", "POST", "academy-app", { academyId: kept.get("scots"), today: day(0), action: "record_assessment", answers: { by: "Test Officer", on: day(-1) } });
  await ok("sboss", "POST", "academy-app", { academyId: kept.get("scots"), today: day(0), action: "switch_feature", answers: { key: "early_years_enabled", on: "yes" } });
  await recruitment(page, "scots");
  await press(page, "Add a player");
  await type(page, "p-name", "Wee One"); await pick(page, "p-age", "U8"); await pick(page, "p-registered", "grassroots");
  const add = page.getByRole("dialog").getByRole("button", { name: "Add player" });
  await type(page, "p-parents", day(0)); await expect(add, "their club first").toBeDisabled();
  await type(page, "p-agreedOn", day(-1)); await type(page, "p-agreedBy", "Coach"); await add.click(); await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Wee One")).toHaveCount(0);
  await press(page, "Early years"); await open(page, "Wee One");
  await said(page, "No trials or signings at this age."); await expect(page.locator("#r-on_ball")).toHaveCount(0); await expect(page.locator("#d-stage option", { hasText: /trial|Signed/ })).toHaveCount(0);
  await type(page, "r-body", "Laughed a lot and tried the drag back."); await press(page, "Save report"); await expect(page.locator("#r-body")).toHaveValue(""); await shut(page);
  const wee = await prospectId("chief", "scots", "Wee One");
  expect((await does("chief", "scots", "add_report", { id: wee, body: "x", seen: day(0), how: "match", advice: "watch_again", on_ball: "often" })).status, "no marks for a young child").toBe(400);
  // Sessions are counted and never named.
  await press(page, "Add a session"); await type(page, "s-place", "School hall"); await press(page, "Add it"); await expect(page.getByRole("dialog")).toHaveCount(0);
  await press(page, "Say who came"); await type(page, "n-came", "20"); await type(page, "n-late", "21"); await expect(page.getByRole("dialog").getByRole("button", { name: "Save" })).toBeDisabled();
  await type(page, "n-late", "9"); await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await said(page, "20 came, 9 born July to December");
  // Squad needs, and who is being missed.
  await press(page, "Squad needs"); await press(page, "Add a need"); await pick(page, "q-age", "U14"); await type(page, "q-position", "Left back"); await press(page, "Add it");
  await said(page, "Under 14: Left back"); await said(page, "1 followed at this age");
  await press(page, "Filled"); await expect(page.getByRole("button", { name: "Open again" })).toBeVisible();
  for (let n = 0; n < 8; n++) await ok("chief", "POST", "academy-app", { academyId: kept.get("scots"), today: day(0), action: "add_prospect", answers: { name: `Birthday ${n}`, age: "U12", birth: `2015-${n < 6 ? "02" : "11"}-10`, registered: "grassroots", found: "match" } });
  await recruitment(page, "scots", "Who are we missing?");
  await said(page, "6 of the 8 were born in the first half of that year. About half would be even.");
  await expect(page.getByRole("row").filter({ hasText: "January to March" })).toContainText("6");
  // Deleted for good, after asking again.
  await press(page, "Players"); await open(page, "Birthday 0"); await press(page, "Delete this player"); await press(page, "Delete for good"); await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await prospectId("chief", "scots", "Birthday 0")).toBeUndefined();
  expect(problems).toEqual([]);
});

test("nobody outside recruitment can read any of it", async () => {
  for (const who of ["stranger", "coach", "parent", "manager", "head", "scout"]) for (const table of ["academy_prospects", "academy_scout_reports", "academy_trial_matches", "academy_needs", "academy_open_sessions", "academy_scout_visits", "academy_visit_players"]) {
    const r = await direct(who, `${table}?select=*${/needs|sessions|visits$|prospects/.test(table) ? `&academy_id=eq.${kept.get("scots")}` : ""}`);
    expect(JSON.stringify(r.body), `${who} reading ${table}`).not.toMatch(/Sam Found|Beat three|Side 1|Left back|School hall|Mill Boys/);
  }
  expect((await direct("scoutb", `rpc/academy_scout_list`, { method: "POST", body: { p_academy: kept.get("scots") } })).body.map((s: any) => s.person_name)).toEqual(["Test scoutb"]);
  expect((await direct("scouta", "academy_scouts?select=*")).status).toBe(403);
  for (const who of ["stranger", "head"]) expect((await phone(who, "GET", "academy-app", { academyId: kept.get("scots"), today: day(0), screen: "recruitment" })).status).toBe(403);
});

test("England: notice to club and school, the league, travel, eight weeks and one trial a season", async ({ browser }) => {
  await begin("english", "eboss", "England Town", "eppp", "category2", "england", { echief: "head_of_academy", escout: "scout", eofficer: "academy_welfare_officer" });
  const { page, problems } = await as(browser, "echief");
  await recruitment(page, "english", "Scouts");
  await press(page, "Record checks");
  await expect(page.locator("#k-talent option")).toHaveText(["Not started", "Working towards it", "Holds the scouting qualification the league asks for"]);
  await pick(page, "k-talent", "working"); for (const check of ["background_on", "references_on", "wellbeing_on", "code_on", "league_on"]) await type(page, `k-${check}`, day(-10));
  await type(page, "k-card", day(100)); await press(page, "Save"); await said(page, "Missing: scouting qualification");
  await press(page, "Record checks"); await pick(page, "k-talent", "held"); await press(page, "Save"); await expect(page.getByText("Can scout", { exact: true })).toBeVisible();
  await press(page, "Add a player"); await type(page, "p-name", "Eng Lad"); await pick(page, "p-age", "U12"); await type(page, "p-club", "Town Boys"); await pick(page, "p-registered", "grassroots"); await page.getByRole("dialog").getByRole("button", { name: "Add player" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await press(page, "Players"); await open(page, "Eng Lad");
  await said(page, "Speak to the parents, never the child. Their club needs 7 days' written notice before a trial.");
  await press(page, "Letter to their school"); await expect(page.locator("#letter")).toHaveValue(/7 days' written notice[\s\S]*up to 8 weeks/); await close(page);
  await expect(page.getByText("Lives within an hour and a half of the academy")).toBeVisible();
  const boxes = page.getByRole("dialog").getByRole("checkbox"); await expect(boxes).toHaveCount(6);
  for (let n = 0; n < 6; n++) { await boxes.nth(n).click(); await expect(boxes.nth(n)).toBeChecked(); }
  await type(page, "c-asked", day(-3)); await type(page, "c-school", day(-10)); await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await said(page, /Before a trial: Notice runs until/);
  const lad = await prospectId("echief", "english", "Eng Lad");
  expect((await does("echief", "english", "change_prospect", { id: lad, stage: "trial", ends: day(20), contact: "Me" })).status).toBe(400);
  await type(page, "c-asked", day(-7)); await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.locator("#d-stage option", { hasText: "On trial" })).toHaveCount(1);
  await pick(page, "d-stage", "trial"); await type(page, "d-contact", "Test echief");
  const save = page.getByRole("button", { name: "Save", exact: true }).last();
  await type(page, "d-ends", day(56)); await expect(save, "eight weeks at most").toBeDisabled();
  await type(page, "d-ends", day(55)); await save.click();
  await said(page, "Trial matches: 0. Training: 0");
  await type(page, "d-extended", day(0)); await type(page, "d-ends", day(83)); await save.click();
  await expect.poll(async () => (await direct("echief", `academy_prospects?select=trial_ends_on&id=eq.${lad}`)).body[0].trial_ends_on).toBe(day(83));
  for (let n = 1; n <= 6; n++) { await press(page, "Add this day"); await said(page, `Trial matches: ${n}. Training: 0`); }
  await pick(page, "d-stage", "watching"); await type(page, "d-feedback", "Keep going."); await type(page, "d-given", day(0)); await save.click();
  await said(page, /They have had their trial this season/);
  expect((await does("echief", "english", "change_prospect", { id: lad, stage: "trial", ends: day(20), contact: "Me" })).status).toBe(400);
  await shut(page);
  // Notice of a scout is by noon on the last working day, through the league, so there is no letter.
  await press(page, "Visits"); await said(page, "Tell both clubs by noon on the last working day before an academy match, through the league's Football Intelligence Platform.");
  await press(page, "Plan a visit"); await page.locator("#v-scout").selectOption({ label: "Test escout" }); await pick(page, "v-kind", "academy_match"); await type(page, "v-day", "2027-05-04"); await type(page, "v-time", "11:00"); await type(page, "v-host", "After Bank Holiday"); await press(page, "Plan it");
  const visit = page.getByRole("listitem").filter({ hasText: "After Bank Holiday" });
  await expect(visit.getByText(/Tell them by Fri,? 30 Apr,? (at )?12:00/)).toBeVisible(); await expect(visit.getByRole("button", { name: "Notice to the host club" })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("England's levels, standards, birth quarters, playing down and concerns, and no swapping rules part way", async ({ browser }) => {
  const { page, problems } = await as(browser, "echief");
  const at = (area: string) => page.goto(`/academy/${kept.get("english")}/${area}`);
  await at("settings");
  await expect(page.locator("#s-level option")).toHaveCount(5);
  await pick(page, "s-framework", "cas"); await said(page, "Not saved");
  await at("standards"); await said(page, /31 of 31 standards need attention/); await said(page, /Category 2.*2026\/27/);
  await page.getByRole("button", { name: "Add evidence" }).first().click(); await type(page, "e-summary", "Kept in the shared drive"); await type(page, "e-until", day(60)); await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await said(page, /30 of 31 standards need attention/);
  // A squad with a September and an August birthday.
  const { teamId } = await ok("eboss", "POST", "teams", { name: "England U14", ageGroup: "U14", format: "11-a-side" });
  await direct("eboss", `teams?id=eq.${teamId}`, { method: "PATCH", body: { club_id: kept.get("englishClub") } });
  for (const [n, born] of ["2012-09-03", "2012-10-03", "2013-08-20"].entries()) await ok("eboss", "POST", "players", { teamId, name: `Quarter ${n}`, squadNumber: n + 1, dateOfBirth: born, goalkeeper: false, fitness: "green", subscriptionType: "full_squad" });
  await ok("eboss", "POST", "academy-app", { academyId: kept.get("english"), today: day(0), action: "set_squad", answers: { team: teamId, on: "yes" } });
  await at("late"); await said(page, "2 of 3 were born in the first half of the age group's year."); await said(page, "September to November");
  await ok("eboss", "POST", "academy-app", { academyId: kept.get("english"), today: day(0), action: "record_assessment", answers: { by: "Test Officer", on: day(-1) } });
  for (const key of ["growth_enabled", "concerns_enabled"]) await ok("eboss", "POST", "academy-app", { academyId: kept.get("english"), today: day(0), action: "switch_feature", answers: { key, on: "yes" } });
  await at("growth"); await said(page, "We haven't found a rule for England on playing down, so approvals can't be recorded here.");
  // A concern goes to the officer, who is told of the club's own case system and not Scotland's.
  await at("wellbeing"); await type(page, "c-about", "A made-up visitor"); await type(page, "c-body", "A made-up worry in England"); await said(page, /the NSPCC on 0808 800 5000, or the police on 101/);
  await press(page, "Send to the wellbeing officer"); await said(page, "Your concern is with the wellbeing officer.");
  const officer = await as(browser, "eofficer");
  await officer.page.goto(`/academy/${kept.get("english")}/wellbeing`); await expect(officer.page.getByText("Concern 1", { exact: true }), "each academy counts its own").toBeVisible();
  await expect(officer.page.getByText("A made-up worry in England")).toHaveCount(0);
  await press(officer.page, "Open"); await said(officer.page, "A made-up worry in England"); await expect(officer.page.getByLabel("your case system reference")).toBeVisible(); await expect(officer.page.getByText("COMET")).toHaveCount(0);
  // Heading limits follow the club.
  const { id } = await ok("eboss", "POST", "events", { teamId, type: "training", date: day(3), startTime: "18:00", endTime: "19:00", place: "Town Park" });
  const care = await ok("eboss", "POST", "session-care", { eventId: id, headers: 12, warmUp: "plus", warmUpDone: false });
  expect(JSON.stringify(care)).toContain("ten headers each"); expect(JSON.stringify(care.advice)).toContain("more than the 10 headers");
  expect(problems.filter((p) => !/^4\d\d PATCH .*academies/.test(p))).toEqual([]);
});

test("every academy screen opens and every form saves on England's rules", async () => {
  test.setTimeout(600_000);
  const staff = { ecoach: "academy_coach", ephysio: "physio", efood: "nutritionist", eschool: "education_officer", emind: "psychologist", eanalyst: "analyst" };
  for (const [who, role] of Object.entries(staff)) {
    await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD, data: { name: `Test ${who}` } }) });
    expect((await does("eboss", "english", "add_person", { email: email(who), role })).status, who).toBe(200);
  }
  const settings = JSON.stringify(await sees("eboss", "english", "settings"));
  for (const [, key] of settings.matchAll(/"key":"(\w+_enabled)","on":"yes"/g)) await does("eboss", "english", "switch_feature", { key: key!, on: "yes" });
  const { failures, screens, used } = await walkAcademy(kept.get("english"), ["echief", "ecoach", "ephysio", "eofficer", "efood", "eschool", "emind", "eanalyst", "escout"]);
  console.log(`${screens} screens opened, ${used} forms and buttons used`);
  expect(failures.join("\n")).toBe("");
});

test("Wales can have an academy, but recruitment stays shut until its rules are in", async ({ browser }) => {
  await begin("welsh", "wboss", "Wales Vale", "faw", "", "wales", { wchief: "head_of_academy" });
  const { page, problems } = await as(browser, "wchief");
  await page.goto(`/academy/${kept.get("welsh")}/recruitment`);
  await said(page, "Recruitment isn't open for Wales yet.");
  expect((await does("wchief", "welsh", "add_prospect", { name: "Dai", age: "U13", found: "match" })).status).toBe(400);
  expect(JSON.stringify(await sees("wchief", "welsh", "recruitment"))).toContain("isn't open for Wales yet");
  await page.goto(`/academy/${kept.get("welsh")}/standards`); await said(page, /The standards for FAW academies haven't been added yet/);
  expect(problems).toEqual([]);
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
