// The club rules the phone app's operations apply. Pure functions, shared with the tests in src/test.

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
