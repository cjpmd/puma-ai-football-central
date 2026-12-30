// Reading and saving tactics, for the website and the phone's operations alike. Who may do what is the database's rule
// (supabase/tests/academy/tactics.sql checks it): a team's tactics are its staff's, and a match's reach players and parents
// only one by one, once somebody has shared them.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/integrations/supabase/types";
import type { DrillBoard } from "@/lib/drill-board";
import { readBoard } from "@/lib/drill-board-schema";
import { readPeriod, type SavedPeriod } from "@/lib/line-up";
import { lineupKits } from "@/lib/phone-rules";
import { buildTactic, formatFor, type Jobs, LINES, READY, shapesFor, type TacticKit, type TacticLineup } from "@/lib/tactics";

type Db = SupabaseClient<Database>;

/** What a tactic says and shows, wherever it is kept. */
export interface TacticDraft {
  name: string;
  message: string;
  jobs: Jobs;
  format: string | null;
  shape: string | null;
  board: DrillBoard;
  /** The ready-made tactic this is and the shape it faces, until somebody changes the drawing. */
  ready?: string | null;
  against?: string | null;
}
export interface SavedTactic extends TacticDraft {
  id: string;
}
export interface MatchTactic extends SavedTactic {
  shared: boolean;
  place: number;
  /** Still as it came, so it can be laid out again in another shape. */
  redraws: boolean;
}

export const FROM = [
  { value: "now", label: "As soon as they're shared" },
  { value: "evening", label: "6pm the evening before" },
  { value: "meeting", label: "At the meeting time" },
] as const;
export type From = (typeof FROM)[number]["value"];
/** Three is about what a team remembers. */
export const PLENTY = 3;

const COLUMNS = "id, name, message, jobs, game_format, shape, board";
interface Row { id: string; name: string; message: string; jobs: Json; game_format: string | null; shape: string | null; board: Json }

export const readJobs = (value: unknown): Jobs => {
  const given = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(LINES.flatMap(({ key }) => (typeof given[key] === "string" && given[key].trim() ? [[key, given[key].trim()]] : [])));
};
const tacticOf = (row: Row): SavedTactic[] => {
  const board = readBoard(row.board);
  // One made with something this version can't draw is left out, rather than taking the others with it.
  return board ? [{ id: row.id, name: row.name, message: row.message, jobs: readJobs(row.jobs), format: row.game_format, shape: row.shape, board }] : [];
};
const rowOf = ({ board: { kits: _worn, ...board }, ...draft }: TacticDraft) => ({
  name: draft.name.trim(),
  message: draft.message.trim(),
  jobs: readJobs(draft.jobs) as Json,
  game_format: draft.format,
  shape: draft.shape,
  // The kit is put on to be looked at, and follows the match: it isn't saved.
  board: board as unknown as Json,
});
const REFUSED = "Only the team's staff can do this";
const changed = (found: { data: { id: string }[] | null; error: unknown }) => {
  if (found.error) throw found.error;
  if (!found.data?.length) throw new Error(REFUSED);
  return found.data[0]!.id;
};

/* ---------- the team's own ---------- */

export async function loadTactics(db: Db, teamId: string): Promise<SavedTactic[]> {
  const found = await db.from("tactics").select(COLUMNS).eq("team_id", teamId).order("name").order("id").limit(300);
  if (found.error) throw found.error;
  return found.data.flatMap(tacticOf);
}

export async function saveTactic(db: Db, teamId: string, draft: TacticDraft, id: string | null = null): Promise<string> {
  const row = { ...rowOf(draft), updated_at: new Date().toISOString() };
  return changed(id ? await db.from("tactics").update(row).eq("id", id).eq("team_id", teamId).select("id") : await db.from("tactics").insert({ ...row, team_id: teamId }).select("id"));
}

export async function removeTactic(db: Db, id: string): Promise<void> {
  changed(await db.from("tactics").delete().eq("id", id).select("id"));
}

/* ---------- in a match ---------- */

