import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { accessFrom, areaGroups, areasFor } from "@/lib/academy/rules";
import { WAYS } from "@/lib/starting";
import { READY } from "@/lib/tactics";
import academies from "@/site/academies.html?raw";
import page from "@/site/front-page.html?raw";

const inPublic = (path: string) =>
  existsSync(join(process.cwd(), "public", path));

describe("Front page", () => {
  it("has every video, poster and picture it names", () => {
    const reel = [...page.matchAll(/\["(\w+)","[^"]+","[^"]+"\]/g)]
      .map((m) => m[1])
      .filter((name) => inPublic(`site/${name}.jpg`));
    expect(reel).toEqual([
      "families",
      "matchday",
      "tactics",
      "players",
      "training",
      "drills",
    ]);
    for (const name of reel)
      expect(inPublic(`site/origin-sports-${name}.mp4`)).toBe(true);
    expect(inPublic("site/share.jpg")).toBe(true);
    for (const [, path] of page.matchAll(
      /href="\/([\w./-]+\.(?:png|svg|webmanifest))"/g,
    ))
      expect(inPublic(path ?? ""), path).toBe(true);
  });

  it("links into this site, whatever its address", () => {
    expect(page).toContain('signIn: "/auth"');
    expect(page).toContain('signUp: "/auth?view=sign-up"');
    // Every button's link is named, and what someone pressed is carried into sign-up.
    for (const [, go] of page.matchAll(/data-go="(\w+)"/g))
      expect(page).toMatch(new RegExp(`\\n  ${go}: "/`));
    for (const way of WAYS)
      expect(page).toContain(`"/auth?view=sign-up&start=${way}"`);
    expect(page).toContain('deleteAccount: "/delete-account"');
  });

  it("shows the ready-made tactics the app has", () => {
    expect(READY).toHaveLength(15);
    expect(READY.filter((one) => one.only === "9-a-side")).toHaveLength(6);
    expect(page).toContain("Fifteen to start from");
    // Out of step? Run `bun scripts/gen-front-page.ts`.
    const drawing = page.slice(
      page.indexOf("/* app drawing: start */"),
      page.indexOf("/* app drawing: end */"),
    );
    for (const one of READY)
      for (const words of [one.name, one.message, ...Object.values(one.jobs)])
        expect(drawing, one.name).toContain(words);
  });

  it("doesn't speak as if every club were in Scotland", () => {
    for (const one of [page, academies])
      expect(one).not.toMatch(
        /past Scottish FA|Built around Club Academy Scotland|stay in COMET/,
      );
  });
});

describe("Academies page", () => {
  const roles = ["Coach", "Physio", "Family", "Wellbeing officer"];

  it("is where the front page sends academies", () => {
    expect(page).toContain('href="/academies"');
    expect(page).toContain('id="academies"');
    expect(page).not.toContain("Lines we won't cross");
    for (const [, id] of academies.matchAll(/href="#([\w-]+)"/g))
      expect(academies, id).toContain(`id="${id}"`);
  });

  it("links into this site and names only files that exist", () => {
    for (const [, go] of academies.matchAll(/data-go="(\w+)"/g))
      expect(academies).toMatch(new RegExp(`\\n  ${go}: "`));
    for (const [, path] of academies.matchAll(/(?:src|poster)="\/([\w./-]+)"/g))
      expect(inPublic(path ?? ""), path).toBe(true);
  });

  it("lists every academy area, and shows each person a season", () => {
    for (const group of areaGroups)
      expect(academies).toContain(`["${group.label}", "`);
    const rows = academies.slice(
      academies.indexOf("const ROWS"),
      academies.indexOf("const MONTHS"),
    );
    for (const role of roles)
      expect(rows.split(new RegExp(`[{ ]"?${role}"?: `)).length - 1, role).toBe(
        8,
      );
  });

  it("promises the same about school notes and concerns as the app keeps", () => {
    expect(academies).toMatch(
      /"School notes", \{ Coach: no\(.*Physio: no\(.*Family: no\(/,
    );
    expect(academies).toMatch(
      /"Reported concerns", \{ Coach: no\(.*Physio: no\(.*Family: no\(/,
    );
    const open = (role: string, coaches = false) =>
      areasFor(accessFrom([role], coaches, false));
    expect(open("academy_coach", true)).not.toContain("injuries");
    expect(open("physio")).not.toContain("school");
  });
});
