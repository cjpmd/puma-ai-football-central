import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { drillVideoUrl } from "@/lib/drill-video";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [join(dir, entry.name)] : [],
  );
const sources = ["src", "expo/app", "expo/components", "expo/lib"]
  .flatMap(files)
  .filter((file) => !file.includes("integrations/supabase"))
  .map((file) => [file, readFileSync(file, "utf8")] as const);

describe("who can reach a player", () => {
  it("never reads medical notes or codes from the shared player record", () => {
    // What is asked of the players table, up to the end of its select.
    const asked = /from\(\s*["']players["']\s*\)\s*\.select\(([\s\S]*?)\)\s*[.;,]/g;
    const found = sources.flatMap(([file, text]) =>
      [...text.matchAll(asked)].filter((match) => /medical_conditions|medical_treatment|linking_code/.test((match[1] ?? "").replace(/player_codes\s*\([^)]*/g, ""))).map(() => file),
    );
    expect(found).toEqual([]);
  });

  it("links people to players only through a code, except by an administrator", () => {
    const writes = /from\(\s*["']user_players["']\s*\)\s*\.(insert|upsert|update)\(/;
    expect(sources.filter(([, text]) => writes.test(text)).map(([file]) => file).sort()).toEqual([
      // A system administrator's own screen, and invitations, which the database refuses for anyone else.
      "src/components/players/PlayerParentLinkManager.tsx",
      "src/services/userInvitationService.ts",
    ]);
  });
});

describe("a drill's video", () => {
  const db = () => {
    const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: "own" }, error: null });
    const invoke = vi.fn().mockResolvedValue({ data: { url: "library" }, error: null });
    return { createSignedUrl, invoke, client: { storage: { from: () => ({ createSignedUrl }) }, functions: { invoke } } as never };
  };
  it("comes from the app's own store when a coach added it", async () => {
    const { client, createSignedUrl, invoke } = db();
    expect(await drillVideoUrl(client, "https://x/object/public/drill-media/drills/abc/1-my%20clip.mp4")).toBe("own");
    expect(createSignedUrl).toHaveBeenCalledWith("drills/abc/1-my clip.mp4", 3600);
    expect(invoke).not.toHaveBeenCalled();
  });
  it("comes from the library otherwise", async () => {
    const { client, invoke } = db();
    expect(await drillVideoUrl(client, "rondos/one.mp4")).toBe("library");
    expect(invoke).toHaveBeenCalledWith("drill-video-url", { body: { file_path: "rondos/one.mp4" } });
  });
});
