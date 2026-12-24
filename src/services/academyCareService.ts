import { supabase } from '@/integrations/supabase/client';
import type { Tables, TablesUpdate } from '@/integrations/supabase/types';
import { FamilyCare, type FoodMoment, type SeasonPlan, type TalkTo } from '@/lib/academy/care';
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

export async function loadRecovery(injuryIds: string[]) {
  if (injuryIds.length === 0) return { plans: [] as RecoveryPlan[], exercises: [] as RecoveryExercise[], days: [] as RecoveryDay[] };
  const [plans, exercises, days] = await Promise.all([
    supabase.from('recovery_plans').select('*').in('injury_id', injuryIds),
    supabase.from('recovery_exercises').select('*').in('injury_id', injuryIds).is('ended_at', null).order('created_at'),
    supabase.from('recovery_days').select('*').in('injury_id', injuryIds).order('day', { ascending: false }).limit(1000),
  ]);
  return { plans: must(plans), exercises: must(exercises), days: must(days) };
}
export async function saveRecoveryPlan(isNew: boolean, plan: Pick<RecoveryPlan, 'injury_id' | 'summary' | 'aim' | 'next_on' | 'next_time' | 'next_place' | 'contact_name' | 'contact_phone' | 'shared_at'>): Promise<void> {
  const { injury_id, ...rest } = plan;
  mustChange(
    isNew
      ? await supabase.from('recovery_plans').insert(plan).select('injury_id')
      : await supabase.from('recovery_plans').update({ ...rest, updated_at: new Date().toISOString() }).eq('injury_id', injury_id).select('injury_id'),
  );
}
export async function addExercise(injuryId: string, name: string, how: string, link: string): Promise<void> {
  mustChange(await supabase.from('recovery_exercises').insert({ injury_id: injuryId, name: name.trim(), how: how.trim() || null, link: link.trim() || null }).select('id'));
}
export async function endExercise(id: string): Promise<void> {
  mustChange(await supabase.from('recovery_exercises').update({ ended_at: new Date().toISOString() }).eq('id', id).select('id'));
}
export async function setSymptomFree(injuryId: string, since: string | null): Promise<void> {
  mustChange(await supabase.from('injury_record').update({ symptom_free_since: since }).eq('id', injuryId).select('id'));
}

