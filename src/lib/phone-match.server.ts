// Reads a match for Game Day and the match report: the teams picked for it, the clock and what has been recorded.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { loadCaller, playerNames, requireTeamStaff } from "./phone-data.server";
import { lineupKits } from "./phone-rules";
import { squadFor } from "./squad";

type Db = SupabaseClient<Database>;

interface Placed {
  playerId?: string;
  player_id?: string;
  position?: string;
  abbreviation?: string;
  isSubstitute?: boolean;
  x?: number;
  y?: number;
}

const num = (value: unknown) => {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

/** The event with its team's staff confirmed as the caller; Game Day and the report are the staff's. */
export async function loadMatchEvent(supabase: Db, userId: string, eventId: string) {
  const found = await supabase
    .from("events")
    .select(
      "id, team_id, title, opponent, event_type, date, scores, coach_notes, event_staff_notes(notes), match_timer_started_at, match_timer_paused_elapsed_seconds, match_timer_is_running, game_format, kit_selection",
    )
    .eq("id", eventId)
    .maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) throw apiError(404, "Event not found");
  requireTeamStaff(await loadCaller(supabase, userId), found.data.team_id);
  return found.data;
}

export async function loadMatch(supabase: Db, userId: string, eventId: string) {
  const event = await loadMatchEvent(supabase, userId, eventId);
  const [selections, squad, recorded, shown, team] = await Promise.all([
    supabase
      .from("event_selections")
      .select("team_id, team_number, period_number, formation, player_positions, substitute_players, captain_id, duration_minutes, performance_category_id")
      .eq("event_id", eventId)
      .order("team_number")
      .order("period_number"),
    squadFor(supabase, event.team_id, eventId).then((squad) => supabase.from("players").select("id, name, squad_number, team_id, type").in("id", squad.all)),
    supabase.from("match_events").select("id, player_id, event_type, minute, period_number, notes, created_at").eq("event_id", eventId).order("created_at"),
    playerNames(supabase, [event.team_id], "picking"),
    supabase.from("teams").select("name, game_format, kit_designs").eq("id", event.team_id).maybeSingle(),
  ]);
  if (selections.error) throw selections.error;
  if (squad.error) throw squad.error;
  if (recorded.error) throw recorded.error;
  if (team.error) throw team.error;

  const categoryIds = [...new Set(selections.data.map((row) => row.performance_category_id).filter((id): id is string => !!id))];
  const categories = categoryIds.length > 0 ? await supabase.from("performance_categories").select("id, name").in("id", categoryIds) : { data: [], error: null };
  if (categories.error) throw categories.error;

  const byId = new Map(squad.data.map((player) => [player.id, { ...player, name: shown(player) }]));
  const scores = (event.scores && typeof event.scores === "object" ? event.scores : {}) as Record<string, unknown>;
  const picked = selections.data.map((row) => ({ ...row, team_number: row.team_number ?? 1 }));
  const numbers = [...new Set(picked.map((row) => row.team_number))];
  if (numbers.length === 0) numbers.push(1);

  const teams = numbers.map((number) => {
    const rows = picked.filter((row) => row.team_number === number);
    const category = categories.data.find((entry) => entry.id === rows[0]?.performance_category_id)?.name;
    const potm = scores[`potm_team_${number}`];
    return {
      number,
      label: category ?? (numbers.length > 1 ? `Team ${number}` : "Team"),
      scored: num(scores[`team_${number}`]),
      conceded: num(scores[`opponent_${number}`]),
      playerOfMatchId: typeof potm === "string" && potm !== "" ? potm : null,
      periods: rows.map((row) => {
        const placed = (Array.isArray(row.player_positions) ? row.player_positions : []) as Placed[];
        const starters = placed.flatMap((spot) => {
          const player = byId.get(spot.playerId ?? spot.player_id ?? "");
          return player && !spot.isSubstitute
            ? [{ id: player.id, name: player.name, squadNumber: player.squad_number, position: spot.abbreviation ?? spot.position ?? "", x: typeof spot.x === "number" ? spot.x : 50, y: typeof spot.y === "number" ? spot.y : 50, goalkeeper: player.type === "goalkeeper" }]
            : [];
        });
        const substitutes = (Array.isArray(row.substitute_players) ? (row.substitute_players as unknown[]) : []).flatMap((id) => {
          const player = typeof id === "string" ? byId.get(id) : undefined;
          return player ? [{ id: player.id, name: player.name, squadNumber: player.squad_number, position: "", x: 50, y: 50, goalkeeper: player.type === "goalkeeper" }] : [];
        });
        return { number: row.period_number, formation: row.formation, minutes: row.duration_minutes, captainId: row.captain_id, starters, substitutes };
      }),
    };
  });

  return {
    eventId: event.id,
    opponent: event.opponent?.trim() || event.title,
    date: event.date,
    timer: {
      startedAt: event.match_timer_started_at,
      pausedElapsedSeconds: event.match_timer_paused_elapsed_seconds,
      running: event.match_timer_is_running,
    },
    // The server's clock at the moment it answered, so a phone whose own clock is off still shows the right minute.
    serverTime: new Date().toISOString(),
    look: {
      teamName: team.data?.name ?? "",
      gameFormat: event.game_format ?? team.data?.game_format ?? null,
      ...lineupKits(team.data?.kit_designs, event.kit_selection),
    },
    teams,
    // With no team picked yet, the report can still name anyone in the squad.
    squad: [...byId.values()].map((player) => ({ id: player.id, name: player.name, squadNumber: player.squad_number })).sort((a, b) => a.squadNumber - b.squadNumber),
    events: recorded.data.map((row) => {
      let playerOnId: string | null = null;
      let note = row.notes;
      if (row.event_type === "substitution" && row.notes) {
        try {
          const parsed = JSON.parse(row.notes) as { playerOnId?: string };
          playerOnId = typeof parsed.playerOnId === "string" ? parsed.playerOnId : null;
          note = null;
        } catch {
          // An older note in plain words stays as it was written.
        }
      }
      return {
        id: row.id,
        type: row.event_type,
        playerId: row.player_id,
        playerName: byId.get(row.player_id)?.name ?? "Player",
        playerOnId,
        playerOnName: playerOnId ? (byId.get(playerOnId)?.name ?? "Player") : null,
        minute: row.minute,
        period: row.period_number,
        note,
      };
    }),
    coachNotes: event.coach_notes ?? "",
    staffNotes: event.event_staff_notes?.notes ?? "",
  };
}

/** After a goal is added or taken away, the score follows the goals recorded, as on the website; a failure here never loses the event itself. */
export async function refreshAfterMatchEvent(supabase: Db, eventId: string, goal: boolean): Promise<void> {
  const stats = await supabase.rpc("update_event_player_stats", { event_uuid: eventId });
  if (stats.error) console.error("player stats not refreshed", stats.error.message);
  if (!goal) return;
  const counted = await supabase.rpc("calculate_event_score", { event_uuid: eventId });
  if (counted.error || !counted.data || typeof counted.data !== "object") {
    console.error("score not recounted", counted.error?.message);
    return;
  }
  const current = await supabase.from("events").select("scores").eq("id", eventId).maybeSingle();
  if (current.error) return;
  const scores = (current.data?.scores && typeof current.data.scores === "object" ? { ...(current.data.scores as Record<string, unknown>) } : {}) as Record<string, unknown>;
  const fresh = counted.data as Record<string, unknown>;
  for (const key of ["team_1", "team_2"]) if (fresh[key] !== undefined) scores[key] = fresh[key];
  const saved = await supabase.from("events").update({ scores: scores as Json }).eq("id", eventId);
  if (saved.error) console.error("score not saved", saved.error.message);
}
