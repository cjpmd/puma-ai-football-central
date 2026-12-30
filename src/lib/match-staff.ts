import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { goingFromStatus, staffRoleWord } from "@/lib/phone-rules";

/** One of the team's staff, as an event is staffed from: `id` is what `event_selections.staff_selection` holds. */
export interface StaffChoice {
  id: string;
  name: string;
  roleLabel: string;
  /** Their account, when they have one. */
  userId: string | null;
  going: boolean | null;
}

type Listed = Database["public"]["Functions"]["get_consolidated_team_staff"]["Returns"][number];

/** Somebody with a staff record and a place in the team is listed twice: once here, by the record, as the website does. */
export function onePerPerson(rows: readonly Listed[]): Listed[] {
  const people = new Map<string, Listed>();
  for (const row of rows) {
    const key = row.user_id || row.email?.toLowerCase() || row.id;
    if (!people.has(key) || row.source_type === "team_staff") people.set(key, row);
  }
  return [...people.values()];
}

/** The staff who can be put down for an event, first names first, each with their own reply. */
export async function staffFor(supabase: SupabaseClient<Database>, teamId: string, eventId: string): Promise<StaffChoice[]> {
  const [listed, replies] = await Promise.all([
    supabase.rpc("get_consolidated_team_staff", { p_team_id: teamId }),
    supabase.from("event_availability").select("user_id, status").eq("event_id", eventId).eq("role", "staff"),
  ]);
  if (listed.error) throw listed.error;
  if (replies.error) throw replies.error;
  const said = new Map(replies.data.map((row) => [row.user_id, goingFromStatus(row.status)]));
  const people = onePerPerson(listed.data);
  const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
  return people
    .map((row) => ({
      id: row.id,
      // Two of the same first name are told apart by the whole name.
      name: people.filter((other) => first(other.name) === first(row.name)).length > 1 ? row.name : first(row.name),
      roleLabel: staffRoleWord(row.role),
      userId: row.user_id || null,
      going: row.user_id ? (said.get(row.user_id) ?? null) : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The ids saved in a `staff_selection`, whichever screen wrote it. */
export const staffIds = (saved: unknown): string[] =>
  (Array.isArray(saved) ? (saved as { staffId?: unknown; id?: unknown }[]) : []).flatMap((one) => {
    const id = one?.staffId ?? one?.id;
    return typeof id === "string" ? [id] : [];
  });

/** Starts a waiting reply for people newly put down, so that they are asked. The team is saved whether or not this works. */
export async function askStaff(supabase: SupabaseClient<Database>, eventId: string, people: readonly StaffChoice[]): Promise<void> {
  const accounts = people.flatMap((person) => person.userId ?? []);
  if (accounts.length === 0) return;
  const there = await supabase.from("event_availability").select("user_id").eq("event_id", eventId).eq("role", "staff").in("user_id", accounts);
  const known = new Set((there.data ?? []).map((row) => row.user_id));
  const waiting = accounts.filter((account) => !known.has(account));
  if (there.error || waiting.length === 0) return;
  const added = await supabase.from("event_availability").insert(waiting.map((account) => ({ event_id: eventId, user_id: account, role: "staff", status: "pending" })));
  if (added.error) console.error("staff not asked", added.error.message);
}