export async function loadFood(academyId: string): Promise<FoodGuide[]> {
  return must(await supabase.from('academy_food_guides').select('*').eq('academy_id', academyId).order('title'));
}
export async function saveFood(academyId: string, id: string | null, guide: { moment: FoodMoment; title: string; body: string }): Promise<void> {
  const row = { ...guide, title: guide.title.trim(), body: guide.body.trim() };
  mustChange(id ? await supabase.from('academy_food_guides').update(row).eq('id', id).select('id') : await supabase.from('academy_food_guides').insert({ academy_id: academyId, ...row }).select('id'));
}
export async function addFoodDrafts(academyId: string, guides: { moment: FoodMoment; title: string; body: string }[]): Promise<void> {
  mustChange(await supabase.from('academy_food_guides').insert(guides.map((guide) => ({ academy_id: academyId, ...guide }))).select('id'));
}
export async function removeFood(id: string): Promise<void> {
  mustChange(await supabase.from('academy_food_guides').delete().eq('id', id).select('id'));
}
export async function approveFood(guide: FoodGuide, name: string, qualification: string): Promise<void> {
  must({ ...(await supabase.rpc('approve_food_guide', { p_guide: guide.id, p_read_at: guide.updated_at, p_name: name, p_qualification: qualification })), data: true });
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
export async function loadCheckins(academyId: string): Promise<CheckinRow[]> {
  return must(await supabase.rpc('academy_checkins', { p_academy: academyId })) as unknown as CheckinRow[];
}
export async function sawCheckin(id: string): Promise<void> {
  const answer = await supabase.rpc('saw_checkin', { p_checkin: id });
  if (answer.error) throw answer.error;
}

export async function loadClips(playerId: string): Promise<GoalClip[]> {
  return must(await supabase.from('academy_goal_clips').select('*').eq('player_id', playerId).order('created_at', { ascending: false }));
}
export async function addClip(row: Pick<GoalClip, 'goal_id' | 'player_id' | 'title' | 'url' | 'audience' | 'position' | 'moment' | 'starts_at_seconds' | 'question'>): Promise<void> {
  mustChange(await supabase.from('academy_goal_clips').insert(row).select('id'));
}
export async function removeClip(id: string): Promise<void> {
  mustChange(await supabase.from('academy_goal_clips').delete().eq('id', id).select('id'));
}

export async function loadPathway(playerIds: string[], season: string): Promise<Pathway[]> {
  if (playerIds.length === 0) return [];
  return must(await supabase.from('academy_pathway').select('*').in('player_id', playerIds).eq('season', season));
}
export async function savePathway(playerId: string, season: string, isNew: boolean, row: { plan: SeasonPlan; next_step: string | null; tell_by: string | null; told_on: string | null }): Promise<void> {
  mustChange(
    isNew
      ? await supabase.from('academy_pathway').insert({ player_id: playerId, season, ...row }).select('player_id')
      : await supabase.from('academy_pathway').update({ ...row, updated_at: new Date().toISOString() }).eq('player_id', playerId).eq('season', season).select('player_id'),
  );
}

export async function loadAftercare(academyId: string) {
  const [people, calls] = await Promise.all([
    supabase.from('academy_aftercare').select('*').eq('academy_id', academyId).order('left_on', { ascending: false }),
    supabase.from('academy_aftercare_calls').select('*, academy_aftercare!inner(academy_id)').eq('academy_aftercare.academy_id', academyId).order('due_on').limit(1000),
  ]);
  return { people: must(people), calls: must(calls) as AftercareCall[] };
}
export async function startAftercare(playerId: string, leftOn: string, contactName: string, contactDetails: string, ownerName: string): Promise<void> {
  must(await supabase.rpc('start_aftercare', { p_player: playerId, p_left_on: leftOn, p_contact_name: contactName, p_contact_details: contactDetails, p_owner_name: ownerName }));
}
export async function recordCall(id: string, on: string, note: string, by: string): Promise<void> {
  mustChange(await supabase.from('academy_aftercare_calls').update({ done_on: on, note: note.trim() || null, done_by_name: by }).eq('id', id).select('id'));
}
export async function changeAftercare(id: string, patch: Pick<TablesUpdate<'academy_aftercare'>, 'contact_name' | 'contact_details' | 'owner_name' | 'next_place'>): Promise<void> {
  mustChange(await supabase.from('academy_aftercare').update(patch).eq('id', id).select('id'));
}
export async function endAftercare(id: string): Promise<void> {
  mustChange(await supabase.from('academy_aftercare').delete().eq('id', id).select('id'));
}

/** What the family sees, or null when the player isn't in an academy squad. */
export async function loadFamilyCare(playerId: string): Promise<FamilyCare | null> {
  const answer = await supabase.rpc('academy_family_care', { p_player: playerId });
  if (answer.error) throw answer.error;
  return answer.data === null ? null : FamilyCare.parse(answer.data);
}
export async function logRecoveryDay(injuryId: string, day: string, done: 'all' | 'some' | 'none', pain: number, note: string): Promise<void> {
  const answer = await supabase.rpc('log_recovery_day', { p_injury: injuryId, p_day: day, p_done: done, p_pain: pain, p_note: note });
  if (answer.error) throw answer.error;
}
export async function agreeToCheckins(playerId: string, agree: boolean): Promise<void> {
  const answer = await supabase.rpc('agree_to_checkins', { p_player: playerId, p_agree: agree });
  if (answer.error) throw answer.error;
}
export async function saveCheckin(playerId: string, day: string, answers: { sleep: number; energy: number; body: number; mood: number }, talk: TalkTo | null): Promise<void> {
  const answer = await supabase.rpc('save_checkin', { p_player: playerId, p_day: day, p_sleep: answers.sleep, p_energy: answers.energy, p_body: answers.body, p_mood: answers.mood, ...(talk ? { p_talk_to: talk } : {}) });
  if (answer.error) throw answer.error;
}

export interface Passport {
  name: string;
  teamName: string | null;
  clubName: string | null;
  milestones: { kind: MilestoneKind; day: string; until: string | null; detail: string | null }[];
  goals: { title: string; corner: string; status: string; since: string }[];
  reviews: { on: string; agreed: string; coach: string }[];
  notes: { body: string; author: string; at: string }[];
}
export async function loadPassport(playerId: string): Promise<Passport> {
  return must(await supabase.rpc('player_passport', { p_player: playerId })) as unknown as Passport;
}

/** A first draft of what was agreed, for the coach to correct. Throws words that can be shown as they are. */
export async function draftReview(reviewId: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const answer = await fetch('/api/public/academy-review-draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify({ reviewId }),
  });
  const body = (await answer.json().catch(() => null)) as { draft?: string; error?: string } | null;
  if (!answer.ok || !body?.draft) throw new Error(`said: ${(body?.error ?? "The draft couldn't be written. Try again, or write it yourself").replace(/\.$/, "")}.`);
  return body.draft;
}
