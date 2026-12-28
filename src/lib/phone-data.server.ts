// Reads the caller's place in the club and shapes events for the phone app. Every query runs as the caller,
// so the database's own access rules decide what comes back.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { formatPlayerName, nameDisplayOf, squadNames } from "@/utils/nameUtils";

import { apiError } from "./api-route";
import { withPlayerDetails } from "./player-details";
import { eventNotes, canSeeLineup, canSeePlayerStats, canSeeScores, goingFromStatus, isMatchType, isStaffRole, parseScores, type Score } from "./phone-rules";
import { everyAnswer } from "@/lib/every-row";

type Db = SupabaseClient<Database>;

export interface LinkedPlayer {
  id: string;
  /** In the form the player's team chose. */
  name: string;
  squadNumber: number;
  photoUrl: string | null;
  teamId: string;
  relationship: string;
}

export interface Caller {
  userId: string;
  isAdmin: boolean;
  /** Team id to the roles the caller holds there. */
  teamRoles: Map<string, string[]>;
  players: LinkedPlayer[];
  /** Teams the caller runs only because they lead its academy: theirs to change, but nobody asks them to every match. */
  throughAcademy: Set<string>;
  /** Events of another squad that the caller's children are called up to. */
  callUps: CallUp[];
}
export interface CallUp {
  playerId: string;
  eventId: string;
  teamId: string;
  teamName: string;
}

export async function loadCaller(supabase: Db, userId: string): Promise<Caller> {
  const [profile, memberships, links, others] = await Promise.all([
    supabase.from("profiles").select("roles").eq("id", userId).maybeSingle(),
    supabase.from("user_teams").select("team_id, role, through_academy").eq("user_id", userId),
    supabase.from("user_players").select("player_id, relationship").eq("user_id", userId),
    supabase.rpc("my_other_squads"),
  ]);
  if (profile.error) throw profile.error;
  if (memberships.error) throw memberships.error;
  if (links.error) throw links.error;
  if (others.error) throw others.error;

  const teamRoles = new Map<string, string[]>();
  for (const row of memberships.data) {
    teamRoles.set(row.team_id, [...(teamRoles.get(row.team_id) ?? []), row.role]);
  }

  let players: LinkedPlayer[] = [];
  const playerIds = links.data.map((link) => link.player_id);
  if (playerIds.length > 0) {
    const found = await supabase.from("players").select("id, name, squad_number, photo_url, team_id, status, teams(name_display_option)").in("id", playerIds);
    if (found.error) throw found.error;
    players = found.data
      .filter((player) => player.status !== "left")
      .map((player) => ({
        id: player.id,
        name: formatPlayerName(player.name, nameDisplayOf(player.teams?.name_display_option)),
        squadNumber: player.squad_number,
        photoUrl: player.photo_url,
        teamId: player.team_id,
        relationship: links.data.find((link) => link.player_id === player.id)?.relationship ?? "parent",
      }));
    // Two children who read the same, such as "Kerr" and "Kerr" where surnames are shown, get their full names here:
    // a reply or a check-in must never go to the wrong one, and this list is only for their own family.
    const full = new Map(found.data.map((player) => [player.id, formatPlayerName(player.name, "fullName")]));
    // One child in two teams reads the same because it is the same child.
    const alike = players.some((player, at) => players.findIndex((other) => other.name === player.name) !== at);
    const born = new Map((alike ? await withPlayerDetails(supabase, found.data) : []).map((player) => [player.id, player.date_of_birth]));
    const same = (a: string, b: string) => full.get(a)?.toLowerCase() === full.get(b)?.toLowerCase() && born.get(a) === born.get(b);
    const clashing = new Set(players.filter((player) => players.some((other) => other.name === player.name && !same(player.id, other.id))).map((player) => player.id));
    players = players.map((player) => (clashing.has(player.id) ? { ...player, name: full.get(player.id)! } : player));
  }

  const callUps = others.data.flatMap((row) => ((row.event_id as string | null) ? [{ playerId: row.player_id, eventId: row.event_id, teamId: row.team_id, teamName: row.team_name }] : []));
  const own = new Set(memberships.data.filter((row) => !row.through_academy && isStaffRole(row.role)).map((row) => row.team_id));
  const throughAcademy = new Set(memberships.data.filter((row) => row.through_academy && !own.has(row.team_id)).map((row) => row.team_id));
  return { userId, isAdmin: (profile.data?.roles ?? []).includes("global_admin"), teamRoles, players, throughAcademy, callUps };
}

/**
 * How to show the players of these teams: each in the form their own team chose in its settings. Every operation that
 * sends a player's name to the phone goes through this, except the staff's form for changing the name itself.
 */
