// The club rules the phone app's operations apply. Pure functions, shared with the tests in src/test.
import { isGathering } from "@/lib/gatherings";
import { readableOn } from "@/lib/shirt";

// Team roles that act as staff: the same list the database uses when it works out who answers availability as staff.
export const STAFF_TEAM_ROLES = [
  "team_manager",
  "team_assistant_manager",
  "team_coach",
  "manager",
  "assistant_manager",
  "coach",
  "assistant_coach",
  "staff",
  "admin",
] as const;

export function isStaffRole(role: string): boolean {
  return (STAFF_TEAM_ROLES as readonly string[]).includes(role);
}

const MATCH_TYPES = ["match", "fixture", "friendly"];

export function isMatchType(eventType: string): boolean {
  return MATCH_TYPES.includes(eventType);
}

export interface ScoreViewer {
  /** Staff of the team, or an admin with access to every team. */
  staff: boolean;
  /** Linked to a player in the team as a parent, or a parent member of the team. */
  parent: boolean;
  /** A player member of the team, or linked to their own player record. */
  player: boolean;
}

export interface ScorePrivacy {
  showScoresToParents: boolean;
  showScoresToPlayers: boolean;
}

/** Staff always see scores; parents and players see them unless the team has hidden scores from them. */
export function canSeeScores(viewer: ScoreViewer, privacy: ScorePrivacy): boolean {
  if (viewer.staff) return true;
  if (viewer.parent && !privacy.showScoresToParents) return false;
  if (viewer.player && !privacy.showScoresToPlayers) return false;
  return true;
}

export interface Score {
  /** "Team 2" when the event was played as several teams, otherwise null. */
  label: string | null;
  scored: number;
  conceded: number;
}

function toGoals(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

/** Reads an event's saved scores: one per team the event was played as, else the single home and away score. */
export function parseScores(scores: unknown, isHome: boolean | null): Score[] {
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) return [];
  const data = scores as Record<string, unknown>;
  const out: Score[] = [];
  for (let n = 1; data[`team_${n}`] !== undefined; n++) {
    const scored = toGoals(data[`team_${n}`]);
    const conceded = toGoals(data[`opponent_${n}`]);
    if (scored === null || conceded === null) continue;
    out.push({ label: `Team ${n}`, scored, conceded });
  }
  if (out.length === 1 && out[0]) out[0].label = null;
  if (out.length > 0) return out;
  const home = toGoals(data["home"]);
  const away = toGoals(data["away"]);
  if (home === null || away === null) return [];
  // An event with no home or away mark is treated as a home game, as the website does.
  return [isHome === false ? { label: null, scored: away, conceded: home } : { label: null, scored: home, conceded: away }];
}

export interface SeasonRecord {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
}

export function seasonRecord(games: Score[]): SeasonRecord {
  const record: SeasonRecord = { played: 0, won: 0, drawn: 0, lost: 0, scored: 0, conceded: 0 };
  for (const game of games) {
    record.played++;
    if (game.scored > game.conceded) record.won++;
    else if (game.scored === game.conceded) record.drawn++;
    else record.lost++;
    record.scored += game.scored;
    record.conceded += game.conceded;
  }
  return record;
}

/** The availability status the database stores for a reply; no reply is "pending". */
export function availabilityStatus(going: boolean | null): "available" | "unavailable" | "pending" {
  return going === null ? "pending" : going ? "available" : "unavailable";
}

export function goingFromStatus(status: string | null | undefined): boolean | null {
  return status === "available" ? true : status === "unavailable" ? false : null;
}

const ROLE_LABELS: Record<string, string> = {
  team_manager: "Manager",
  manager: "Manager",
  team_assistant_manager: "Assistant manager",
  assistant_manager: "Assistant manager",
  team_coach: "Coach",
  coach: "Coach",
  assistant_coach: "Assistant coach",
  staff: "Staff",
  admin: "Admin",
  team_parent: "Parent",
  parent: "Parent",
  team_player: "Player",
  player: "Player",
};

