import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { formatPlayerName, nameDisplayOf } from "@/utils/nameUtils";

type Db = SupabaseClient<Database>;

export const INVITE_ROLES = ["team_coach", "team_assistant_manager", "team_manager", "parent", "player", "club_admin", "club_chair", "club_secretary"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];
export interface Invite {
  role: InviteRole;
  email: string;
  name: string;
  teamId?: string | undefined;
  playerId?: string | undefined;
  clubId?: string | undefined;
}

/** What someone is invited as, after "as". */
export const roleWords: Record<InviteRole, string> = {
  team_coach: "a coach",
  team_assistant_manager: "an assistant manager",
  team_manager: "a manager",
  parent: "a parent or guardian",
  player: "a player",
  club_admin: "a club admin",
  club_chair: "the club's chair",
  club_secretary: "the club's secretary",
};
export const wordsFor = (role: string): string => roleWords[role as InviteRole] ?? "a coach";

const PROBLEMS: Record<string, string> = {
  not_signed_in: "Sign in first.",
  invite_email: "That doesn't look like an email address.",
  invite_name: "Enter their name.",
  invite_player: "That player has left the team, so nobody can be invited for them.",
  invite_role: "Choose what they are being invited as.",
  not_allowed: "Only the people who run this team or club can invite someone to it.",
  invitation_unknown: "This invitation isn't there any more. Ask for a new one.",
  invitation_used: "This invitation has already been used.",
  invitation_expired: "This invitation has run out. Ask for a new one.",
  invitation_closed: "This invitation is closed. Ask the team or club for a new one.",
  other_email: "This invitation was sent to a different email address.",
};
/** A sentence for whatever went wrong; the plain one for anything not foreseen. */
export const inviteProblem = (error: unknown): string =>
  PROBLEMS[(error as { message?: string } | null)?.message ?? ""] ?? "That didn't work. Check your connection and try again.";

export const inviteLink = (origin: string, code: string): string => `${origin.replace(/\/+$/, "")}/auth?invitation=${encodeURIComponent(code)}`;

/** Sends, or sends again, the email for an invitation. False when it couldn't go: the invitation still stands and its link can be passed on. */
export async function sendInviteEmail(db: Db, invitationId: string): Promise<boolean> {
  try {
    const done = await db.functions.invoke("send-invitation-email", { body: { kind: "invitation", invitationId } });
    return !done.error && (done.data as { success?: boolean } | null)?.success === true;
  } catch {
    return false;
  }
}

/** Makes an invitation and emails it. The database decides who may; asking again for the same person renews the one that is open. */
export async function invitePerson(db: Db, invite: Invite): Promise<{ id: string; code: string; sent: boolean }> {
  const made = await db.rpc("invite_person", {
    p_role: invite.role,
    p_email: invite.email.trim(),
    p_name: invite.name.trim(),
    ...(invite.teamId ? { p_team: invite.teamId } : {}),
    ...(invite.playerId ? { p_player: invite.playerId } : {}),
    ...(invite.clubId ? { p_club: invite.clubId } : {}),
  });
  if (made.error) throw made.error;
  const row = made.data[0];
  if (!row) throw new Error("No invitation came back");
  return { id: row.id, code: row.code, sent: await sendInviteEmail(db, row.id) };
}

export const STAFF_INVITES = ["team_coach", "team_assistant_manager", "team_manager"] as const satisfies readonly InviteRole[];
export const FAMILY_INVITES = ["parent", "player"] as const satisfies readonly InviteRole[];
export const CLUB_INVITES = ["club_admin", "club_chair", "club_secretary"] as const satisfies readonly InviteRole[];

export interface OpenInvitation {
  role: string;
  email: string;
  name: string;
  /** The team, or the club for one of its own people. */
  joins: string;
  club: string | null;
  player: string | null;
}

/** What an emailed code opens, signed in or not. Throws a problem inviteProblem can say when it opens nothing. */
export async function readInvitation(db: Db, code: string): Promise<OpenInvitation> {
  const found = await db.rpc("find_invitation", { p_code: code.trim() });
  if (found.error) throw found.error;
  const row = found.data[0];
  if (!row) throw new Error("invitation_unknown");
  if (row.state !== "open") throw new Error(`invitation_${row.state}`);
  const joins = row.role.startsWith("club") ? row.club_name : row.team_name;
  return {
    role: row.role,
    email: row.email,
    name: row.name,
    joins,
    club: joins === row.club_name ? null : row.club_name,
    player: row.player_name ? formatPlayerName(row.player_name, nameDisplayOf(row.name_display_option)) : null,
  };
}

export async function acceptInvitation(db: Db, code: string): Promise<void> {
  const done = await db.rpc("accept_invitation", { p_code: code.trim() });
  if (done.error) throw done.error;
}
