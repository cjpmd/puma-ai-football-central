import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

/** Whether a team shows its players as cards. On until the team's staff turn it off, and while the database has no such setting yet. */
export async function teamShowsCards(supabase: Db, teamId: string): Promise<boolean> {
  const team = await supabase.from("teams").select("player_cards").eq("id", teamId).maybeSingle();
  // 42703: the column has not been added to this database yet.
  if (team.error && team.error.code !== "42703") throw team.error;
  return team.data?.player_cards ?? true;
}

/** Turns a team's cards on or off. False when the database lets this person change nothing. The cards' ratings and designs are kept. */
export async function setTeamShowsCards(supabase: Db, teamId: string, on: boolean): Promise<boolean> {
  const saved = await supabase.from("teams").update({ player_cards: on }).eq("id", teamId).select("id");
  if (saved.error) throw saved.error;
  return saved.data.length > 0;
}