export interface MatchPlan {
  event: { id: string; teamId: string; title: string; opponent: string | null; date: string; startTime: string | null; meetTime: string | null; type: string };
  format: string;
  /** Runs the team, so may add, change and share. */
  manages: boolean;
  from: From;
  tactics: MatchTactic[];
  lineup: TacticLineup | null;
  /** What the team wears in this match. */
  kit: TacticKit;
}



/** The picked team the names come from: the one the viewer's own player starts in, or else the first. */
export function lineupFrom(rows: readonly SavedPeriod[], format: string, own: readonly string[], who: (id: string) => { name: string; number: number | null } | null): TacticLineup | null {
  const formations = shapesFor(format);
  const periods = [...rows].sort((a, b) => (a.team_number ?? 1) - (b.team_number ?? 1) || a.period_number - b.period_number).map((row) => readPeriod(row, formations)).filter((period) => period.starters.length > 0);
  const period = periods.find((one) => one.starters.some((starter) => own.includes(starter.playerId))) ?? periods[0];
  const size = formations.find((one) => one.id === period?.formation)?.positions.length;
  if (!period || !size) return null;
  const at = Array.from({ length: size }, (_, slot) => period.starters.find((one) => one.slot === slot)?.playerId ?? null);
  return {
    shape: period.formation,
    names: at.map((id) => (id ? (who(id)?.name ?? null) : null)),
    numbers: at.map((id) => (id ? (who(id)?.number ?? null) : null)),
    mine: at.flatMap((id, slot) => (id && own.includes(id) ? [slot] : [])),
  };
}

/** A match's tactics as this person may see them, or null when there is no such match for them. `own` are their linked players. */
export async function loadMatchPlan(db: Db, eventId: string, own: readonly string[], nameOf: (player: { id: string; name: string; team_id: string }) => string): Promise<MatchPlan | null> {
  const [event, level, tactics] = await Promise.all([
    db.from("events").select("id, team_id, title, opponent, date, start_time, meeting_time, event_type, game_format, kit_selection, tactics_from").eq("id", eventId).maybeSingle(),
    db.rpc("match_plan_level", { p_event: eventId }),
    db.from("event_tactics").select(`${COLUMNS}, shared, place, ready, against`).eq("event_id", eventId).order("place").order("created_at").order("id").limit(50),
  ]);
  for (const read of [event, level, tactics]) if (read.error) throw read.error;
  if (!event.data) return null;
  const { team_id: teamId } = event.data;
  const items = (tactics.data ?? []).flatMap((row) => tacticOf(row).map((one) => ({ ...one, shared: row.shared, place: row.place, redraws: !!row.ready, ready: row.ready, against: row.against })));
  const team = await db.from("teams").select("game_format, kit_designs").eq("id", teamId).maybeSingle();
  if (team.error) throw team.error;
  const format = formatFor(event.data.game_format ?? team.data?.game_format);
  // The line-up has its own rule: whoever may not see it gets no rows, and so no names.
  const picked = items.length ? await db.from("event_selections").select("team_id, team_number, period_number, formation, duration_minutes, captain_id, performance_category_id, player_positions, substitute_players, staff_selection").eq("event_id", eventId).eq("team_id", teamId) : null;
  if (picked?.error) throw picked.error;
  const rows = (picked?.data ?? []) as unknown as SavedPeriod[];
  const ids = [...new Set(rows.flatMap((row) => (Array.isArray(row.player_positions) ? (row.player_positions as { playerId?: string; player_id?: string }[]) : []).flatMap((spot) => spot.playerId ?? spot.player_id ?? [])))];
  const players = ids.length ? await db.from("players").select("id, name, squad_number, team_id").in("id", ids) : null;
  if (players?.error) throw players.error;
  const byId = new Map((players?.data ?? []).map((player) => [player.id, player]));
  const from = FROM.find((one) => one.value === event.data!.tactics_from)?.value ?? "now";
  return {
    event: { id: eventId, teamId, title: event.data.title, opponent: event.data.opponent, date: event.data.date, startTime: event.data.start_time?.slice(0, 5) ?? null, meetTime: event.data.meeting_time?.slice(0, 5) ?? null, type: event.data.event_type },
    format,
    manages: level.data === 3,
    from,
    tactics: items,
    kit: lineupKits(team.data?.kit_designs, event.data.kit_selection),
    lineup: lineupFrom(rows, format, own, (id) => {
      const player = byId.get(id);
      return player ? { name: nameOf(player), number: player.squad_number } : null;
    }),
  };
}

