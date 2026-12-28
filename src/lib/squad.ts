import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

/**
 * Who a team has for an event: its own squad and anyone called up to it from another squad of its academy, plus people
 * recorded there who have since moved on, so that an old result keeps its names. Read players by these ids, never by
 * `team_id` alone, wherever an event is picked, played or looked back on.
 */
export interface EventSquad {
  /** Everyone with a place in the event's record. */
  all: string[];
  /** Those who can be picked now. */
  pickable: string[];
  /** The main squad of each person called up from another one. */
  from: Map<string, string>;
}

export async function squadFor(supabase: SupabaseClient<Database>, teamId: string, eventId?: string): Promise<EventSquad> {
  const found = await supabase.rpc('squad_for', { p_team: teamId, ...(eventId ? { p_event: eventId } : {}) });
  if (found.error) throw found.error;
  return {
    all: found.data.map((row) => row.player_id),
    pickable: found.data.filter((row) => row.pickable).map((row) => row.player_id),
    from: new Map(found.data.flatMap((row) => (row.pickable && (row.from_team as string | null) ? [[row.player_id, row.from_team]] : []))),
  };
}

/** What the calendar reads: these teams' events, and the ones a child in them is called up to with another squad. */
export const teamsOrCallUps = (teamIds: string[], callUps: { eventId: string }[]): string =>
  [`team_id.in.(${teamIds.join(',')})`, ...(callUps.length ? [`id.in.(${callUps.map((call) => call.eventId).join(',')})`] : [])].join(',');
