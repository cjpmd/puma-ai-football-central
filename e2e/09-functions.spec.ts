import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { expect, test } from "playwright/test";
import { as, day, DESK, direct, email, kept, ok, PHONE } from "./people";

// The real server functions run beside the copy, with every outside service faked: what they would have sent is written here.
const OUTBOX = "/tmp/outbox.jsonl", MODE = "/tmp/fake-mode";
const outbox = (): { url: string; headers: Record<string, string>; body: any }[] => (existsSync(OUTBOX) ? readFileSync(OUTBOX, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const call = async (who: string, name: string, body: unknown = {}) => { rmSync(OUTBOX, { force: true }); const r = await direct(who, name, { method: "POST", body, base: "http://localhost:54321/functions/v1/" }); return { ...r, sent: outbox() }; };
test.beforeAll(() => { test.skip(!existsSync("/tmp/service.key"), "The server functions are not running beside this copy"); });
test.afterEach(() => rmSync(MODE, { force: true }));

test("an alert reaches the team's phones and browsers, and nobody else's", async () => {
  const eventId = kept.get("match"), coach = kept.get("coachId");
  const parent = (await direct("parent", "user_players?select=user_id&limit=1")).body[0].user_id;
  const stranger = (await direct("stranger", "profiles?select=id&limit=1")).body[0].id;
  const phone = (who: string, user_id: string, token: string, platform: string, app_id: string | null) => direct(who, "device_tokens?on_conflict=user_id,token", { method: "POST", body: { user_id, token, platform, app_id }, prefer: "resolution=merge-duplicates" });
  for (const r of [await phone("parent", parent, "ios-1", "ios", "com.origin.app"), await phone("parent", parent, "bad-ios", "ios", "com.origin.app"), await phone("coach", coach, "droid-1", "android", "com.origin.app"), await phone("stranger", stranger, "ios-stranger", "ios", null)]) expect(r.status, r.text).toBeLessThan(300);

  const asked = await call("coach", "send-push-notification", { eventId, title: "Training", body: "Can you make it?", userIds: [parent, coach, stranger], askReply: true });
  expect(asked.status, asked.text).toBe(200);
  const apple = asked.sent.filter((one) => one.url.includes("push.apple.com")), google = asked.sent.filter((one) => one.url.includes("messages:send"));
  expect(apple.map((one) => one.url).join()).toContain("ios-1");
  expect(asked.sent.map((one) => one.url).join(), "a stranger was alerted").not.toContain("ios-stranger");
  expect(apple[0]!.body).toMatchObject({ aps: { alert: { title: "Training", body: "Can you make it?" }, category: "reply" }, eventId });
  expect(google[0]!.body.message.data).toMatchObject({ title: "Training", message: "Can you make it?", categoryId: "reply" });
  expect(new Set(apple.filter((one) => one.url.includes("bad-ios")).map((one) => new URL(one.url).host)).size, "an unknown phone is tried on Apple's other service").toBe(2);
  const logs = (await direct("parent", "notification_logs?select=status,method,notification_type&order=created_at.desc&limit=2")).body;
  expect(logs.map((row: any) => row.status).sort(), "each try is written down").toEqual(["failed", "sent"]);

  expect((await call("coach", "send-push-notification", { eventId, title: "Soon", body: "x", userIds: [parent], reminder: true })).sent, "the phone app sets its own reminders").toEqual([]);
  for (const who of ["parent", "stranger"]) {
    const refused = await call(who, "send-push-notification", { eventId, title: "x", body: "x", userIds: [coach] });
    expect(refused.status, who).toBe(403); expect(refused.sent).toEqual([]);
  }
  expect((await call("parent", "send-push-notification", { title: "x", body: "x", userIds: [coach] })).status, "only yourself without an event").toBe(403);
  expect((await call("coach", "send-push-notification", { tripId: kept.get("trip"), tripAlert: "changed", title: "mine", body: "mine" })).sent.filter((one) => one.url.includes("ios-1"))[0]?.body.aps.alert.title, "a trip's words are decided by us").toMatch(/^Trip changed/);
  writeFileSync(MODE, "down");
  expect((await call("coach", "send-push-notification", { eventId, title: "x", body: "x", userIds: [parent] })).body, "said honestly when nothing got out").toMatchObject({ sent: 0 });
});

test("the weather shown is for the event's own time, and never today's for another day", async () => {
  const at = (days: number) => new Date(Date.now() + days * 86400_000).toISOString();
  const soon = await call("parent", "weather-data", { lat: 56.4, lng: -2.9, eventDate: at(2) });
  expect(soon.status).toBe(200); expect(Math.abs(soon.body.temp - 15)).toBeLessThanOrEqual(1);
  for (const days of [12, -40]) expect((await call("parent", "weather-data", { lat: 56.4, lng: -2.9, eventDate: at(days) })).body.temp, `${days} days away`).toBeUndefined();
  writeFileSync(MODE, "down");
  expect((await call("parent", "weather-data", { lat: 56.4, lng: -2.9, eventDate: at(1) })).status).toBe(400);
});

test("the AI builders use the team's own drills and squad, for its staff only, without surnames", async () => {
  const teamId = kept.get("team"), eventId = kept.get("match");
  const drill = (await direct("coach", "drills?select=id,name&team_id=not.is.null&limit=1")).body[0] ?? (await direct("coach", "drills", { method: "POST", body: { name: "E2E rondo", created_by: kept.get("coachId"), team_id: teamId } })).body[0];
  const session = await call("coach", "ai-training-builder", { teamId, prompt: "passing", preferences: {} });
  expect(session.status, session.text).toBe(200);
  expect(session.sent[0]!.body.messages[0].content, "the drill library reaches the AI").toContain(drill.id);
  expect(session.body.drills.every((one: any) => one.drillId === "custom")).toBe(true);
  const line = await call("coach", "ai-team-builder", { teamId, eventId, prompt: "even minutes", gameFormat: "11-a-side", gameDuration: 60, squadPlayerIds: [] });
  expect(line.status, line.text).toBe(200);
  expect(line.body.periods[0].positions.length).toBeGreaterThan(5);
  const names = (await direct("coach", "players?select=name&order=name")).body.map((row: any) => row.name.split(" ").slice(1).join(" ")).filter((name: string) => name.length > 2);
  for (const surname of names) expect(line.sent[0]!.body.messages[0].content).not.toContain(surname);
  for (const who of ["parent", "stranger"]) for (const name of ["ai-team-builder", "ai-training-builder"]) {
    const refused = await call(who, name, { teamId, eventId, prompt: "x" });
    expect(refused.status, `${who} ${name}`).toBe(403); expect(refused.sent).toEqual([]);
  }
  writeFileSync(MODE, "429"); expect((await call("coach", "ai-training-builder", { teamId, prompt: "x" })).status).toBe(429);
  writeFileSync(MODE, "down"); expect((await call("coach", "ai-team-builder", { teamId, eventId, prompt: "x" })).status).toBe(500);
});

test("maps, videos and the yearly tidy-up answer only who they should", async () => {
  expect((await call("parent", "mapbox-config")).body.token).toBe("pk.fake");
  expect((await call("parent", "google-maps-config")).body.scriptUrl).toContain("maps.googleapis.com");
  // Only the video of one of the library's own drills: not any file, and not one a coach wrote on a drill of theirs.
  const mine = (await direct("coach", "drills", { method: "POST", body: { name: "E2E borrowed video", created_by: kept.get("coachId") } })).body[0];
  await direct("coach", "drill_media", { method: "POST", body: { drill_id: mine.id, file_name: "x.mp4", file_type: "video/mp4", file_url: "warm up/rondo (1).mp4" } });
  for (const who of ["coach", "stranger"]) expect((await call(who, "drill-video-url", { file_path: "warm up/rondo (1).mp4" })).status, who).toBe(404);
  for (const who of ["coach", "stranger"]) expect((await call(who, "sync-performance-summary")).status, who).toBe(403);
  for (const name of ["import-gps", "test-welfare-rls", "send-availability-notification", "notification-rsvp-handler"]) expect((await call("stranger", name, { user_email: email("coach") })).status, name).toBe(410);
  for (const name of ["send-push-notification", "ai-team-builder", "drill-video-url"]) expect((await fetch(`http://localhost:54321/functions/v1/${name}`, { method: "POST", body: "{}" })).status, name).toBe(401);
});

test("an alert opens its event, whichever month it is in", async ({ browser }) => {
  test.setTimeout(150_000);
  for (const days of [45, 2]) {
    const { id } = await ok("coach", "POST", "events", { teamId: kept.get("team"), type: "training", date: day(days), startTime: "18:00", place: `E2E alert ${days}`, invite: { kind: "everyone" } });
    for (const size of [PHONE, DESK]) {
      const { page, problems, context } = await as(browser, "parent", size);
      await page.goto(`/calendar?event=${id}`);
      await expect(page.getByText(`E2E alert ${days}`).first(), `${days} days ahead`).toBeVisible();
      expect(problems).toEqual([]);
      await context.close();
    }
  }
});
