import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import page from "@/site/front-page.html?raw";

const inPublic = (path: string) => existsSync(join(process.cwd(), "public", path));

describe("Front page", () => {
  it("has every video, poster and picture it names", () => {
    const reel = [...page.matchAll(/\["(\w+)","[^"]+","[^"]+"\]/g)].map((m) => m[1]).filter((name) => inPublic(`site/${name}.jpg`));
    expect(reel).toEqual(["families", "matchday", "players", "training", "drills", "academies"]);
    for (const name of reel) expect(inPublic(`site/origin-sports-${name}.mp4`)).toBe(true);
    expect(inPublic("site/share.jpg")).toBe(true);
    for (const [, path] of page.matchAll(/href="\/([\w./-]+\.(?:png|svg|webmanifest))"/g)) expect(inPublic(path ?? ""), path).toBe(true);
  });

  it("links into this site, whatever its address", () => {
    expect(page).toContain('signIn: "/auth"');
    expect(page).toContain('signUp: "/auth?view=sign-up"');
    expect(page).toContain('deleteAccount: "/delete-account"');
  });

  it("doesn't speak as if every club were in Scotland", () => {
    expect(page).not.toMatch(/past Scottish FA|Built around Club Academy Scotland|stay in COMET/);
  });
});
