import { expect, test } from "playwright/test";
import { day, email, kept, ok, phone, signUp, PHONE, watch } from "./people";

// The phone app's own requests, in the order a season uses them.
const T = () => kept.get("team");
const names = ["Ally Test", "Ben Test", "Cal Test", "Dan Test", "Ed Test", "Finn Test", "Gus Test", "Hal Test", "Ian Test", "Jay Test", "Kit Test", "Lee Test"];
const player = (n: number) => kept.get(`player${n}`);

test("players are added, changed, and seen in the squad", async () => {
  for (const [i, name] of names.entries()) {
    const { id } = await ok("coach", "POST", "players", { teamId: T(), name, squadNumber: i + 1, dateOfBirth: `2012-${String((i % 12) + 1).padStart(2, "0")}-15`, goalkeeper: i === 0, fitness: "green", subscriptionType: "full_squad", ...(i === 1 ? { medicalConditions: "Asthma", medicalTreatment: "Blue inhaler" } : {}) });
    kept.set({ [`player${i + 1}`]: id });
  }
  await ok("coach", "POST", "players", { id: player(2), teamId: T(), name: "Ben Test", squadNumber: 22, dateOfBirth: "2012-02-15", goalkeeper: false, fitness: "amber", subscriptionType: "full_squad", nameOnShirt: "BEN", medicalConditions: "Asthma", medicalTreatment: "Blue inhaler" });
  const squad = await ok("coach", "GET", "squad", { teamId: T() });
  expect(JSON.stringify(squad)).toContain(player(12));
  const medical = JSON.stringify(await ok("coach", "GET", "players", { teamId: T() }));
  expect(medical).toContain("Asthma");
});

