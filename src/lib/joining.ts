import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { formatPlayerName, nameDisplayOf } from "@/utils/nameUtils";

/**
 * Starting a team and joining one, for the website and the phone app alike. Everything runs as the signed-in person;
 * the database functions behind it write all of a join or a new team, or none of it.
 */

type Db = SupabaseClient<Database>;

export type JoinAs = "parent" | "player" | "staff";

export const TEAM_FORMATS = [
  "4-a-side",
  "5-a-side",
  "7-a-side",
  "9-a-side",
  "11-a-side",
] as const;
export type TeamFormat = (typeof TEAM_FORMATS)[number];

/** What a code opens: a team's own code, or one player's code for their parent or for themselves. */
export interface FoundCode {
  kind: "team" | "parent" | "player";
  teamId: string;
  teamName: string;
  clubName: string | null;
  /** In the form the team chose; null for a team's code. */
  playerName: string | null;
  expired: boolean;
}

export interface Joined {
  teamId: string;
  teamName: string;
  playerName: string | null;
  /** True when the team's staff still have to approve the person. */
  pending: boolean;
}

export type JoinProblem =
  "code_unknown" | "code_expired" | "other_team" | "already_staff";
const PROBLEMS: readonly string[] = [
  "code_unknown",
  "code_expired",
  "other_team",
  "already_staff",
] satisfies JoinProblem[];

export class JoinError extends Error {
  readonly problem: JoinProblem;
  constructor(problem: JoinProblem) {
    super(problem);
    this.name = "JoinError";
    this.problem = problem;
  }
}

/** Codes are read out, texted and pasted: spaces and small letters never matter. */
export const tidyCode = (code: string): string =>
  code.replace(/\s/g, "").toUpperCase();

const shownFor = async (
  db: Db,
  teamId: string,
  name: string,
): Promise<string> => {
  const team = await db
    .from("teams")
    .select("name_display_option")
    .eq("id", teamId)
    .maybeSingle();
  return formatPlayerName(name, nameDisplayOf(team.data?.name_display_option));
};

/** What this code opens, or null when it opens nothing. */
export async function findCode(
  db: Db,
  typed: string,
): Promise<FoundCode | null> {
  const code = tidyCode(typed);
  if (code.length < 4) return null;
  const [team, parent, player] = await Promise.all([
    db.rpc("get_team_by_join_code", { _code: code }),
    db.rpc("verify_parent_linking_code", { code }),
    db.rpc("verify_player_linking_code", { code }),
  ]);
  const failed = team.error ?? parent.error ?? player.error;
  if (failed) throw failed;

  const club = team.data?.[0];
  if (club) {
    const expires = club.team_join_code_expires_at;
    return {
      kind: "team",
      teamId: club.id,
      teamName: club.name,
      clubName: club.club_name ?? null,
      playerName: null,
      expired: !!expires && new Date(expires) < new Date(),
    };
  }
  const child = parent.data?.[0];
  const self = player.data?.[0];
  const found = child ?? self;
  if (!found) return null;
  return {
    kind: child ? "parent" : "player",
    teamId: found.team_id,
    teamName: found.team_name,
    clubName: null,
    playerName: await shownFor(db, found.team_id, found.player_name),
    expired: child?.is_expired ?? false,
  };
}

/** Joins with a code: the player's own or parent code, or the team's code for staff. Throws a JoinError it can explain. */
export async function joinWithCode(
  db: Db,
  as: JoinAs,
  code: string,
  teamCode?: string,
): Promise<Joined> {
  const done = await db.rpc("join_team_with_code", {
    p_as: as,
    p_code: tidyCode(code),
    ...(teamCode ? { p_team_code: tidyCode(teamCode) } : {}),
  });
  if (done.error) {
    if (PROBLEMS.includes(done.error.message))
      throw new JoinError(done.error.message as JoinProblem);
    throw done.error;
  }
  const row = done.data[0];
  if (!row) throw new Error("Nothing came back from joining");
  // The name is a courtesy: failing to read it never undoes the join.
  const playerName = row.player_name
    ? await shownFor(db, row.team_id, row.player_name).catch(() =>
        formatPlayerName(row.player_name),
      )
    : null;
  return {
    teamId: row.team_id,
    teamName: row.team_name,
    playerName,
    pending: row.pending,
  };
}

/** Starts a team, run by the signed-in person. The code is null only when one couldn't be made. */
export async function startTeam(
  db: Db,
  team: { name: string; ageGroup: string; format: TeamFormat | "3-a-side" },
): Promise<{ teamId: string; joinCode: string | null }> {
  const done = await db.rpc("create_my_team", {
    p_name: team.name.trim(),
    p_age_group: team.ageGroup.trim(),
    p_game_format: team.format,
  });
  if (done.error) throw done.error;
  const row = done.data[0];
  if (!row) throw new Error("Nothing came back from starting the team");
  return { teamId: row.team_id, joinCode: row.join_code ?? null };
}
