import { expect, test } from "playwright/test";
import { as, DESK, email, kept, ok, PASSWORD, phone, PHONE, signUp, watch } from "./people";

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });

const REST = "http://localhost:54321/rest/v1/";
async function direct(who: string | null, path: string, method = "GET", body?: unknown) {
  const headers: Record<string, string> = { "content-type": "application/json", prefer: "return=representation" };
  if (who) headers.authorization = `Bearer ${(await (await fetch("http://localhost:54321/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email(who), password: PASSWORD }) })).json()).access_token}`;
  const r = await fetch(REST + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: r.status, rows: await r.json().catch(() => null) };
}
const codeOf = (link: string) => new URL(link).searchParams.get("invitation")!;
const invite = (by: string, input: Record<string, unknown>) => ok(by, "POST", "invite", { name: "Test Invited", ...input });

test("a manager invites a coach on the website, who makes an account from the link and is on the staff", async ({ browser }) => {
  const { page, problems } = await as(browser, "manager");
  await page.goto("/staff");
  await page.getByRole("button", { name: "Invite staff by email" }).click();
  await page.getByLabel("Invite as").selectOption({ label: "Assistant manager" });
  await page.getByLabel("Their name").fill("Test Assistant"); await page.getByLabel("Their email").fill(email("assistant"));
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByText("Invitation sent")).toBeVisible();
  const link = await page.locator("p.select-all").innerText();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByLabel("Invitations waiting for an answer").getByText(email("assistant"))).toBeVisible();
  expect(problems).toEqual([]);

  const guest = await (await browser.newContext(PHONE)).newPage(); const theirs = watch(guest);
  await guest.goto(link);
  await expect(guest.getByText("Join E2E U14")).toBeVisible();
  await expect(guest.getByLabel("Email", { exact: true })).toHaveValue(email("assistant"));
  await expect(guest.getByLabel("Your name")).toHaveValue("Test Assistant");
  await guest.locator("input[type=password]").fill(PASSWORD);
  await guest.getByRole("button", { name: "Create account" }).click();
  await expect(guest).toHaveURL(/dashboard/);
  expect(theirs).toEqual([]);
  const staff = JSON.stringify(await ok("manager", "GET", "staff", { teamId: kept.get("team") }));
  expect(staff).toContain("Test Assistant");
  await ok("assistant", "GET", "squad", { teamId: kept.get("team") });

  // The same link again.
  const late = await (await browser.newContext(DESK)).newPage(); await late.goto(link);
  await expect(late.getByText("This invitation has already been used.")).toBeVisible();
});

test("someone who already has an account signs in and accepts for a second child", async ({ browser }) => {
  const { link, sent } = await invite("coach", { role: "parent", email: email("parent"), playerId: kept.get("player2") });
  expect(sent).toBe(true);
  const page = await (await browser.newContext(PHONE)).newPage(); const problems = watch(page);
  await page.goto(link);
  await expect(page.getByText(/parent or guardian of/)).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email("parent"));
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.locator("button[type=submit]").click();
  await page.getByRole("button", { name: "Accept and join" }).click();
  await expect(page).toHaveURL(/dashboard/);
  expect(problems).toEqual([]);
  await ok("parent", "GET", `players/${kept.get("player2")}`);
});

test("signed in as someone else, the invitation says whose it is and won't be taken", async ({ browser }) => {
  const { link } = await invite("coach", { role: "parent", email: email("nobody"), playerId: kept.get("player3") });
  const { page } = await as(browser, "stranger");
  await page.goto(link);
  await expect(page.getByText("This invitation is for")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept and join" })).toHaveCount(0);
  const taken = await direct("stranger", "rpc/accept_invitation", "POST", { p_code: codeOf(link) });
  expect(taken.rows.message).toBe("other_email");
  expect((await phone("stranger", "GET", `players/${kept.get("player3")}`)).status).toBeGreaterThanOrEqual(400);
  // Signing up with the invited address isn't enough to find the code.
  await signUp(await (await browser.newContext(DESK)).newPage(), "Test Nobody", "nobody");
  expect((await direct("nobody", "user_invitations?select=*")).rows).toEqual([]);
});

test("a club's admin invites its secretary, from the phone app's request", async ({ browser }) => {
  const { link } = await invite("manager", { role: "club_secretary", email: email("secretary"), clubId: kept.get("club") });
  const page = await (await browser.newContext(DESK)).newPage(); await page.goto(link);
  await expect(page.getByText("Join E2E City")).toBeVisible();
  await page.locator("input[type=password]").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/dashboard|clubs/);
  const setup = await ok("manager", "GET", "club-setup", { clubId: kept.get("club") });
  expect(setup.officials.map((o: any) => o.role)).toContain("secretary");
});

