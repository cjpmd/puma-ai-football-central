import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { isAccountReplyClash } from "@/lib/phone-rules";

/**
 * Saves a new reply for a player. One account may hold one reply per event, so a parent's second child in the
 * same event is saved without an owning account: the reply belongs to the player and is found by the player.
 */
export async function insertPlayerAvailability(row: TablesInsert<"event_availability">) {
  const first = await supabase.from("event_availability").insert(row);
  if (!isAccountReplyClash(first.error)) return first;
  return supabase.from("event_availability").insert({ ...row, user_id: null });
}