export async function playerNames(supabase: Db, teamIds: string[]): Promise<(player: { id: string; name: string; team_id?: string }) => string> {
  if (teamIds.length === 0) return (player) => formatPlayerName(player.name);
  const [teams, players] = await Promise.all([
    supabase.from("teams").select("id, name_display_option").in("id", teamIds),
    everyAnswer((from, to) => supabase.from("players").select("id, name, team_id, status").in("team_id", teamIds).order("id").range(from, to)),
  ]);
  if (teams.error) throw teams.error;
  if (players.error) throw players.error;
  const options = new Map(teams.data.map((team) => [team.id, nameDisplayOf(team.name_display_option)]));
  const shown = new Map<string, string>();
  for (const [teamId, option] of options) {
    const squad = players.data.filter((player) => player.team_id === teamId && player.status !== "left");
    for (const [id, name] of squadNames(squad, option)) shown.set(id, name);
  }
  // Someone who has left still has a name in old matches.
  const only = teamIds.length === 1 ? teamIds[0]! : null;
  return (player) => shown.get(player.id) ?? formatPlayerName(player.name, options.get(player.team_id ?? only ?? ""));
}

export function isTeamStaff(caller: Caller, teamId: string): boolean {
  return (caller.teamRoles.get(teamId) ?? []).some(isStaffRole);
}

/** Stops a caller who has no place in the team: not a member, not linked to one of its players, not an admin. */
export function requireTeamAccess(caller: Caller, teamId: string): void {
  const linked = caller.players.some((player) => player.teamId === teamId);
  if (!caller.isAdmin && !caller.teamRoles.has(teamId) && !linked) throw apiError(403, "Not a member of this team");
}

/** Stops a caller who has no place in an event: in its team, or with a child called up to it. */
export function requireEventAccess(caller: Caller, event: { id: string; team_id: string }): void {
  if (!caller.callUps.some((call) => call.eventId === event.id)) requireTeamAccess(caller, event.team_id);
}

/** What to read for these teams: their own events, and those that the caller's children in them are called up to. */
export function eventsOf(caller: Caller, teamIds: string[]): string {
  const mine = new Set(caller.players.filter((player) => teamIds.includes(player.teamId)).map((player) => player.id));
  const called = [...new Set(caller.callUps.filter((call) => mine.has(call.playerId)).map((call) => call.eventId))];
  return [`team_id.in.(${teamIds.join(",")})`, ...(called.length > 0 ? [`id.in.(${called.join(",")})`] : [])].join(",");
}

export async function scoresVisible(supabase: Db, caller: Caller, teamId: string): Promise<boolean> {
  const roles = caller.teamRoles.get(teamId) ?? [];
  const linked = linkedTo(caller, teamId);
  const viewer = {
    staff: caller.isAdmin || roles.some(isStaffRole),
    parent: roles.includes("team_parent") || roles.includes("parent") || linked.some((player) => player.relationship !== "self"),
    player: roles.includes("team_player") || roles.includes("player") || linked.some((player) => player.relationship === "self"),
  };
  if (viewer.staff) return true;
  const settings = await supabase
    .from("team_privacy_settings")
    .select("show_scores_to_parents, show_scores_to_players")
    .eq("team_id", teamId)
    .maybeSingle();
  if (settings.error) throw settings.error;
  return canSeeScores(viewer, {
    showScoresToParents: settings.data?.show_scores_to_parents ?? true,
    showScoresToPlayers: settings.data?.show_scores_to_players ?? true,
  });
}

/** The caller's players in a team, or called up to it. */
const linkedTo = (caller: Caller, teamId: string) => caller.players.filter((player) => player.teamId === teamId || caller.callUps.some((call) => call.playerId === player.id && call.teamId === teamId));

function viewerOf(caller: Caller, teamId: string) {
  const roles = caller.teamRoles.get(teamId) ?? [];
  const linked = linkedTo(caller, teamId);
  return {
    staff: caller.isAdmin || roles.some(isStaffRole),
    parent: roles.includes("team_parent") || roles.includes("parent") || linked.some((player) => player.relationship !== "self"),
    player: roles.includes("team_player") || roles.includes("player") || linked.some((player) => player.relationship === "self"),
  };
}

