import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import type { ScoutCheck } from '@/lib/academy/scouting';

/** Reads and writes for scouts, visits, open sessions and squad needs. Each one throws when the database says no. Players followed and their reports are in core.ts. */

export type Need = Tables<'academy_needs'>;
export type OpenSession = Tables<'academy_open_sessions'>;
export type Visit = Tables<'academy_scout_visits'> & { prospectIds: string[] };
export type Scout = Database['public']['Functions']['academy_scout_list']['Returns'][number];

interface Answer<T> {
  data: T;
  error: { message: string } | null;
}
function must<T>(answer: Answer<T>): NonNullable<T> {
  if (answer.error) throw answer.error;
  return answer.data as NonNullable<T>;
}
const done = (answer: { error: { message: string } | null }): void => {
  if (answer.error) throw answer.error;
};
function mustChange(answer: Answer<{ length: number } | null>): void {
  if (must(answer).length === 0) throw new Error('not_allowed');
}
/** The generated types can't say that a text or date argument may be empty. */
const orNull = (value: string | null): string => (value?.trim() || null) as unknown as string;

export function scoutingDb(supabase: SupabaseClient<Database>) {
  /** For the head everyone with a scout's role; for a scout only themselves. */
  async function loadScouts(academyId: string): Promise<Scout[]> {
    return must(await supabase.rpc('academy_scout_list', { p_academy: academyId }));
  }
  async function saveScout(academyId: string, userId: string, row: Record<ScoutCheck, string | null> & { area: string | null; talent_id: string; card_ends_on: string | null; appraisal_on: string | null }): Promise<void> {
    done(await supabase.rpc('save_academy_scout', {
      p_academy: academyId, p_user: userId, p_area: orNull(row.area), p_talent_id: row.talent_id, p_background: orNull(row.background_on), p_references: orNull(row.references_on),
      p_wellbeing: orNull(row.wellbeing_on), p_code: orNull(row.code_on), p_league: orNull(row.league_on), p_card_ends: orNull(row.card_ends_on), p_appraisal: orNull(row.appraisal_on),
    }));
  }

  /** The most recent and coming visits, soonest last. */
  async function loadVisits(academyId: string): Promise<Visit[]> {
    const rows = must(await supabase.from('academy_scout_visits').select('*, academy_visit_players(prospect_id)').eq('academy_id', academyId).order('starts_at', { ascending: false }).limit(500));
    return rows.map(({ academy_visit_players: players, ...row }) => ({ ...row, prospectIds: players.map((entry) => entry.prospect_id) }));
  }
  async function planVisit(academyId: string, row: { scoutId: string; kind: string; startsAt: string; host: string; opponent: string | null; place: string | null; age: string | null; prospectIds: string[] }): Promise<void> {
    done(await supabase.rpc('plan_scout_visit', {
      p_academy: academyId, p_scout: row.scoutId, p_kind: row.kind, p_starts: row.startsAt, p_host: row.host, p_opponent: orNull(row.opponent), p_place: orNull(row.place), p_age: orNull(row.age), p_players: row.prospectIds,
    }));
  }
  async function changeVisit(id: string, patch: Pick<TablesUpdate<'academy_scout_visits'>, 'host_told_at' | 'host_agreed_on'>): Promise<void> {
    mustChange(await supabase.from('academy_scout_visits').update(patch).eq('id', id).select('id'));
  }
  async function finishVisit(id: string, summary: string): Promise<void> {
    done(await supabase.rpc('finish_scout_visit', { p_visit: id, p_summary: summary }));
  }
  async function removeVisit(id: string): Promise<void> {
    mustChange(await supabase.from('academy_scout_visits').delete().eq('id', id).select('id'));
  }

  async function loadOpenSessions(academyId: string): Promise<OpenSession[]> {
    return must(await supabase.from('academy_open_sessions').select('*').eq('academy_id', academyId).order('on_date', { ascending: false }).limit(500));
  }
  async function addOpenSession(row: Omit<TablesInsert<'academy_open_sessions'>, 'id' | 'created_at'>): Promise<void> {
    mustChange(await supabase.from('academy_open_sessions').insert(row).select('id'));
  }
  async function countOpenSession(id: string, came: number, bornLate: number | null, note: string | null): Promise<void> {
    mustChange(await supabase.from('academy_open_sessions').update({ came, born_late: bornLate, note }).eq('id', id).select('id'));
  }
  async function removeOpenSession(id: string): Promise<void> {
    mustChange(await supabase.from('academy_open_sessions').delete().eq('id', id).select('id'));
  }

  async function loadNeeds(academyId: string): Promise<Need[]> {
    return must(await supabase.from('academy_needs').select('*').eq('academy_id', academyId).order('created_at').limit(500));
  }
  async function addNeed(row: Pick<TablesInsert<'academy_needs'>, 'academy_id' | 'age_group' | 'position' | 'places' | 'why' | 'by_date'>): Promise<void> {
    mustChange(await supabase.from('academy_needs').insert(row).select('id'));
  }
  async function meetNeed(id: string, metOn: string | null): Promise<void> {
    mustChange(await supabase.from('academy_needs').update({ met_on: metOn }).eq('id', id).select('id'));
  }
  async function removeNeed(id: string): Promise<void> {
    mustChange(await supabase.from('academy_needs').delete().eq('id', id).select('id'));
  }

  return { loadScouts, saveScout, loadVisits, planVisit, changeVisit, finishVisit, removeVisit, loadOpenSessions, addOpenSession, countOpenSession, removeOpenSession, loadNeeds, addNeed, meetNeed, removeNeed };
}
