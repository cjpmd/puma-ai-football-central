import { expect, test, type Page } from "playwright/test";
import { as, day, DESK, direct, kept, ok, PHONE } from "./people";

const pitch = (page: Page) => page.getByRole("group", { name: "The pitch" });
async function put(page: Page, tool: string, x: number, y: number) {
  // A tool stays in hand until another is picked; pressing it again puts it down.
  const button = page.getByRole("toolbar").getByRole("button", { name: tool, exact: true });
  if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
  const box = (await pitch(page).boundingBox())!;
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y);
}
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = (await pitch(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * ((from[0] + to[0]) / 2), box.y + box.height * ((from[1] + to[1]) / 2), { steps: 5 });
  await page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 5 });
  await page.mouse.up();
}
const saved = async (name: string) => (await direct("coach", `drills?name=eq.${encodeURIComponent(name)}&select=*,drill_tag_assignments(drill_tags(name))&order=created_at.desc`)).body;

test("a coach draws a drill, saves it, and finds every part of it again", async ({ browser }) => {
  test.setTimeout(120_000);
  const { page, problems, context } = await as(browser, "coach", DESK);
  await page.goto("/drill-builder");
  await page.getByText("Blank area").click();
  await page.getByLabel("Drill name").fill("E2E Give and go");
  await put(page, "Team A", 0.25, 0.5); await put(page, "Team A", 0.6, 0.3); await put(page, "Ball", 0.28, 0.55); await put(page, "Cone", 0.8, 0.8); await put(page, "Cone", 0.85, 0.2);
  await page.getByRole("button", { name: "Add move" }).click();
  await page.keyboard.press("Escape");
  await drag(page, [0.25, 0.5], [0.45, 0.75]);
  await page.getByLabel("How to play").fill("Pass, then run round the cone.");
  await page.getByLabel(/Coaching points/).fill("First touch\nLook up");
  await page.getByLabel("Minutes").fill("12");
  await page.getByRole("button", { name: "Passing", exact: true }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/training\?view=drills/);
  const [drill] = await saved("E2E Give and go");
  expect(drill).toMatchObject({ duration_minutes: 12, how_to_play: "Pass, then run round the cone.", coach_tips: ["First touch", "Look up"], drill_tag_assignments: [{ drill_tags: { name: "Passing" } }] });
  expect(drill.board.items).toHaveLength(5); expect(drill.board.steps).toHaveLength(1);
  expect(JSON.stringify(drill.board.steps[0]), "the run was drawn").toMatch(/\d/);
  expect(JSON.stringify(drill.equipment)).toMatch(/one/i);
  kept.set({ drill: drill.id });

  // Change it: undo, redo, rename, another subject.
  await page.goto(`/drill-builder?drill=${drill.id}`);
  await expect(page.getByLabel("Drill name")).toHaveValue("E2E Give and go");
  await put(page, "Goal", 0.5, 0.1);
  await page.getByRole("button", { name: "Undo" }).click(); await page.getByRole("button", { name: "Redo" }).click();
  await page.getByRole("button", { name: "Drills", exact: true }).click();
  await page.getByRole("button", { name: "Keep drawing" }).click();
  await page.getByLabel("Drill name").fill("E2E Give and go again");
  await page.getByRole("button", { name: "Passing", exact: true }).click(); await page.getByRole("button", { name: "Finishing", exact: true }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click(); await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/training\?view=drills/);
  const [again] = await saved("E2E Give and go again");
  expect(again.id).toBe(drill.id); expect(again.board.items).toHaveLength(6);
  expect(again.drill_tag_assignments).toEqual([{ drill_tags: { name: "Finishing" } }]);
  expect(problems).toEqual([]);
  await context.close();
});

test("another coach opens it as a copy, and the first one is untouched", async ({ browser }) => {
  const { page, problems, context } = await as(browser, "manager", DESK);
  await page.goto(`/drill-builder?drill=${kept.get("drill")}`);
  // Their own version needs its own name.
  await expect(page.getByLabel("Drill name")).toHaveValue("E2E Give and go again");
  await page.getByRole("button", { name: "Save my copy" }).click();
  await expect(page.locator("#drill-name-help")).toContainText("already in the library");
  await page.getByLabel("Drill name").fill("E2E Give and go, my way");
  await page.getByRole("button", { name: "Save my copy" }).click();
  await expect(page).toHaveURL(/training\?view=drills/);
  expect((await saved("E2E Give and go, my way")).length).toBeGreaterThan(0);
  expect((await saved("E2E Give and go again"))[0].id).toBe(kept.get("drill"));
  expect((await direct("manager", `drills?id=eq.${kept.get("drill")}`, { method: "PATCH", body: { name: "taken over" } })).body, "the database refuses it too").toEqual([]);
  expect(problems).toEqual([]);
  await context.close();
});

test("a ready-made drill is made their own, on a phone", async ({ browser }) => {
  const { page, problems, context } = await as(browser, "coach", PHONE);
  await page.goto("/drill-builder");
  await page.locator("main button, button").filter({ hasText: /min/ }).first().click();
  // The drawing has the whole screen; saving under the ready-made drill's name opens the words, to give it another.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Drill name")).not.toHaveValue("");
  await expect(page.locator("#drill-name-help")).toContainText("already in the library");
  await page.getByLabel("Drill name").fill("E2E Starter");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/training\?view=drills/);
  const [drill] = await saved("E2E Starter");
  expect(drill.board.items.length).toBeGreaterThan(3); expect(drill.how_to_play).toBeTruthy();
  expect(problems).toEqual([]);
  await context.close();
});

test("a drill is drawn inside a session plan, saved with it, and reaches the phone app", async ({ browser }) => {
  test.setTimeout(150_000);
  const { id } = await ok("coach", "POST", "events", { teamId: kept.get("team"), type: "training", date: day(3), startTime: "18:00", place: "E2E drawn", invite: { kind: "everyone" } });
  const { page, problems, context } = await as(browser, "coach", DESK);
  await page.goto(`/calendar?eventId=${id}`);
  await page.getByRole("tab", { name: "Training Plan" }).click();
  await page.getByRole("button", { name: /Draw a drill/ }).click();
  await page.getByText("Blank area").click();
  await page.getByLabel("Drill name").fill("E2E In the plan");
  await put(page, "Team B", 0.4, 0.4); await put(page, "Pole", 0.7, 0.7);
  await page.getByRole("dialog").getByRole("button", { name: /save|add to/i }).first().click();
  await expect(page.getByText("E2E In the plan").first()).toBeVisible();
  await page.getByRole("button", { name: /^save/i }).first().click();
  await expect.poll(async () => JSON.stringify((await ok("coach", "GET", "session-plan", { eventId: id })))).toContain("E2E In the plan");
  const [drill] = await saved("E2E In the plan");
  const seen = (await ok("coach", "GET", "drills")).drills.find((one: any) => one.id === drill.id);
  expect(JSON.stringify(seen), "the phone app is given the drawing").toMatch(/items/);
  expect(problems).toEqual([]);
  await context.close();
});
