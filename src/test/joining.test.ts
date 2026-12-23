import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import { findCode, JoinError, joinWithCode } from "@/lib/joining";

type Answer = { data: unknown; error: { message: string } | null };
const nothing: Answer = { data: [], error: null };
const db = (answers: Record<string, Answer>) => {
  const rpc = vi.fn((name: string, _args?: unknown) =>
    Promise.resolve(answers[name] ?? nothing),
  );
  const from = () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: () =>
          Promise.resolve({
            data: { name_display_option: "firstName" },
            error: null,
          }),
      }),
    }),
  });
  return { rpc, from } as never as Parameters<typeof findCode>[0] & {
    rpc: typeof rpc;
  };
};
const child = {
  player_id: "p",
  player_name: "Rory Smith",
  team_id: "t",
  team_name: "Riverside",
};

describe("one box for every code", () => {
  it("tells a team's code from a parent's and a player's own", async () => {
    expect(
      (
        await findCode(
          db({
            get_team_by_join_code: {
              data: [{ id: "t", name: "Riverside", club_name: null }],
              error: null,
            },
          }),
          "RIVERS",
        )
      )?.kind,
    ).toBe("team");
    expect(
      await findCode(
        db({
          verify_parent_linking_code: {
            data: [{ ...child, is_expired: false }],
            error: null,
          },
        }),
        "AB123456",
      ),
    ).toMatchObject({ kind: "parent", playerName: "Rory", expired: false });
    expect(
      (
        await findCode(
          db({ verify_player_linking_code: { data: [child], error: null } }),
          "PLAY1",
        )
      )?.kind,
    ).toBe("player");
    expect(await findCode(db({}), "NOPE")).toBeNull();
  });

  it("forgives spaces and small letters, and says when a code has run out", async () => {
    const asked = db({
      verify_parent_linking_code: {
        data: [{ ...child, is_expired: true }],
        error: null,
      },
    });
    expect((await findCode(asked, " ab 123 456 "))?.expired).toBe(true);
    expect(asked.rpc).toHaveBeenCalledWith("verify_parent_linking_code", {
      code: "AB123456",
    });
  });

  it("explains a refused join, and passes on any other failure", async () => {
    await expect(
      joinWithCode(
        db({
          join_team_with_code: {
            data: null,
            error: { message: "already_staff" },
          },
        }),
        "staff",
        "RIVERS",
      ),
    ).rejects.toBeInstanceOf(JoinError);
    await expect(
      joinWithCode(
        db({
          join_team_with_code: { data: null, error: { message: "timeout" } },
        }),
        "staff",
        "RIVERS",
      ),
    ).rejects.not.toBeInstanceOf(JoinError);
  });
});

it("checks a new account the same way on the phone and the website", () => {
  const read = (file: string) =>
    readFileSync(path.resolve(__dirname, "../..", file), "utf8");
  expect(read("expo/lib/account.ts")).toBe(read("src/lib/account.ts"));
});