/** Puts a copy into a match, last, and seen by the coaches alone. */
export async function addToMatch(db: Db, eventId: string, draft: TacticDraft): Promise<string> {
  const last = await db.from("event_tactics").select("place").eq("event_id", eventId).order("place", { ascending: false }).limit(1);
  if (last.error) throw last.error;
  return changed(await db.from("event_tactics").insert({ ...rowOf(draft), event_id: eventId, ready: draft.ready ?? null, against: draft.against ?? null, place: (last.data[0]?.place ?? 0) + 1, shared: false }).select("id"));
}

export async function changeInMatch(db: Db, id: string, change: { message?: string; shared?: boolean; draft?: TacticDraft }): Promise<void> {
  changed(
    await db
      .from("event_tactics")
      .update({
        // A changed drawing is the coach's own: it is never laid out again over what they did.
        ...(change.draft ? { ...rowOf(change.draft), ready: null, against: null } : {}),
        ...(change.message === undefined ? {} : { message: change.message.trim() }),
        ...(change.shared === undefined ? {} : { shared: change.shared }),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id"),
  );
}

/** Lays the ready-made tactics nobody has changed out again in the line-up's shape, so each player stands where they were picked. */
export async function redrawInMatch(db: Db, plan: MatchPlan): Promise<void> {
  const shape = plan.lineup?.shape;
  if (!shape) return;
  for (const tactic of plan.tactics) {
    const ready = READY.find((one) => one.id === tactic.ready);
    if (!ready || tactic.shape === shape) continue;
    const board = buildTactic(ready, plan.format, shape, tactic.against);
    changed(await db.from("event_tactics").update({ board: board as unknown as Json, shape, game_format: plan.format, updated_at: new Date().toISOString() }).eq("id", tactic.id).select("id"));
  }
}
/** The ones the button above would put right. */
export const toRedraw = (plan: MatchPlan) => (plan.lineup ? plan.tactics.filter((one) => one.redraws && one.shape !== plan.lineup!.shape) : []);

/** The formation the team last played at this size of game, to start from. */
export async function lastShape(db: Db, teamId: string, format: string): Promise<string | null> {
  const known = shapesFor(format).map((one) => one.id);
  const found = await db.from("event_selections").select("formation").eq("team_id", teamId).in("formation", known).order("created_at", { ascending: false }).limit(1);
  // Only somewhere to start: without it the first shape will do.
  return found.data?.[0]?.formation ?? null;
}

export async function takeFromMatch(db: Db, id: string): Promise<void> {
  changed(await db.from("event_tactics").delete().eq("id", id).select("id"));
}

export async function orderInMatch(db: Db, ids: readonly string[]): Promise<void> {
  for (const [index, id] of ids.entries()) changed(await db.from("event_tactics").update({ place: index + 1 }).eq("id", id).select("id"));
}

export async function setFrom(db: Db, eventId: string, from: From): Promise<void> {
  changed(await db.from("events").update({ tactics_from: from }).eq("id", eventId).select("id"));
}

/** One tactic of a match, to change. */
export async function loadOneInMatch(db: Db, id: string): Promise<(SavedTactic & { eventId: string }) | null> {
  const found = await db.from("event_tactics").select(`${COLUMNS}, event_id`).eq("id", id).maybeSingle();
  if (found.error) throw found.error;
  const [tactic] = found.data ? tacticOf(found.data) : [];
  return tactic && found.data ? { ...tactic, eventId: found.data.event_id } : null;
}

export async function loadOne(db: Db, id: string): Promise<(SavedTactic & { teamId: string }) | null> {
  const found = await db.from("tactics").select(`${COLUMNS}, team_id`).eq("id", id).maybeSingle();
  if (found.error) throw found.error;
  const [tactic] = found.data ? tacticOf(found.data) : [];
  return tactic && found.data ? { ...tactic, teamId: found.data.team_id } : null;
}
