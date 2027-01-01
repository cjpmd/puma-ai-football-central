import { Passport, type Foot } from '../passport';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database, Tables, TablesUpdate } from '@/integrations/supabase/types';
import { availabilityStages, FamilyCare, type Availability, type FoodMoment, type SeasonPlan, type TalkTo } from '@/lib/academy/care';
import type { MilestoneKind } from '@/lib/academy/growing';

/** Reads and writes for academy care. Like academyService, each one throws when the database says no. */

export type RecoveryPlan = Tables<'recovery_plans'>;
export type RecoveryExercise = Tables<'recovery_exercises'>;
export type RecoveryDay = Tables<'recovery_days'>;
export type FoodGuide = Tables<'academy_food_guides'>;
export type GoalClip = Tables<'academy_goal_clips'>;
export type Pathway = Tables<'academy_pathway'>;
export type Aftercare = Tables<'academy_aftercare'>;
export type AftercareCall = Tables<'academy_aftercare_calls'>;

interface Answer<T> {
  data: T;
  error: { message: string } | null;
}
function must<T>(answer: Answer<T>): NonNullable<T> {
  if (answer.error) throw answer.error;
  return answer.data as NonNullable<T>;
}
function mustChange(answer: Answer<{ length: number } | null>): void {
  if (must(answer).length === 0) throw new Error('not_allowed');
}

export interface CheckinRow {
  id: string;
  player_id: string;
  day: string;
  /** Null unless the reader is the physio. */
  sleep: number | null;
  energy: number | null;
  body: number | null;
  mood: number | null;
  /** Null unless the reader is who they asked for. */
  talk_to: TalkTo | null;
  seen_at: string | null;
  seen_by_name: string | null;
}