test("nobody invites beyond what they run", async () => {
  const p = kept.get("player1"), teamId = kept.get("team"), clubId = kept.get("club"), to = { name: "X", email: "x@example.com" };
  for (const [who, input] of [
    ["stranger", { role: "team_manager", teamId }], ["stranger", { role: "parent", playerId: p }], ["parent", { role: "parent", playerId: p }], ["parent", { role: "team_coach", teamId }],
    ["coach", { role: "team_manager", teamId }], ["coach", { role: "club_admin", clubId }], ["secretary", { role: "club_admin", clubId }],
  ] as const) expect((await phone(who, "POST", "invite", { ...to, ...input })).status, `${who} invited ${input.role}`).toBe(403);
  // Naming a team they run doesn't help with someone else's player.
  const own = await ok("stranger", "POST", "teams", { name: "E2E Strangers", ageGroup: "U14", format: "11-a-side" });
  expect((await phone("stranger", "POST", "invite", { ...to, role: "parent", playerId: p, teamId: own.teamId })).status).toBe(403);
  // Nor does changing an invitation, or writing one, in the database itself.
  await invite("stranger", { role: "team_coach", email: email("friend"), teamId: own.teamId });
  expect((await direct("stranger", "user_invitations?status=eq.pending", "PATCH", { team_id: teamId })).status).toBeGreaterThanOrEqual(400);
  expect((await direct("stranger", "user_invitations", "POST", { ...to, role: "team_manager", team_id: teamId })).status).toBeGreaterThanOrEqual(400);
  expect((await direct(null, "user_invitations?select=*")).status).toBeGreaterThanOrEqual(400);
  // A coach reads families' invitations, not those for managers.
  await invite("manager", { role: "team_manager", email: email("boss"), teamId });
  const roles = (await direct("coach", "user_invitations?select=role")).rows.map((r: any) => r.role);
  expect(roles).toContain("parent"); expect(roles).not.toContain("team_manager");
});

test("an invitation ends when it is cancelled or whoever sent it leaves the team", async () => {
  const teamId = kept.get("team");
  const one = await invite("manager", { role: "team_coach", email: email("late"), teamId });
  const again = await invite("manager", { role: "team_coach", email: email("late"), teamId });
  expect(again.link).toBe(one.link);
  const row = (await direct("manager", `user_invitations?select=id&email=eq.${email("late")}`)).rows;
  expect(row).toHaveLength(1);
  await direct("manager", `user_invitations?id=eq.${row[0].id}`, "DELETE");
  expect((await direct(null, "rpc/find_invitation", "POST", { p_code: codeOf(one.link) })).rows).toEqual([]);
  const two = await invite("assistant", { role: "parent", email: email("orphan"), playerId: kept.get("player4") });
  const staff = await ok("manager", "GET", "staff", { teamId });
  await ok("manager", "POST", "staff", { teamId, change: { kind: "remove", userId: staff.staff.find((s: any) => s.name === "Test Assistant").userId } });
  const [now] = (await direct(null, "rpc/find_invitation", "POST", { p_code: codeOf(two.link) })).rows;
  expect(now).toMatchObject({ state: "closed", email: null, player_name: null });
});

test("drill tags are for signed-in people", async () => {
  for (const table of ["drill_tags", "drill_tag_assignments"]) expect((await direct(null, `${table}?select=*`)).status).toBeGreaterThanOrEqual(400);
  expect((await direct("coach", "drill_tags?select=id")).rows.length).toBeGreaterThan(0);
});
