import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import { playerNames } from "@/lib/phone-data.server";
import { setSquads, setTeamNameDisplay, setViewedTeam, pickedName, shownName, wholeName } from "@/lib/playerNames";
import { formatPlayerName, nameDisplayOf, squadNames } from "@/utils/nameUtils";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

describe("how a player's name is shown", () => {
  it("follows each of the four choices", () => {
    expect(formatPlayerName("Rory James Smith", "firstName")).toBe("Rory");
    expect(formatPlayerName("Rory James Smith", "surname")).toBe("Smith");
    expect(formatPlayerName("Rory James Smith", "initials")).toBe("RS");
    expect(formatPlayerName("  Rory  Smith ", "fullName")).toBe("Rory Smith");
  });

  it("shows first names to a team that never chose, or whose choice is not one of the four", () => {
    expect(nameDisplayOf(null)).toBe("firstName");
    expect(nameDisplayOf("something else")).toBe("firstName");
    expect(nameDisplayOf("surname")).toBe("surname");
    expect(formatPlayerName("Rory Smith")).toBe("Rory");
  });

  it("tells two players apart who would read the same, and only them", () => {
    const squad = [
      { id: "1", name: "Rory Smith" },
      { id: "2", name: "Rory Muir" },
      { id: "3", name: "Jack Smith" },
      { id: "4", name: "Rory" },
    ];
    expect([...squadNames(squad, "firstName").values()]).toEqual(["Rory S", "Rory M", "Jack", "Rory"]);
    expect([...squadNames(squad, "surname").values()]).toEqual(["Smith R", "Muir", "Smith J", "Rory"]);
    expect([...squadNames(squad, "fullName").values()]).toEqual(["Rory Smith", "Rory Muir", "Jack Smith", "Rory"]);
  });
});

describe("names on the website", () => {
  setTeamNameDisplay("reds", "firstName");
  setTeamNameDisplay("blues", "surname");
  setSquads([
    { id: "1", name: "Rory Smith", team_id: "reds" },
    { id: "2", name: "Rory Muir", team_id: "reds" },
    { id: "3", name: "Rory Kerr", team_id: "reds", status: "left" },
    { id: "4", name: "Jack Orr", team_id: "blues" },
  ]);

  it("shows first names whatever a team chose for picking, and the whole name to family", () => {
    setViewedTeam("blues");
    expect(shownName({ id: "1", name: "Rory Smith" })).toBe("Rory S");
    expect(shownName({ id: "4", name: "Jack Orr" })).toBe("Jack");
    expect(shownName({ name: "Ewan Hay", team_id: "blues" })).toBe("Ewan");
    expect(wholeName({ id: "4", name: " Jack  Orr " })).toBe("Jack Orr");
    expect(wholeName(null, "Player")).toBe("Player");
  });

  it("picks a team by the player's own team's choice, whatever team is on screen", () => {
    setViewedTeam("reds");
    expect(pickedName({ id: "1", name: "Rory Smith" })).toBe("Rory S");
    expect(pickedName({ id: "4", name: "Jack Orr" })).toBe("Orr");
    expect(pickedName({ name: "Ewan Hay", team_id: "blues" })).toBe("Hay");
  });

  it("goes by the team on screen when the player has no team with them, and by first names when nothing is known", () => {
    setViewedTeam("blues");
    expect(pickedName({ name: "Ewan Hay" })).toBe("Hay");
    setViewedTeam(null);
    expect(pickedName({ name: "Ewan Hay" })).toBe("Ewan");
  });

  it("changes as soon as the setting does", () => {
    setTeamNameDisplay("reds", "initials");
    expect(pickedName({ id: "1", name: "Rory Smith" })).toBe("RS");
    expect(shownName({ id: "1", name: "Rory Smith" })).toBe("Rory S");
    setTeamNameDisplay("reds", "firstName");
  });

  it("shows a name that was just edited, and copes with nobody", () => {
    expect(shownName({ id: "1", name: "Robert Smith", team_id: "reds" })).toBe("Robert");
    expect(shownName(null, "Player")).toBe("Player");
  });
});

describe("names sent to the phone", () => {
  const rows: Record<string, unknown[]> = {
    teams: [{ id: "reds", name_display_option: "firstName" }, { id: "blues", name_display_option: "surname" }],
    players: [
      { id: "1", name: "Rory Smith", team_id: "reds", status: "active" },
      { id: "2", name: "Rory Muir", team_id: "reds", status: "active" },
      { id: "4", name: "Jack Orr", team_id: "blues", status: "active" },
    ],
  };
  const query = (table: string) => {
    const answer = Promise.resolve({ data: rows[table], error: null });
    const chain = { select: () => chain, in: () => chain, limit: () => chain, order: () => chain, range: () => chain, then: answer.then.bind(answer) };
    return chain;
  };
  const db = { from: query } as unknown as Parameters<typeof playerNames>[0];

  it("is by first name, except where a team is picked", async () => {
    const read = await playerNames(db, ["reds", "blues"]);
    expect(read({ id: "1", name: "Rory Smith", team_id: "reds" })).toBe("Rory S");
    expect(read({ id: "4", name: "Jack Orr", team_id: "blues" })).toBe("Jack");
    const shown = await playerNames(db, ["reds", "blues"], "picking");
    expect(shown({ id: "1", name: "Rory Smith", team_id: "reds" })).toBe("Rory S");
    expect(shown({ id: "4", name: "Jack Orr", team_id: "blues" })).toBe("Orr");
  });

  it("still names someone who has left", async () => {
    expect((await playerNames(db, ["blues"]))({ id: "9", name: "Ewan Hay" })).toBe("Ewan");
    expect((await playerNames(db, ["blues"], "picking"))({ id: "9", name: "Ewan Hay" })).toBe("Hay");
  });
});

describe("every screen", () => {
  const root = path.resolve(__dirname, "../..");
  const files = (dir: string, end: RegExp): string[] =>
    readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
      const at = `${dir}/${entry.name}`;
      return entry.isDirectory() ? files(at, end) : end.test(entry.name) ? [at] : [];
    });
  const offenders = (list: string[], raw: RegExp) =>
    list.flatMap((file) =>
      readFileSync(path.join(root, file), "utf8")
        .split("\n")
        .flatMap((line, i) => (raw.test(line) && !/logger\./.test(line) ? [`${file}:${i + 1}`] : [])),
    );

  it("on the website shows players through shownName", () => {
    const screens = [...files("src/pages", /\.tsx$/), ...files("src/components", /\.tsx$/)].filter((file) => !file.includes("/debug/"));
    // A player's name put straight into the page, a message or a picture's description.
    expect(offenders(screens, /\{(player|selectedPlayer|child|connectedPlayer|matchedPlayer)\??\.name\}/)).toEqual([]);
  });

  it("on the phone gets names from playerNames, bar the form that edits one and a family's own", () => {
    // profile.ts lists the player's own family's links by full name. match.ts writes both players' stored names into a substitution's record.
    const operations = files("src/routes/api/public", /\.ts$/).filter((file) => !/(players\.\$id|match|profile)\.ts$/.test(file));
    expect(offenders(operations, /\bplayer\??\.name\b/)).toEqual([]);
  });
});