/** The role shown for a team: the highest one the person holds there. */
export function teamRoleLabel(roles: string[]): string {
  const order = Object.keys(ROLE_LABELS);
  const known = roles.filter((role) => order.includes(role)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const top = known[0];
  if (top) return ROLE_LABELS[top] ?? "Member";
  return "Member";
}

// The database lets one account hold one reply per event and role. A parent's second child in the same event
// trips that rule, so that child's shared reply is saved without an owning account.
export const ACCOUNT_REPLY_CONSTRAINT = "event_availability_event_id_user_id_role_key";

/** True when a new reply was refused only because the account already holds a reply in the event. */
export function isAccountReplyClash(error: { code?: string | null; message?: string | null; details?: string | null } | null | undefined): boolean {
  if (!error || error.code !== "23505") return false;
  return `${error.message ?? ""} ${error.details ?? ""}`.includes(ACCOUNT_REPLY_CONSTRAINT);
}

export interface LineupPrivacy {
  hideFormationFromParents: boolean;
  hideFormationFromPlayers: boolean;
}

/** Staff always see the line-up, even when they are also a parent or player; a team hides it from parents and players unless it says otherwise. */
export function canSeeLineup(viewer: ScoreViewer, privacy: LineupPrivacy): boolean {
  if (viewer.staff) return true;
  if (viewer.parent && privacy.hideFormationFromParents) return false;
  if (viewer.player && privacy.hideFormationFromPlayers) return false;
  return viewer.parent || viewer.player;
}

/** Who besides the staff sees one match's line-up: what the staff chose for that match, or else the team's settings. Hidden when nobody has said. */
export function lineupSeenBy(shared: boolean | null, privacy: { hide_formation_from_parents: boolean | null; hide_formation_from_players: boolean | null } | null): { parents: boolean; players: boolean } {
  return { parents: shared ?? !(privacy?.hide_formation_from_parents ?? true), players: shared ?? !(privacy?.hide_formation_from_players ?? true) };
}

export interface PlayerStatsPrivacy {
  showPlayerStatsToParents: boolean;
  showPlayerStatsToPlayers: boolean;
}

/** Staff see every player's match numbers; a parent or player sees their own player's unless the team has turned that off. */
export function canSeePlayerStats(viewer: ScoreViewer, privacy: PlayerStatsPrivacy): boolean {
  if (viewer.staff) return true;
  if (viewer.parent && !privacy.showPlayerStatsToParents) return false;
  if (viewer.player && !privacy.showPlayerStatsToPlayers) return false;
  return viewer.parent || viewer.player;
}

export const EVENT_TYPES = ["training", "fixture", "friendly", "tournament", "festival", "social", "fundraising"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** A title is optional when creating an event: training is "Training", a game is "vs <opponent>" or "Match". */
export function eventTitle(type: string, title: string | null | undefined, opponent: string | null | undefined): string {
  const typed = (title ?? "").trim();
  if (typed) return typed;
  if (type === "training") return "Training";
  if (isGathering(type)) return type === "social" ? "Social" : "Fundraising";
  if ((EVENT_TYPES as readonly string[]).includes(type)) {
    const against = (opponent ?? "").trim();
    return against ? `vs ${against}` : "Match";
  }
  return "Event";
}

export interface MatchTimer {
  /** When the clock was last started, as an ISO time; null while it is stopped. */
  startedAt: string | null;
  pausedElapsedSeconds: number;
  running: boolean;
}

/** Seconds on the match clock: what was banked at the last pause plus the time since it was started. It runs on the wall clock, so it keeps going while every phone is locked. */
export function matchClockSeconds(timer: MatchTimer, nowMs: number): number {
  const banked = Math.max(0, timer.pausedElapsedSeconds || 0);
  if (!timer.running || !timer.startedAt) return banked;
  const started = new Date(timer.startedAt).getTime();
  return Number.isNaN(started) ? banked : banked + Math.max(0, Math.floor((nowMs - started) / 1000));
}

/** The clock after Start, Pause or Reset, as every phone recording the match will read it. */
export function nextMatchTimer(timer: MatchTimer, action: "start" | "pause" | "reset", nowMs: number): MatchTimer {
  if (action === "reset") return { startedAt: null, pausedElapsedSeconds: 0, running: false };
  if (action === "pause") return { startedAt: null, pausedElapsedSeconds: matchClockSeconds(timer, nowMs), running: false };
  if (timer.running && timer.startedAt) return timer;
  return { startedAt: new Date(nowMs).toISOString(), pausedElapsedSeconds: Math.max(0, timer.pausedElapsedSeconds || 0), running: true };
}

export const MATCH_EVENT_TYPES = ["goal", "assist", "save", "yellow_card", "red_card", "substitution"] as const;
export type MatchEventType = (typeof MATCH_EVENT_TYPES)[number];

/** A second yellow card for the same player in a match is recorded as a red. */
export function cardToRecord(type: MatchEventType, alreadyBooked: boolean): { type: MatchEventType; note: string | null } {
  if (type === "yellow_card" && alreadyBooked) return { type: "red_card", note: "Second yellow card (automatic red)" };
  return { type, note: null };
}

export interface ReportTeam {
  number: number;
  scored: number | null;
  conceded: number | null;
  playerOfMatchId: string | null;
}

/** The saved scores after a match report: each team's score and player of the match set or cleared, everything else on the record kept. */
export function scoresAfterReport(existing: unknown, teams: ReportTeam[]): Record<string, unknown> {
  const scores: Record<string, unknown> = existing && typeof existing === "object" && !Array.isArray(existing) ? { ...(existing as Record<string, unknown>) } : {};
  for (const team of teams) {
    const set = (key: string, value: string | null) => {
      if (value === null) delete scores[key];
      else scores[key] = value;
    };
    set(`team_${team.number}`, team.scored === null ? null : String(team.scored));
    set(`opponent_${team.number}`, team.conceded === null ? null : String(team.conceded));
    set(`potm_team_${team.number}`, team.playerOfMatchId);
  }
  return scores;
}

/** The short name drawn on the pitch for a position: "Defender Left" is DL, "Midfielder Centre Left" MCL, "Striker Centre" STC. */
export function positionShort(position: string): string {
  const words = position.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (/^goalkeeper$/i.test(words[0] ?? "")) return "GK";
  const lead = /^striker$/i.test(words[0] ?? "") ? "ST" : (words[0] ?? "").charAt(0).toUpperCase();
  return lead + words.slice(1).map((word) => word.charAt(0).toUpperCase()).join("");
}

export function positionGroup(position: string): "goalkeeper" | "defender" | "midfielder" | "forward" {
  if (/goalkeeper/i.test(position)) return "goalkeeper";
  if (/midfielder/i.test(position)) return "midfielder";
  if (/^defender/i.test(position)) return "defender";
  if (/striker|forward/i.test(position)) return "forward";
  return "midfielder";
}

export interface PickedPeriod {
  starters: { slot: number; playerId: string }[];
  substitutes: string[];
}

/** What is wrong with a period as picked, in words for the person picking it; null when it can be saved. */
export function periodProblem(period: PickedPeriod, slots: number, squad: ReadonlySet<string>): string | null {
  const seen = new Set<string>();
  const taken = new Set<number>();
  for (const starter of period.starters) {
    if (starter.slot < 0 || starter.slot >= slots) return "A player is placed in a position this formation does not have";
    if (taken.has(starter.slot)) return "Two players are placed in the same position";
    taken.add(starter.slot);
  }
  for (const id of [...period.starters.map((starter) => starter.playerId), ...period.substitutes]) {
    if (!squad.has(id)) return "A player who is not in this team's squad was picked";
    if (seen.has(id)) return "A player is picked twice in the same period";
    seen.add(id);
  }
  return null;
}

export interface PlayerViewer {
  staff: boolean;
  /** The caller's link to this player: "self", "parent" or another relationship; null with none. */
  relationship: string | null;
}

/** Who sees a player's parents and codes: staff manage them, a parent reads the list, and the player themselves sees neither. */
export function parentAccess(viewer: PlayerViewer): "manage" | "read" | "none" {
  if (viewer.staff) return "manage";
  if (viewer.relationship && viewer.relationship !== "self") return "read";
  return "none";
}

export interface StoredAttribute {
  id?: string;
  name?: string;
  group?: string;
  value?: number;
  enabled?: boolean;
}

/** New ratings laid over a player's attributes by name, each held to the 1–10 scale; attributes not named are left as they were. */
export function attributesAfterRating(
  existing: unknown,
  ratings: { name: string; value: number }[],
  /** The attributes the team rates: a rating for one the player doesn't have yet adds it. */
  team: { id: string; name: string; group: string }[] = [],
): StoredAttribute[] {
  const current = (Array.isArray(existing) ? existing : []).filter((item): item is StoredAttribute => !!item && typeof item === "object");
  const next = new Map(ratings.map((rating) => [rating.name, Math.min(10, Math.max(1, Math.round(rating.value)))]));
  const have = new Set(current.map((attribute) => attribute.name));
  const added = team.flatMap((attribute) => {
    const value = next.get(attribute.name);
    return value === undefined || have.has(attribute.name) ? [] : [{ id: attribute.id, name: attribute.name, group: attribute.group, value, enabled: true }];
  });
  return [
    ...current.map((attribute) => {
      const value = attribute.name ? next.get(attribute.name) : undefined;
      return value === undefined ? attribute : { ...attribute, value };
    }),
    ...added,
  ];
}

export interface AnalyticsInput {
  /** The team's past events in the season. */
  events: { id: string; type: string }[];
  /** A player's minutes in an event at a position, from the picked team. */
  played: { eventId: string; playerId: string; minutes: number; position: string | null; captain: boolean }[];
  /** A player who confirmed they were available for an event. */
  confirmed: { eventId: string; playerId: string }[];
  /** What Game Day recorded against a player; any kind of event counts, including kinds added later. */
  recorded: { playerId: string; type: string }[];
}

export interface PlayerAnalytics {
  playerId: string;
  appearances: number;
  minutes: number;
  captain: number;
  /** Game Day events by kind: goal, assist, save, yellow_card and so on. */
  recorded: Record<string, number>;
  positions: { position: string; minutes: number }[];
}

/**
 * A team's season in numbers. A player attended an event when they confirmed they were available or were picked and played in it,
 * counted once per event either way.
 */
export function teamAnalytics(input: AnalyticsInput) {
  const typeOf = new Map(input.events.map((event) => [event.id, event.type]));
  const players = new Map<string, PlayerAnalytics & { events: Set<string>; byPosition: Map<string, number> }>();
  const player = (id: string) => {
    let entry = players.get(id);
    if (!entry) {
      entry = { playerId: id, appearances: 0, minutes: 0, captain: 0, recorded: {}, positions: [], events: new Set(), byPosition: new Map() };
      players.set(id, entry);
    }
    return entry;
  };

  const attended = new Set<string>();
  const captained = new Set<string>();
  for (const row of input.played) {
    if (row.minutes <= 0 || !typeOf.has(row.eventId)) continue;
    const entry = player(row.playerId);
    entry.minutes += row.minutes;
    if (row.position) entry.byPosition.set(row.position, (entry.byPosition.get(row.position) ?? 0) + row.minutes);
    // Captain of a match counts once, however many periods they wore the armband.
    if (row.captain) captained.add(`${row.eventId}:${row.playerId}`);
    attended.add(`${row.eventId}:${row.playerId}`);
    entry.events.add(row.eventId);
  }
  for (const row of input.confirmed) {
    if (!typeOf.has(row.eventId)) continue;
    attended.add(`${row.eventId}:${row.playerId}`);
    player(row.playerId).events.add(row.eventId);
  }
  for (const key of captained) player(key.split(":")[1] ?? "").captain += 1;

  const gameDay = new Map<string, number>();
  for (const row of input.recorded) {
    const entry = player(row.playerId);
    entry.recorded[row.type] = (entry.recorded[row.type] ?? 0) + 1;
    gameDay.set(row.type, (gameDay.get(row.type) ?? 0) + 1);
  }

  const byType = new Map<string, number>();
  for (const key of attended) {
    const type = typeOf.get(key.split(":")[0] ?? "") ?? "unknown";
    byType.set(type, (byType.get(type) ?? 0) + 1);
  }
  const total = attended.size;

  return {
    attendance: {
      total,
      captain: captained.size,
      byType: [...byType].map(([type, count]) => ({ type, count, percent: total > 0 ? Math.round((count / total) * 100) : 0 })).sort((a, b) => b.count - a.count),
    },
    gameDay: [...gameDay].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count),
    players: [...players.values()]
      .map(({ events, byPosition, ...entry }) => ({
        ...entry,
        appearances: events.size,
        positions: [...byPosition].map(([position, minutes]) => ({ position, minutes })).sort((a, b) => b.minutes - a.minutes),
      }))
      .sort((a, b) => b.appearances - a.appearances || b.minutes - a.minutes),
  };
}

/** How far through a training plan a player is: sessions done out of sessions set, as a whole percentage. */
export function planProgress(sessions: { done: boolean }[]): { done: number; total: number; percent: number } {
  const done = sessions.filter((session) => session.done).length;
  return { done, total: sessions.length, percent: sessions.length > 0 ? Math.round((done / sessions.length) * 100) : 0 };
}

/** What is wrong with a session plan's drills, in words; null when it can be saved. */
export function sessionPlanProblem(drills: { name: string; minutes: number }[]): string | null {
  if (drills.some((drill) => drill.name.trim() === "")) return "Every drill needs a name";
  if (drills.some((drill) => !Number.isInteger(drill.minutes) || drill.minutes < 1 || drill.minutes > 180)) return "Each drill runs between 1 and 180 minutes";
  return null;
}

export const STAFF_ROLE_CHOICES = ["team_manager", "team_assistant_manager", "team_coach"] as const;
export type StaffRoleChoice = (typeof STAFF_ROLE_CHOICES)[number];

/** A staff role in the words the team uses, whichever of the two lists it was stored in. */
export function staffRoleWord(role: string): string {
  const key = role.replace(/^team_/, "");
  if (key === "manager") return "Manager";
  if (key === "assistant_manager") return "Assistant manager";
  if (key === "coach") return "Coach";
  if (key === "helper") return "Helper";
  return key.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
}

/** What each privacy switch is, and what a team that has never set it gets. The phone app and the website read the same switches. */
export const PRIVACY_SWITCHES = [
  { key: "show_scores_to_parents", label: "Parents see scores", fallback: true },
  { key: "show_scores_to_players", label: "Players see scores", fallback: true },
  { key: "show_player_stats_to_parents", label: "Parents see their player's match numbers", fallback: true },
  { key: "show_player_stats_to_players", label: "Players see their own match numbers", fallback: true },
  { key: "hide_formation_from_parents", label: "Hide the line-up from parents", fallback: true },
  { key: "hide_formation_from_players", label: "Hide the line-up from players", fallback: true },
  { key: "hide_gameday_from_parents", label: "Hide Game Day from parents", fallback: true },
  { key: "hide_gameday_from_players", label: "Hide Game Day from players", fallback: true },
  { key: "hide_setup_from_parents", label: "Hide team setup from parents", fallback: true },
  { key: "hide_setup_from_players", label: "Hide team setup from players", fallback: true },
  { key: "hide_team_selection_from_parents", label: "Hide team selection from parents", fallback: false },
  { key: "hide_match_report_from_parents", label: "Hide the match report from parents", fallback: false },
  { key: "hide_edit_button_from_parents", label: "Hide the edit button from parents", fallback: false },
  { key: "hide_delete_button_from_parents", label: "Hide the delete button from parents", fallback: false },
] as const;
export type PrivacyKey = (typeof PRIVACY_SWITCHES)[number]["key"];

/** A team's privacy switches with the website's defaults filled in for any that were never set. */
export function privacyWithDefaults(stored: Partial<Record<PrivacyKey, boolean | null>> | null): Record<PrivacyKey, boolean> {
  return Object.fromEntries(PRIVACY_SWITCHES.map((entry) => [entry.key, stored?.[entry.key] ?? entry.fallback])) as Record<PrivacyKey, boolean>;
}

export const CLUB_ROLE_CHOICES = ["club_admin", "club_chair", "club_secretary", "club_member"] as const;

/** A club role in words. */
export function clubRoleWord(role: string): string {
  if (role === "club_admin") return "Admin";
  if (role === "club_chair") return "Chair";
  if (role === "club_secretary") return "Secretary";
  if (role === "club_member") return "Member";
  return role.replace(/^club_/, "").replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
}

/** Who runs a club: its admins and chair, and a global admin. Secretaries and members see it. */
export function canManageClub(viewer: { globalAdmin: boolean; clubRoles: string[] }): boolean {
  return viewer.globalAdmin || viewer.clubRoles.some((role) => role === "club_admin" || role === "club_chair");
}

export type RepeatPattern = "weekly" | "biweekly" | "monthly";

const ymd = (date: Date) => date.toISOString().slice(0, 10);

/**
 * The days a repeating event falls on, the first being the day it starts: every week, every two weeks, or the same day each month
 * (the last day of a shorter month when the month has no such day). It ends after a number of events or on a last day, and never runs past 100.
 */
export function repeatDates(start: string, pattern: RepeatPattern, end: { occurrences: number } | { until: string }): string[] {
  const [year = 1970, month = 1, day = 1] = start.split("-").map(Number);
  const dates: string[] = [];
  for (let index = 0; index < 100; index++) {
    let date: Date;
    if (pattern === "monthly") {
      const lastDay = new Date(Date.UTC(year, month - 1 + index + 1, 0)).getUTCDate();
      date = new Date(Date.UTC(year, month - 1 + index, Math.min(day, lastDay)));
    } else {
      date = new Date(Date.UTC(year, month - 1, day + index * (pattern === "weekly" ? 7 : 14)));
    }
    const key = ymd(date);
    if ("occurrences" in end ? dates.length >= end.occurrences : key > end.until) break;
    dates.push(key);
  }
  return dates;
}

/** Whether a forecast is worth asking for: the event is today or within the next five days. */
export function forecastInReach(eventDate: string, today: string): boolean {
  const days = Math.round((Date.parse(`${eventDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days >= 0 && days <= 5;
}

export const PLAY_STYLE_CATEGORIES = ["attacker", "midfielder", "defender", "goalkeeper"] as const;
export type PlayStyleCategory = (typeof PLAY_STYLE_CATEGORIES)[number];

/** A player carries at most this many play styles, as on the website. */
export const MAX_PLAY_STYLES = 3;

/** The stored key of a new play style, made from its name: lower case, with anything but letters and digits turned into single underscores. */
export function playStyleValue(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * The play styles a player carries, read from what is stored: a JSON list, or a single key from older records.
 * Repeats and styles that no longer exist are dropped, and no more than three are kept.
 */
export function playerPlayStyles(stored: unknown, existing: Iterable<string>): string[] {
  let raw: unknown = stored;
  if (typeof stored === "string") {
    try {
      raw = JSON.parse(stored);
    } catch {
      raw = stored;
    }
  }
  const keys = Array.isArray(raw) ? raw : typeof raw === "string" && raw.trim() ? [raw.trim()] : [];
  const valid = new Set(existing);
  return [...new Set(keys.filter((key): key is string => typeof key === "string"))].filter((key) => valid.has(key)).slice(0, MAX_PLAY_STYLES);
}

/* ---------- Team set-up: kit designs, rated attributes, equipment ---------- */

export const KIT_KEYS = ["home", "away", "training", "goalkeeper"] as const;
export type KitKey = (typeof KIT_KEYS)[number];
export const KIT_PATTERNS = ["solid", "stripes", "hoops", "halves", "sash", "pinstripes", "band", "chevron", "shoulders", "fade"] as const;
export type KitPatternName = (typeof KIT_PATTERNS)[number];
export const KIT_COLLARS = ["crew", "v"] as const;
export type KitCollarName = (typeof KIT_COLLARS)[number];
export interface KitDesignShape {
  shirtColor: string;
  sleeveColor: string;
  stripeColor: string;
  shortsColor: string;
  socksColor: string;
  collarColor: string;
  pattern: KitPatternName;
  numberColor: string;
  collarStyle: KitCollarName;
  longSleeves: boolean;
}
const HEX = /^#[0-9a-fA-F]{6}$/;
const colour = (value: unknown, fallback: string) => (typeof value === "string" && HEX.test(value) ? value.toLowerCase() : fallback);

/**
 * A stored kit design with every part filled in; older designs only say whether they have stripes. A design saved before
 * numbers, collars and sleeves could be chosen gets a number that reads on its shirt, a crew neck, and long sleeves for a keeper.
 */
export function kitDesignOf(stored: unknown, which?: KitKey): KitDesignShape {
  const d = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const shirtColor = colour(d["shirtColor"], "#3b82f6");
  const named = KIT_PATTERNS.find((pattern) => pattern === d["pattern"]);
  return {
    shirtColor,
    sleeveColor: colour(d["sleeveColor"], shirtColor),
    stripeColor: colour(d["stripeColor"], "#ffffff"),
    shortsColor: colour(d["shortsColor"], "#1e40af"),
    socksColor: colour(d["socksColor"], "#1e40af"),
    collarColor: colour(d["collarColor"], "#ffffff"),
    pattern: named ?? (d["hasStripes"] === true ? "stripes" : "solid"),
    numberColor: colour(d["numberColor"], readableOn(shirtColor)),
    collarStyle: KIT_COLLARS.find((collar) => collar === d["collarStyle"]) ?? "crew",
    longSleeves: typeof d["longSleeves"] === "boolean" ? d["longSleeves"] : which === "goalkeeper",
  };
}

/** The words for families on an event. The website's form has two boxes, a description and notes; the phone shows them as one. */
export function eventNotes(description: string | null, notes: string | null): string | null {
  const said = [description, notes].map((text) => (text ?? "").trim()).filter(Boolean);
  return [...new Set(said)].join("\n\n") || null;
}

export interface TeamTime {
  /** "Pumas" or "Team 2"; null when one line is for everyone. */
  label: string | null;
  meetTime: string | null;
  startTime: string | null;
}

/** When to meet and when it starts: one line for everyone, or a line for each team when a club's teams play at different times. */
export function teamTimes(
  event: { start_time: string | null; meeting_time: string | null },
  teams: readonly { team_number: number; start_time: string | null; meeting_time: string | null }[],
  labels: ReadonlyMap<number, string>,
): TeamTime[] {
  const clock = (time: string | null) => (time ? time.slice(0, 5) : null);
  const lines = [...teams]
    .sort((a, b) => a.team_number - b.team_number)
    .map((team) => ({ label: labels.get(team.team_number) ?? `Team ${team.team_number}`, meetTime: clock(team.meeting_time ?? event.meeting_time), startTime: clock(team.start_time ?? event.start_time) }));
  const same = lines.every((line) => line.meetTime === lines[0]!.meetTime && line.startTime === lines[0]!.startTime);
  if (lines.length > 1 && !same) return lines;
  // One line for everyone: the event's own times win, because that is what a coach changes.
  return [{ label: null, meetTime: clock(event.meeting_time) ?? lines[0]?.meetTime ?? null, startTime: clock(event.start_time) ?? lines[0]?.startTime ?? null }];
}

/** The kits a team's line-up is drawn in: the one chosen for the event (home when none is), and the keeper's. */
export function lineupKits(stored: unknown, chosen: string | null): { kit: KitDesignShape; keeperKit: KitDesignShape } {
  const designs = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const which = KIT_KEYS.find((key) => key === chosen) ?? "home";
  return { kit: kitDesignOf(designs[which], which), keeperKit: kitDesignOf(designs["goalkeeper"], "goalkeeper") };
}

/** A team's home kit, or null where nobody has designed one: a made-up blue shirt isn't theirs. */
export function designedKit(stored: unknown): KitDesignShape | null {
  const home = stored && typeof stored === "object" ? (stored as Record<string, unknown>)["home"] : null;
  return home && typeof home === "object" ? kitDesignOf(home, "home") : null;
}

/** What is stored for a design: the website still reads `hasStripes` on older screens. */
export function kitDesignToStore(design: KitDesignShape) {
  return { ...design, hasStripes: design.pattern === "stripes" };
}

export const ATTRIBUTE_GROUPS = ["goalkeeping", "technical", "physical", "mental"] as const;
export type AttributeGroup = (typeof ATTRIBUTE_GROUPS)[number];
export interface RatedAttribute {
  id: string;
  name: string;
  enabled: boolean;
}

/** The attributes a team rates, by group; a team that never chose gets the standard list, all on. */
export function teamAttributeGroups(
  stored: unknown,
  standard: readonly { id: string; name: string; group: string }[],
): { group: AttributeGroup; items: RatedAttribute[] }[] {
  const saved = stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Record<string, unknown>) : null;
  return ATTRIBUTE_GROUPS.map((group) => {
    const list = saved?.[group];
    const items: RatedAttribute[] = Array.isArray(list)
      ? list.flatMap((entry) => {
          const e = entry as Record<string, unknown> | null;
          return e && typeof e["id"] === "string" && typeof e["name"] === "string" ? [{ id: e["id"], name: e["name"], enabled: e["enabled"] !== false }] : [];
        })
      : standard.filter((entry) => entry.group === group).map((entry) => ({ id: entry.id, name: entry.name, enabled: true }));
    return { group, items };
  });
}

export const EQUIPMENT_CONDITIONS = ["excellent", "good", "fair", "poor"] as const;
export const HEADER_DISPLAYS = ["logo_and_name", "logo_only", "none", "custom_image"] as const;

/** What a coach rates a player on: the attributes the team has switched on, each with the player's rating so far, if any. */
export function attributesToRate(
  playerStored: unknown,
  teamGroups: { group: string; items: RatedAttribute[] }[],
): { id: string; group: string; name: string; value: number | null }[] {
  const rated = new Map<string, number>();
  for (const item of Array.isArray(playerStored) ? playerStored : []) {
    const a = item as StoredAttribute | null;
    if (a && typeof a.name === "string" && typeof a.value === "number") rated.set(a.name, a.value);
  }
  return teamGroups.flatMap((entry) => entry.items.filter((item) => item.enabled).map((item) => ({ id: item.id, group: entry.group, name: item.name, value: rated.get(item.name) ?? null })));
}

/** The roles a club official can hold, as the club's officials list stores them. */
export const OFFICIAL_ROLES = ["admin", "chair", "secretary"] as const;

/** A club official's role in words. */
export function officialRoleWord(role: string): string {
  if (role === "admin") return "Club admin";
  if (role === "chair") return "Club chair";
  if (role === "secretary") return "Club secretary";
  return role.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
}

export const PLAYING_FORMATS = ["5-a-side", "7-a-side", "9-a-side", "11-a-side"] as const;
export const BOOKABLE_UNITS = ["hours", "sessions", "days"] as const;
export const BOOKING_TYPES = ["training", "match", "other"] as const;

/**
 * A club's teams and players counted by age group, youngest first ("U8" before "U12");
 * a team with no age group counts under "Unspecified", which comes last.
 */
export function clubAgeGroups(teams: { id: string; ageGroup: string | null }[], playerTeamIds: string[]): { ageGroup: string; teams: number; players: number }[] {
  const groups = new Map<string, { teams: number; players: number }>();
  for (const team of teams) {
    const key = team.ageGroup?.trim() || "Unspecified";
    const group = groups.get(key) ?? { teams: 0, players: 0 };
    group.teams += 1;
    group.players += playerTeamIds.filter((id) => id === team.id).length;
    groups.set(key, group);
  }
  const order = (name: string) => Number.parseInt(name.replace(/\D/g, ""), 10) || 999;
  return [...groups.entries()].map(([ageGroup, count]) => ({ ageGroup, ...count })).sort((a, b) => order(a.ageGroup) - order(b.ageGroup) || a.ageGroup.localeCompare(b.ageGroup));
}

/** Whether a booking from start to finish overlaps one already on that facility that day. Back-to-back bookings do not clash. */
export function bookingClash(existing: { startTime: string; endTime: string }[], next: { startTime: string; endTime: string }): boolean {
  const clock = (time: string) => time.slice(0, 5);
  return existing.some((booking) => clock(next.startTime) < clock(booking.endTime) && clock(booking.startTime) < clock(next.endTime));
}

/* ---------- Player cards ---------- */

/** The card's looks, by the keys players are stored with. */
export const CARD_DESIGNS = ["goldBallon", "orangeStadium", "blueChampions", "pinkVortex", "redCrystal", "galaxyGems"] as const;
export type CardDesign = (typeof CARD_DESIGNS)[number];
const OUTFIELD_RATINGS = ["PAC", "SHO", "PAS", "DRI", "DEF", "PHY"] as const;
const KEEPER_RATINGS = ["DIV", "HAN", "KIC", "REF", "SPE", "POS"] as const;
export const RATING_KEYS = [...OUTFIELD_RATINGS, ...KEEPER_RATINGS] as const;

export const cardDesignOf = (stored: unknown): CardDesign => CARD_DESIGNS.find((design) => design === stored) ?? "goldBallon";

/** The six ratings a card carries: a keeper's differ from everyone else's. Null where nobody has set one. */
export function cardRatings(stored: unknown, goalkeeper: boolean): { key: string; value: number | null }[] {
  const saved = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  return (goalkeeper ? KEEPER_RATINGS : OUTFIELD_RATINGS).map((key) => {
    const value = Number(saved[key]);
    return { key, value: Number.isFinite(value) && value > 0 ? Math.min(99, Math.round(value)) : null };
  });
}

/** Whole years between a birthday and a day, both "YYYY-MM-DD"; null when the birthday can't be read. */
export function ageOn(born: string | null, day: string): number | null {
  if (!born || !/^\d{4}-\d{2}-\d{2}/.test(born)) return null;
  const years = Number(day.slice(0, 4)) - Number(born.slice(0, 4)) - (day.slice(5, 10) < born.slice(5, 10) ? 1 : 0);
  return years >= 0 && years < 120 ? years : null;
}

/** The sizes on a player's record, one for each kit item; the name for the shirt is kept beside them and is not a size. */
export function kitSizesOf(stored: unknown): { item: string; size: string }[] {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return [];
  return Object.entries(stored as Record<string, unknown>)
    .filter((entry): entry is [string, string] => entry[0] !== "nameOnShirt" && typeof entry[1] === "string" && entry[1].trim() !== "")
    .map(([item, size]) => ({ item, size: size.trim() }));
}

/** Today in the UK, where every club is, for a request that doesn't carry the phone's own day. */
export const ukToday = (now: Date = new Date()): string => now.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
