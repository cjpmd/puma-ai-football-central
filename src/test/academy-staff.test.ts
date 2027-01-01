import { describe, expect, it } from "vitest";
import { accessFrom, areasFor } from "@/lib/academy/rules";
import {
  duties,
  initials,
  inOrder,
  peopleWith,
  roleWords,
  staffRoleLabel,
  worksWith,
  type StaffPerson,
} from "@/lib/academy/staff";

const person = (name: string, part: Partial<StaffPerson>): StaffPerson => ({
  id: name,
  name,
  photo: null,
  email: null,
  phone: null,
  roles: [],
  jobs: [],
  ...part,
});
const a = { id: "a", name: "U13s" };
const b = { id: "b", name: "U14s" };

describe("academy staff", () => {
  it("says what someone does once, most senior first", () => {
    expect(roleWords(["physio", "team_coach", "academy_coach"])).toBe(
      "Coach, Physio",
    );
    expect(roleWords(["welfare_officer", "academy_welfare_officer"])).toBe(
      "Wellbeing officer",
    );
    expect(staffRoleLabel("kit_person")).toBe("Kit person");
  });
  it("joins a role and a job of the same name, with every squad winning", () => {
    expect(
      duties(
        person("X", {
          roles: [{ role: "academy_coach", until: null, squads: [a] }],
          jobs: [
            { ...b, role: "team_coach" },
            { ...a, role: "team_coach" },
          ],
        }),
      ),
    ).toEqual([{ what: "Coach", where: "U13s, U14s" }]);
    expect(
      duties(
        person("X", {
          roles: [
            { role: "physio", until: null, squads: null },
            { role: "academy_coach", until: null, squads: [] },
          ],
        }),
      ),
    ).toEqual([
      { what: "Coach", where: "" },
      { what: "Physio", where: "Every squad" },
    ]);
    expect(
      duties(
        person("X", {
          roles: [{ role: "analyst", until: "2027-06-30", squads: null }],
        }),
      )[0]!.what,
    ).toContain("until");
    expect(
      duties(
        person("X", { roles: [{ role: "scout", until: null, squads: null }] }),
      ),
    ).toEqual([{ what: "Scout", where: "" }]);
  });
  it("finds who works with one squad", () => {
    const physio = person("P", {
      roles: [{ role: "physio", until: null, squads: null }],
    });
    const coach = person("C", { jobs: [{ ...b, role: "team_coach" }] });
    const scout = person("S", {
      roles: [{ role: "scout", until: null, squads: null }],
    });
    const head = person("H", {
      roles: [{ role: "head_of_academy", until: null, squads: null }],
    });
    expect([physio, coach, scout].filter((one) => worksWith(one, "a"))).toEqual(
      [physio],
    );
    expect(
      inOrder([scout, physio, coach, head]).map((one) => one.name),
    ).toEqual(["H", "C", "P", "S"]);
    const row = (id: string, teamId: string, roles: string[]) => ({
      id,
      teamId,
      name: id,
      roles,
    });
    expect(
      peopleWith(
        [
          row("z", "a", ["physio"]),
          row("y", "b", ["team_coach"]),
          row("x", "a", ["team_manager"]),
        ],
        "a",
      ).map((one) => one.id),
    ).toEqual(["x", "z"]);
  });
  it("shortens a name for the picture", () =>
    expect([initials("Ann Marie Smith"), initials("Cher")]).toEqual([
      "AS",
      "C",
    ]));
  it("is open to everyone who works there, but not to a scout", () => {
    for (const role of [
      "head_of_academy",
      "academy_admin",
      "academy_coach",
      "physio",
      "analyst",
      "nutritionist",
      "psychologist",
      "academy_welfare_officer",
    ])
      expect(areasFor(accessFrom([role], false, false)), role).toContain(
        "staff",
      );
    expect(areasFor(accessFrom(["scout"], false, false))).not.toContain(
      "staff",
    );
    expect(areasFor(accessFrom([], false, false))).not.toContain("staff");
  });
});
