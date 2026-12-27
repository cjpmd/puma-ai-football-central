import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, Json } from "@/integrations/supabase/types";

/** Every column of a player's record that the whole squad may read. Asking for "*" is refused by the database. */
export const PLAYER_COLUMNS =
  "id, team_id, name, squad_number, type, availability, status, kit_sizes, fun_stats, play_style, card_design_id, photo_url, performance_category_id, subscription_type, subscription_status, leave_date, parent_id, created_at, updated_at";

/** For the team's staff, the player and their family. Empty for anyone else. */
export interface PlayerDetails {
  date_of_birth: string | null;
  comments: Json;
  objectives: Json;
  /** Coaches' ratings. */
  attributes: Json;
  performance_summary: Json;
  /** Season totals: games, minutes, positions, goals. */
  match_stats: Json;
  /** Staff only. */
  leave_comments: string | null;
}

/**
 * Adds date of birth, coaches' comments, objectives, ratings and season totals to players already read. Throws when they can't be read:
 * a screen that saved an empty list back would wipe a coach's comments.
 */
export async function withPlayerDetails<T extends { id: string }>(db: SupabaseClient<Database>, players: readonly T[]): Promise<(T & PlayerDetails)[]> {
  if (players.length === 0) return [];
  const found = await db.rpc("player_details", { p_players: players.map((player) => player.id) });
  if (found.error) throw found.error;
  const byId = new Map(found.data.map((row) => [row.player_id, row]));
  return players.map((player) => {
    const row = byId.get(player.id);
    return {
      ...player,
      date_of_birth: row?.date_of_birth ?? null,
      comments: row?.comments ?? [],
      objectives: row?.objectives ?? [],
      attributes: row?.attributes ?? [],
      performance_summary: row?.performance_summary ?? null,
      match_stats: row?.match_stats ?? null,
      leave_comments: row?.leave_comments ?? null,
    };
  });
}

export const withDetails = async <T extends { id: string }>(db: SupabaseClient<Database>, player: T): Promise<T & PlayerDetails> => (await withPlayerDetails(db, [player]))[0]!;