/** Everything, asked as whoever the client is signed in as. The website passes its own client and the phone's operations pass the caller's. */
export function careDb(supabase: SupabaseClient<Database>) {
  async function loadRecovery(injuryIds: string[]) {
    if (injuryIds.length === 0) return { plans: [] as RecoveryPlan[], exercises: [] as RecoveryExercise[], days: [] as RecoveryDay[] };
    const [plans, exercises, days] = await Promise.all([
      supabase.from('recovery_plans').select('*').in('injury_id', injuryIds),
      supabase.from('recovery_exercises').select('*').in('injury_id', injuryIds).is('ended_at', null).order('created_at'),
      supabase.from('recovery_days').select('*').in('injury_id', injuryIds).order('day', { ascending: false }).limit(1000),
    ]);
    return { plans: must(plans), exercises: must(exercises), days: must(days) };
  }
  async function saveRecoveryPlan(isNew: boolean, plan: Pick<RecoveryPlan, 'injury_id' | 'summary' | 'aim' | 'next_on' | 'next_time' | 'next_place' | 'contact_name' | 'contact_phone' | 'shared_at'>): Promise<void> {
    const { injury_id, ...rest } = plan;
    mustChange(
      isNew
        ? await supabase.from('recovery_plans').insert(plan).select('injury_id')
        : await supabase.from('recovery_plans').update({ ...rest, updated_at: new Date().toISOString() }).eq('injury_id', injury_id).select('injury_id'),
    );
  }
  async function addExercise(injuryId: string, name: string, how: string, link: string): Promise<void> {
    mustChange(await supabase.from('recovery_exercises').insert({ injury_id: injuryId, name: name.trim(), how: how.trim() || null, link: link.trim() || null }).select('id'));
  }
  async function endExercise(id: string): Promise<void> {
    mustChange(await supabase.from('recovery_exercises').update({ ended_at: new Date().toISOString() }).eq('id', id).select('id'));
  }
  /** For the head of academy, once it is switched on: a stage and a day for each player with an injury open. The database gives nothing else. */
  async function loadAvailability(academyId: string): Promise<Availability[]> {
    return must(await supabase.rpc('academy_availability', { p_academy: academyId })).map((row) => ({ player_id: row.player_id, stage: z.enum(availabilityStages).parse(row.stage), look_again_on: (row.look_again_on as string | null) ?? null }));
  }
  async function setLookAgain(injuryId: string, day: string | null): Promise<void> {
    mustChange(await supabase.from('injury_record').update({ look_again_on: day }).eq('id', injuryId).select('id'));
  }
  async function setSymptomFree(injuryId: string, since: string | null): Promise<void> {
    mustChange(await supabase.from('injury_record').update({ symptom_free_since: since }).eq('id', injuryId).select('id'));
  }
  async function loadFood(academyId: string): Promise<FoodGuide[]> {
    return must(await supabase.from('academy_food_guides').select('*').eq('academy_id', academyId).order('title'));
  }
  async function saveFood(academyId: string, id: string | null, guide: { moment: FoodMoment; title: string; body: string }): Promise<void> {
    const row = { ...guide, title: guide.title.trim(), body: guide.body.trim() };
    mustChange(id ? await supabase.from('academy_food_guides').update(row).eq('id', id).select('id') : await supabase.from('academy_food_guides').insert({ academy_id: academyId, ...row }).select('id'));
  }
  async function addFoodDrafts(academyId: string, guides: { moment: FoodMoment; title: string; body: string }[]): Promise<void> {
    mustChange(await supabase.from('academy_food_guides').insert(guides.map((guide) => ({ academy_id: academyId, ...guide }))).select('id'));
  }
  async function removeFood(id: string): Promise<void> {
    mustChange(await supabase.from('academy_food_guides').delete().eq('id', id).select('id'));
  }
  async function approveFood(guide: FoodGuide, name: string, qualification: string): Promise<void> {
    must({ ...(await supabase.rpc('approve_food_guide', { p_guide: guide.id, p_read_at: guide.updated_at, p_name: name, p_qualification: qualification })), data: true });
  }
  async function loadCheckins(academyId: string): Promise<CheckinRow[]> {
    return must(await supabase.rpc('academy_checkins', { p_academy: academyId })) as unknown as CheckinRow[];
  }
  async function sawCheckin(id: string): Promise<void> {
    const answer = await supabase.rpc('saw_checkin', { p_checkin: id });
    if (answer.error) throw answer.error;
  }
  async function loadClips(playerId: string): Promise<GoalClip[]> {
    return must(await supabase.from('academy_goal_clips').select('*').eq('player_id', playerId).order('created_at', { ascending: false }));
  }
  async function addClip(row: Pick<GoalClip, 'goal_id' | 'player_id' | 'title' | 'url' | 'audience' | 'position' | 'moment' | 'starts_at_seconds' | 'question'>): Promise<void> {
    mustChange(await supabase.from('academy_goal_clips').insert(row).select('id'));
  }
  async function removeClip(id: string): Promise<void> {
    mustChange(await supabase.from('academy_goal_clips').delete().eq('id', id).select('id'));
  }
  async function loadPathway(playerIds: string[], season: string): Promise<Pathway[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_pathway').select('*').in('player_id', playerIds).eq('season', season));
  }
  async function savePathway(playerId: string, season: string, isNew: boolean, row: { plan: SeasonPlan; next_step: string | null; tell_by: string | null; told_on: string | null }): Promise<void> {
    mustChange(
      isNew
        ? await supabase.from('academy_pathway').insert({ player_id: playerId, season, ...row }).select('player_id')
        : await supabase.from('academy_pathway').update({ ...row, updated_at: new Date().toISOString() }).eq('player_id', playerId).eq('season', season).select('player_id'),
    );
  }
  async function loadAftercare(academyId: string) {
    const [people, calls] = await Promise.all([
      supabase.from('academy_aftercare').select('*').eq('academy_id', academyId).order('left_on', { ascending: false }),
      supabase.from('academy_aftercare_calls').select('*, academy_aftercare!inner(academy_id)').eq('academy_aftercare.academy_id', academyId).order('due_on').limit(1000),
    ]);
    return { people: must(people), calls: must(calls) as AftercareCall[] };
  }
  async function startAftercare(playerId: string, leftOn: string, contactName: string, contactDetails: string, ownerName: string): Promise<void> {
    must(await supabase.rpc('start_aftercare', { p_player: playerId, p_left_on: leftOn, p_contact_name: contactName, p_contact_details: contactDetails, p_owner_name: ownerName }));
  }
  async function recordCall(id: string, on: string, note: string, by: string): Promise<void> {
    mustChange(await supabase.from('academy_aftercare_calls').update({ done_on: on, note: note.trim() || null, done_by_name: by }).eq('id', id).select('id'));
  }
  async function changeAftercare(id: string, patch: Pick<TablesUpdate<'academy_aftercare'>, 'contact_name' | 'contact_details' | 'owner_name' | 'next_place'>): Promise<void> {
    mustChange(await supabase.from('academy_aftercare').update(patch).eq('id', id).select('id'));
  }
  async function endAftercare(id: string): Promise<void> {
    mustChange(await supabase.from('academy_aftercare').delete().eq('id', id).select('id'));
  }
  /** What the family sees, or null when the player isn't in an academy squad. */
  async function loadFamilyCare(playerId: string): Promise<FamilyCare | null> {
    const answer = await supabase.rpc('academy_family_care', { p_player: playerId });
    if (answer.error) throw answer.error;
    return answer.data === null ? null : FamilyCare.parse(answer.data);
  }
  async function logRecoveryDay(injuryId: string, day: string, done: 'all' | 'some' | 'none', pain: number, note: string): Promise<void> {
    const answer = await supabase.rpc('log_recovery_day', { p_injury: injuryId, p_day: day, p_done: done, p_pain: pain, p_note: note });
    if (answer.error) throw answer.error;
  }
  async function agreeToCheckins(playerId: string, agree: boolean): Promise<void> {
    const answer = await supabase.rpc('agree_to_checkins', { p_player: playerId, p_agree: agree });
    if (answer.error) throw answer.error;
  }
  async function saveCheckin(playerId: string, day: string, answers: { sleep: number; energy: number; body: number; mood: number }, talk: TalkTo | null): Promise<void> {
    const answer = await supabase.rpc('save_checkin', { p_player: playerId, p_day: day, p_sleep: answers.sleep, p_energy: answers.energy, p_body: answers.body, p_mood: answers.mood, ...(talk ? { p_talk_to: talk } : {}) });
    if (answer.error) throw answer.error;
  }
  async function loadPassport(playerId: string): Promise<Passport> {
    return Passport.parse(must(await supabase.rpc('player_passport', { p_player: playerId })));
  }
  async function savePassportWords(playerId: string, words: { about: string; foot: Foot | ''; likes: string }): Promise<void> {
    const answer = await supabase.rpc('save_passport_words', { p_player: playerId, p_about: words.about, p_foot: words.foot, p_likes: words.likes });
    if (answer.error) throw answer.error;
  }
  async function savePassportSummary(playerId: string, summary: string): Promise<void> {
    const answer = await supabase.rpc('save_passport_summary', { p_player: playerId, p_summary: summary });
    if (answer.error) throw answer.error;
  }

  return {
    loadRecovery,
    saveRecoveryPlan,
    addExercise,
    endExercise,
    setSymptomFree,
    loadAvailability,
    setLookAgain,
    loadFood,
    saveFood,
    addFoodDrafts,
    removeFood,
    approveFood,
    loadCheckins,
    sawCheckin,
    loadClips,
    addClip,
    removeClip,
    loadPathway,
    savePathway,
    loadAftercare,
    startAftercare,
    recordCall,
    changeAftercare,
    endAftercare,
    loadFamilyCare,
    logRecoveryDay,
    agreeToCheckins,
    saveCheckin,
    loadPassport,
    savePassportWords,
    savePassportSummary,
  };
}
