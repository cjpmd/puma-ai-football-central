import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { WAYS } from "@/lib/starting";
import { READY } from "@/lib/tactics";
import page from "@/site/front-page.html?raw";

const inPublic = (path: string) => existsSync(join(process.cwd(), "public", path));

describe("Front page", () => {
  it("has every video, poster and picture it names", () => {
    const reel = [...page.matchAll(/\["(\w+)","[^"]+","[^"]+"\]/g)].map((m) => m[1]).filter((name) => inPublic(`site/${name}.jpg`));
    expect(reel).toEqual(["families", "matchday", "tactics", "players", "training", "drills", "academies"]);
    for (const name of reel) expect(inPublic(`site/origin-sports-${name}.mp4`)).toBe(true);
    expect(inPublic("site/share.jpg")).toBe(true);
    for (const [, path] of page.matchAll(/href="\/([\w./-]+\.(?:png|svg|webmanifest))"/g)) expect(inPublic(path ?? ""), path).toBe(true);
  });

  it("links into this site, whatever its address", () => {
    expect(page).toContain('signIn: "/auth"');
    expect(page).toContain('signUp: "/auth?view=sign-up"');
    // Every button's link is named, and what someone pressed is carried into sign-up.
    for (const [, go] of page.matchAll(/data-go="(\w+)"/g)) expect(page).toMatch(new RegExp(`\\n  ${go}: "/`));
    for (const way of WAYS) expect(page).toContain(`"/auth?view=sign-up&start=${way}"`);
    expect(page).toContain('deleteAccount: "/delete-account"');
  });

  it("shows the ready-made tactics the app has", () => {
    expect(READY).toHaveLength(15);
    expect(READY.filter((one) => one.only === "9-a-side")).toHaveLength(6);
    expect(page).toContain("Fifteen to start from");
    // Out of step? Run `bun scripts/gen-front-page.ts`.
    const drawing = page.slice(page.indexOf("/* app drawing: start */"), page.indexOf("/* app drawing: end */"));
    for (const one of READY) for (const words of [one.name, one.message, ...Object.values(one.jobs)]) expect(drawing, one.name).toContain(words);
  });

  it("doesn't speak as if every club were in Scotland", () => {
    expect(page).not.toMatch(/past Scottish FA|Built around Club Academy Scotland|stay in COMET/);
  });
});