/** What the caller may see in a team, from their place in it and the team's privacy settings. */
export async function teamView(supabase: Db, caller: Caller, teamId: string) {
  const viewer = viewerOf(caller, teamId);
  if (viewer.staff) return { staff: true, scores: true, lineup: true, playerStats: true };
  const settings = await supabase
    .from("team_privacy_settings")
    .select("show_scores_to_parents, show_scores_to_players, show_player_stats_to_parents, show_player_stats_to_players, hide_formation_from_parents, hide_formation_from_players")
    .eq("team_id", teamId)
    .maybeSingle();
  if (settings.error) throw settings.error;
  const s = settings.data;
  return {
    staff: false,
    scores: canSeeScores(viewer, { showScoresToParents: s?.show_scores_to_parents ?? true, showScoresToPlayers: s?.show_scores_to_players ?? true }),
    lineup: canSeeLineup(viewer, {
      hideFormationFromParents: s?.hide_formation_from_parents ?? true,
      hideFormationFromPlayers: s?.hide_formation_from_players ?? true,
    }),
    playerStats: canSeePlayerStats(viewer, {
      showPlayerStatsToParents: s?.show_player_stats_to_parents ?? true,
      showPlayerStatsToPlayers: s?.show_player_stats_to_players ?? true,
    }),
  };
}

/** Stops anyone who does not run the team: only its manager, assistant manager, coaches and admins change its events. */
export function requireTeamStaff(caller: Caller, teamId: string): void {
  if (!caller.isAdmin && !isTeamStaff(caller, teamId)) throw apiError(403, "Only the team's staff can do this");
}

export const EVENT_COLUMNS =
  "id, team_id, title, event_type, date, start_time, end_time, meeting_time, location, opponent, is_home, kit_selection, description, notes, scores";

export interface EventRow {
  id: string;
  team_id: string;
  title: string;
  event_type: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  meeting_time: string | null;
  location: string | null;
  opponent: string | null;
  is_home: boolean | null;
  kit_selection: string | null;
  description: string | null;
  notes: string | null;
  scores: unknown;
}

const clock = (time: string | null) => (time ? time.slice(0, 5) : null);
const words = (text: string) => text.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
const filled = (text: string | null) => (text && text.trim() !== "" ? text.trim() : null);

/** Who the caller answers availability for in an event: each linked player in its team or called up to it, and themselves when on its staff. */
export function replySubjects(caller: Caller, teamId: string, eventId: string) {
  const subjects = caller.players
    .filter((player) => player.teamId === teamId || caller.callUps.some((call) => call.playerId === player.id && call.eventId === eventId))
    .map((player) => ({ key: `player:${player.id}`, playerId: player.id as string | null, name: player.name }));
  if (isTeamStaff(caller, teamId) && !caller.throughAcademy.has(teamId)) subjects.push({ key: "staff", playerId: null, name: "" });
  return subjects;
}

/** The caller's saved replies for these events, keyed "<event id>|<reply key>". */
export async function loadReplies(supabase: Db, caller: Caller, eventIds: string[]): Promise<Map<string, boolean | null>> {
  const replies = new Map<string, boolean | null>();
  if (eventIds.length === 0) return replies;
  const playerIds = caller.players.map((player) => player.id);
  const [forPlayers, forStaff] = await Promise.all([
    playerIds.length > 0
      ? supabase.from("event_availability").select("event_id, player_id, status").in("event_id", eventIds).in("player_id", playerIds).eq("role", "player")
      : Promise.resolve({ data: [], error: null }),
    supabase.from("event_availability").select("event_id, status").in("event_id", eventIds).eq("user_id", caller.userId).eq("role", "staff"),
  ]);
  if (forPlayers.error) throw forPlayers.error;
  if (forStaff.error) throw forStaff.error;
  for (const row of forPlayers.data) replies.set(`${row.event_id}|player:${row.player_id}`, goingFromStatus(row.status));
  for (const row of forStaff.data) replies.set(`${row.event_id}|staff`, goingFromStatus(row.status));
  return replies;
}

export function toFixture(event: EventRow, caller: Caller, replies: Map<string, boolean | null>, showScores: boolean) {
  const match = isMatchType(event.event_type);
  const opponent = filled(event.opponent);
  const scores: Score[] = match && showScores ? parseScores(event.scores, event.is_home) : [];
  return {
    id: event.id,
    teamId: event.team_id,
    isMatch: match,
    typeLabel: words(event.event_type),
    title: (match ? opponent : null) ?? filled(event.title) ?? words(event.event_type),
    opponent,
    date: event.date,
    startTime: clock(event.start_time),
    endTime: clock(event.end_time),
    meetTime: clock(event.meeting_time),
    home: event.is_home,
    place: filled(event.location),
    kit: match && filled(event.kit_selection) ? `${words(event.kit_selection ?? "")} kit` : null,
    notes: eventNotes(event.description, event.notes),
    replies: replySubjects(caller, event.team_id, event.id).map((subject) => ({ ...subject, going: replies.get(`${event.id}|${subject.key}`) ?? null })),
    scores,
    squad: caller.callUps.find((call) => call.eventId === event.id)?.teamName ?? null,
  };
}

/** A calendar day as "YYYY-MM-DD", offset from today in UTC; the phone sorts out what is past in its own time. */
export function dayFromToday(offset: number): string {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}