test("a parent and a player join with the child's own codes, on a phone", async ({ browser }) => {
  const one = await ok("coach", "GET", `players/${player(1)}`);
  const codes = JSON.stringify(one);
  const parentCode = /"parent\w*":\s*(?:\{"code":)?"([A-Z0-9-]{4,})"/i.exec(codes)?.[1];
  expect(parentCode, codes.slice(0, 1500)).toBeTruthy();
  const page = await (await browser.newContext(PHONE)).newPage(); const problems = watch(page);
  await signUp(page, "Test Parent", "parent");
  await page.goto("/welcome?start=join");
  await page.locator("form input").first().fill(parentCode!.toLowerCase());
  await page.locator("form button[type=submit]").click();
  await expect(page.getByRole("heading", { name: "Ally" })).toBeVisible();
  await page.getByRole("button", { name: "Yes, join the team" }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole('button', { name: /Test A/ })).toBeVisible();
  expect(problems).toEqual([]);
});

test("a match: invited, answered, picked, played, reported", async () => {
  const { id } = await ok("coach", "POST", "events", { teamId: T(), type: "fixture", opponent: "E2E Rovers", date: day(0), startTime: "10:30", meetTime: "09:45", place: "Test Park", home: true, invite: { kind: "everyone" } });
  kept.set({ match: id });
  await ok("parent", "POST", "availability", { eventId: id, playerId: player(1), going: true });
  await ok("coach", "POST", "availability", { eventId: id, going: true });
  const seen = await ok("coach", "GET", `fixtures/${id}`);
  expect(JSON.stringify(seen)).toContain("E2E Rovers");
  const pick = await ok("coach", "GET", "selection", { eventId: id });
  const starters = names.slice(0, 11).map((_, i) => ({ slot: i, playerId: player(i + 1) }));
  await ok("coach", "POST", "selection", { eventId: id, teams: [{ number: 1, categoryId: null, captainId: player(3), periods: [{ number: 1, formation: (pick.formations?.[0]?.id ?? pick.formations?.[0]?.name ?? pick.formations?.[0]) || "4-4-2", minutes: 35, starters, substitutes: [player(12)] }] }] });
  await ok("coach", "POST", "match-timer", { eventId: id, action: "start" });
  await ok("coach", "POST", "match", { eventId: id, playerId: player(5), type: "goal", minute: 12, period: 1 });
  await ok("coach", "POST", "match", { eventId: id, playerId: player(5), type: "substitution", minute: 20, period: 1, playerOnId: player(12) });
  const match = await ok("coach", "GET", "match", { eventId: id });
  expect(JSON.stringify(match)).toContain("goal");
  await ok("coach", "POST", "match-timer", { eventId: id, action: "pause" });
  await ok("coach", "POST", "match-report", { eventId: id, teams: [{ number: 1, scored: 2, conceded: 1, playerOfMatchId: player(5) }], coachNotes: "Good pressing", staffNotes: "Staff only words" });
  const family = JSON.stringify(await ok("parent", "GET", `fixtures/${id}`));
  expect(family).not.toContain("Staff only words");
});

test("training: planned with drills, heading and a warm-up", async () => {
  const { id } = await ok("coach", "POST", "events", { teamId: T(), type: "training", date: day(2), startTime: "18:00", endTime: "19:30", place: "Test Park", repeat: { pattern: "weekly", occurrences: 3 } });
  kept.set({ training: id });
  await ok("coach", "POST", "session-plan", { eventId: id, objectives: "Pressing", intensity: "medium", drills: [{ drillId: null, name: "Rondo", minutes: 15, notes: "5v2" }] });
  expect(JSON.stringify(await ok("coach", "GET", "session-plan", { eventId: id }))).toContain("Rondo");
  await ok("coach", "POST", "session-care", { eventId: id, headers: 5, warmUp: "plus", warmUpDone: true });
  await ok("coach", "GET", "session-care", { eventId: id });
  await ok("parent", "POST", "availability", { eventId: id, playerId: player(1), going: false });
  await ok("coach", "GET", "calendar", { teamId: T(), from: day(-7), to: day(30) });
  await ok("coach", "GET", "fixtures", { teamId: T() });
  await ok("coach", "GET", "fixtures-past", { teamId: T() });
});

test("a player's development: comment, objective, ratings, plan", async () => {
  for (const change of [
    { kind: "comment", text: "Great week" }, { kind: "objective", title: "Scan before receiving", status: "ongoing" },
    { kind: "attributes", ratings: [{ name: "Pace", value: 7 }] }, { kind: "renewParentCode" }, { kind: "renewPlayerCode" },
  ]) await ok("coach", "POST", "player-development", { playerId: player(1), change });
  const mine = await ok("parent", "GET", `players/${player(1)}`);
  expect(JSON.stringify(mine)).toContain("Great week");
  const plan = await ok("coach", "POST", "training-plans", { playerId: player(1), change: { kind: "plan", title: "Winter plan", startDate: day(0), endDate: day(28), weeklySessions: 2 } });
  const planId = plan.plans[0].id;
  const added = await ok("coach", "POST", "training-plans", { playerId: player(1), change: { kind: "session", planId, title: "Wall passes", minutes: 20, intensity: 3, location: "home", drillIds: [] } });
  await ok("parent", "POST", "training-plans", { playerId: player(1), change: { kind: "done", sessionId: added.plans[0].sessions[0].id, done: true, minutes: 20, effort: 6 } });
  await ok("coach", "POST", "player-card", { playerId: player(1), design: "blueChampions" });
  await ok("coach", "GET", "analytics", { teamId: T() });
});

test("the team's settings, kit, equipment and club", async () => {
  const setup = (change: unknown) => ok("manager", "POST", "team-setup", { teamId: T(), change });
  await setup({ kind: "category", name: "Development", description: "" });
  await setup({ kind: "equipment", name: "Cones", description: "", quantity: 20, condition: "good" });
  const kit = await setup({ kind: "kitItem", name: "Test shirt", category: "clothing", kitType: "playing", sizes: ["S", "M"] });
  const item = kit.kitItems.find((k: any) => k.name === "Test shirt");
  await setup({ kind: "issueKit", itemId: item.id, size: "M", quantity: 1, playerIds: [player(1)], date: day(0) });
  await ok("manager", "GET", "team-settings", { teamId: T() });
  await ok("manager", "POST", "team-settings", { teamId: T(), privacy: [{ key: "show_scores_to_parents", on: true }] });
  const club = await ok("manager", "GET", `clubs/${kept.get("club")}`);
  const linked = await setup({ kind: "linkClub", serialNumber: club.serialNumber });
  expect(linked.club?.id).toBe(kept.get("club"));
});

test("the club's year groups, people, pitches and report", async () => {
  const clubId = kept.get("club");
  const setup = (change: unknown) => ok("manager", "POST", "club-setup", { clubId, change });
  await setup({ kind: "yearGroup", name: "2012s", birthYear: 2012, playingFormat: "11-a-side", playerLimit: 20, description: "" });
  const made = await setup({ kind: "facility", name: "Test Park", description: "", bookableUnits: "hours" });
  expect(made.facilities).toHaveLength(1); expect(made.yearGroups).toHaveLength(1);
  await setup({ kind: "teamYearGroup", teamId: T(), yearGroupId: made.yearGroups[0].id });
  await ok("manager", "POST", "facility-bookings", { facilityId: made.facilities[0].id, from: day(0), change: { kind: "add", date: day(3), startTime: "18:00", endTime: "19:00", teamId: T(), type: "training" } });
  await ok("manager", "GET", "club-report", { clubId });
  await ok("manager", "POST", "clubs", { id: clubId, name: "E2E City", level: "amateur_professional", referenceNumber: "E2E-1" });
});

test("a trip: planned, shared, answered, counted", async () => {
  const { id } = await ok("coach", "POST", "trips", { teamId: T(), plan: { name: "E2E Cup", destination: "Testville", startsOn: day(20), endsOn: day(22), abroad: false, replyBy: day(10), stayName: "Test Hostel", stayAddress: "1 Test St", stayPhone: "01382 000000", officerName: "Test Officer", officerPhone: "01382 000001", homeContactName: "Test Home", homeContactPhone: "01382 000002", kitList: "Boots", info: null } });
  kept.set({ trip: id });
  const act = (change: unknown) => ok("coach", "POST", "trip", { id, act: { kind: "change", change } });
  await act({ kind: "item", id: null, item: { day: day(20), startsAt: "08:00", endsAt: null, kind: "travel", title: "Bus leaves", place: "Test Park", detail: null } });
  await act({ kind: "staff", id: null, staff: { name: "Test Coach", job: "Coach", phone: "01382 000003", firstAider: true } });
  await act({ kind: "players", playerIds: [player(1), player(2)] });
  expect((await phone("parent", "GET", "trip", { id })).status, "a trip that isn't shared is hidden from families").toBeGreaterThanOrEqual(400);
  await act({ kind: "status", status: "shared" });
  await ok("parent", "GET", "trip", { id });
  await ok("parent", "POST", "trip", { id, act: { kind: "reply", reply: { playerId: player(1), going: true, details: { treatmentOk: true, contactOneName: "Test Parent", contactOnePhone: "07000 000000", contactTwoName: null, contactTwoPhone: null, medical: "Peanuts", dietary: null, passportUntil: null } } } });
  expect(JSON.stringify(await ok("coach", "GET", "trip", { id }))).toContain("Peanuts");
  await ok("coach", "POST", "trip", { id, act: { kind: "count", label: "On the bus", present: [player(1)] } });
  await ok("parent", "GET", "trips");
});

test("everything a signed-in person opens first", async () => {
  for (const who of ["manager", "coach", "parent"]) for (const path of ["me", "clubs", "trips", "profile", "academies", "drills", "play-styles", "links"]) await ok(who, "GET", path);
  await ok("parent", "GET", "family", { today: day(0) });
});

test.afterEach(async ({ browser }) => { for (const context of browser.contexts()) await context.close(); });
