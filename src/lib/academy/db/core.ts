import { everyRow, everyRowFor } from '@/lib/every-row';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables, TablesInsert, TablesUpdate } from '@/integrations/supabase/types';
import { alertOfficers } from '@/lib/academy/alert';
import { accessFrom, localDay, type AcademyAccess, type Corner, type GoalStatus, type NoteAudience, type Stage } from '@/lib/academy/rules';
import type { Measurement } from '@/lib/academy/growth';

/** Every read and write for the academy. Each one throws when the database says no, so no screen can show a failure as empty or saved. */

/** With the rulebook it follows. */
export type Academy = Tables<'academies'> & { book: Tables<'academy_rulebooks'>; club: { logo_url: string | null } | null };
export type Goal = Tables<'academy_goals'>;
export type Note = Tables<'academy_notes'>;
export type Review = Tables<'academy_reviews'>;
export type ReviewVoice = Tables<'academy_review_voices'>;
export type TrainingChange = Tables<'academy_training_changes'>;
export type PlayDown = Tables<'academy_play_down'>;
export type Prospect = Tables<'academy_prospects'>;
export type ScoutReport = Tables<'academy_scout_reports'>;
export type TrialMatch = Tables<'academy_trial_matches'>;
export type Standard = Tables<'academy_standards'>;
export type Evidence = Tables<'academy_evidence'>;
export type Injury = Tables<'injury_record'>;

export interface AcademyPlayer {
  id: string;
  /** As stored. Show it with shownName(). */
  name: string;
  team_id: string;
  teamName: string;
  squadNumber: number;
  goalkeeper: boolean;
  photoUrl: string | null;
  availability: string | null;
  /** How the player's team shows names. */
  nameDisplay: string | null;
  change: { what: string; until: string } | null;
}

export type GrowthRow = Measurement & { player_id: string };
export interface LoadRow {
  player_id: string;
  this_week: number;
  usual_week: number;
  weeks_logged: number;
}

interface Answer<T> {
  data: T;
  error: { message: string } | null;
}
function must<T>(answer: Answer<T>): NonNullable<T> {
  if (answer.error) throw answer.error;
  return answer.data as NonNullable<T>;
}
/** A change the rules let through but that touched no row was refused too. */
function mustChange(answer: Answer<{ length: number } | null>): void {
  if (must(answer).length === 0) throw new Error('not_allowed');
}

export type ConcernAlert = 'sent' | 'not_sent';
export interface ConcernRow {
  id: string;
  number: number;
  reported_at: string;
  received_at: string | null;
  received_by_name: string | null;
  comet_reference: string | null;
  recorded_at: string | null;
}

export interface FamilyPlan {
  academyId: string;
  academyName: string;
  teamName: string;
  concernsOpen: boolean;
  isParent: boolean;
  goals: { id: string; title: string; corner: Corner; status: GoalStatus }[];
  notes: { id: string; body: string; author: string; at: string; goalId: string | null }[];
  change: { what: string; until: string } | null;
  nextReview: { id: string; dueOn: string; time: string | null; place: string | null; withParent: boolean; coming: boolean; myWords: string | null } | null;
  reviews: { id: string; on: string; agreed: string; coach: string; parentSigned: boolean }[];
}

/** Everything, asked as whoever the client is signed in as. The website passes its own client and the phone's operations pass the caller's. */
export function coreDb(supabase: SupabaseClient<Database>) {
  async function loadAcademy(id: string): Promise<Academy> {
    const row = must(await supabase.from('academies').select('*, book:academy_rulebooks(*), club:clubs!academies_club_id_fkey(logo_url)').eq('id', id).maybeSingle());
    if (!row) throw new Error('not_allowed');
    return row;
  }
  async function loadAccess(academyId: string, userId: string, globalAdmin: boolean): Promise<AcademyAccess> {
    const today = localDay();
    const [roles, squads, teams] = await Promise.all([
      supabase.from('user_academies').select('role, ends_on').eq('academy_id', academyId).eq('user_id', userId),
      supabase.from('academy_squads').select('team_id').eq('academy_id', academyId),
      // Leading the academy gives a place in every squad, which is not the same as coaching one.
      supabase.from('user_teams').select('team_id, role').eq('user_id', userId).eq('through_academy', false),
    ]);
    const current = must(roles).filter((row) => !row.ends_on || row.ends_on >= today);
    const squadIds = new Set(must(squads).map((row) => row.team_id));
    const coachesASquad = must(teams).some((row) => squadIds.has(row.team_id) && ['manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach'].includes(row.role));
    return accessFrom(current.map((row) => row.role), coachesASquad, globalAdmin);
  }
  async function loadPlayers(academyId: string): Promise<AcademyPlayer[]> {
    const rows = await everyRow((from, to) => supabase.rpc('academy_players', { p_academy: academyId }).range(from, to));
    return rows.map((row) => ({
      id: row.player_id,
      name: row.player_name,
      team_id: row.team_id,
      teamName: row.team_name,
      squadNumber: row.squad_number,
      goalkeeper: row.goalkeeper,
      photoUrl: (row.photo_url as string | null) ?? null,
      availability: (row.availability as string | null) ?? null,
      nameDisplay: (row.name_display as string | null) ?? null,
      change: (row.training_change as string | null) ? { what: row.training_change, until: row.change_until } : null,
    }));
  }
  async function loadReviews(playerIds: string[]): Promise<Review[]> {
    if (playerIds.length === 0) return [];
    return everyRow((from, to) => supabase.from('academy_reviews').select('*').in('player_id', playerIds).order('due_on').order('id').range(from, to));
  }
  async function loadRecord(playerId: string) {
    const [goals, notes, reviews] = await Promise.all([
      supabase.from('academy_goals').select('*').eq('player_id', playerId).order('created_at'),
      supabase.from('academy_notes').select('*').eq('player_id', playerId).order('created_at', { ascending: false }).limit(100),
      supabase.from('academy_reviews').select('*').eq('player_id', playerId).order('due_on'),
    ]);
    return { goals: must(goals), notes: must(notes), reviews: must(reviews) };
  }
  async function loadReview(id: string) {
    const review = must(await supabase.from('academy_reviews').select('*').eq('id', id).maybeSingle());
    if (!review) throw new Error('not_allowed');
    const [goals, voices] = await Promise.all([
      supabase.from('academy_goals').select('*').eq('player_id', review.player_id).neq('status', 'dropped').order('created_at'),
      supabase.from('academy_review_voices').select('*').eq('review_id', id).order('updated_at'),
    ]);
    return { review, goals: must(goals), voices: must(voices) };
  }
  async function addGoal(playerId: string, title: string, corner: Corner, topicId: string | null = null): Promise<void> {
    mustChange(await supabase.from('academy_goals').insert({ player_id: playerId, title: title.trim(), corner, topic_id: topicId }).select('id'));
  }
  async function setGoalStatus(goalId: string, status: GoalStatus): Promise<void> {
    mustChange(await supabase.from('academy_goals').update({ status, updated_at: new Date().toISOString() }).eq('id', goalId).select('id'));
  }
  async function addNote(playerId: string, body: string, audience: NoteAudience, goalId: string | null): Promise<void> {
    mustChange(await supabase.from('academy_notes').insert({ player_id: playerId, body: body.trim(), audience, goal_id: goalId }).select('id'));
  }
  async function planReview(input: { playerId: string; dueOn: string; time: string | null; place: string | null; withParent: boolean }): Promise<string> {
    const rows = must(
      await supabase
        .from('academy_reviews')
        .insert({ player_id: input.playerId, due_on: input.dueOn, meeting_time: input.time, place: input.place, with_parent: input.withParent })
        .select('id'),
    );
    return rows[0]!.id;
  }
  async function changeReview(id: string, patch: Pick<TablesUpdate<'academy_reviews'>, 'due_on' | 'meeting_time' | 'place' | 'with_parent' | 'agreed'>): Promise<void> {
    mustChange(await supabase.from('academy_reviews').update(patch).eq('id', id).select('id'));
  }
  async function saveVoice(reviewId: string, body: string): Promise<void> {
    must(await supabase.rpc('save_review_voice', { p_review: reviewId, p_body: body }));
  }
  async function signReview(reviewId: string, next: { dueOn: string; withParent: boolean } | null): Promise<void> {
    must(await supabase.rpc('sign_review_as_coach', { p_review: reviewId, ...(next ? { p_next_due: next.dueOn, p_next_with_parent: next.withParent } : {}) }));
  }
  async function changeTraining(playerId: string, what: string, until: string): Promise<void> {
    mustChange(await supabase.from('academy_training_changes').insert({ player_id: playerId, what: what.trim(), ends_on: until }).select('id'));
  }
  async function endTrainingChanges(playerId: string): Promise<void> {
    // The database lets the physio end any change, and everyone else only their own.
    if (must(await supabase.from('academy_training_changes').update({ ended_at: new Date().toISOString() }).eq('player_id', playerId).is('ended_at', null).select('id')).length === 0) throw new Error('change_not_yours');
  }
  async function loadGrowth(academyId: string): Promise<GrowthRow[]> {
    return (await everyRow((from, to) => supabase.rpc('academy_growth_list', { p_academy: academyId }).range(from, to))) as unknown as GrowthRow[];
  }
  async function addMeasurement(row: Pick<TablesInsert<'academy_growth'>, 'player_id' | 'measured_on' | 'height_cm' | 'weight_kg' | 'predicted_adult_cm' | 'joint_pain'>): Promise<void> {
    mustChange(await supabase.from('academy_growth').insert(row).select('id'));
  }
  async function loadLoad(academyId: string): Promise<LoadRow[]> {
    return everyRow((from, to) => supabase.rpc('academy_load', { p_academy: academyId }).range(from, to));
  }
  async function loadPlayDowns(playerIds: string[]): Promise<PlayDown[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_play_down').select('*').in('player_id', playerIds).order('submitted_on', { ascending: false }));
  }
  async function submitPlayDown(playerId: string, submittedOn: string): Promise<void> {
    mustChange(await supabase.from('academy_play_down').insert({ player_id: playerId, submitted_on: submittedOn }).select('id'));
  }
  async function answerPlayDown(id: string, approvedOn: string | null): Promise<void> {
    mustChange(await supabase.from('academy_play_down').update({ status: approvedOn ? 'approved' : 'declined', approved_on: approvedOn }).eq('id', id).select('id'));
  }
  async function loadInjuries(playerIds: string[]): Promise<Injury[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('injury_record').select('*').in('player_id', playerIds).is('resolved_at', null).order('injury_date', { ascending: false }));
  }
  /** Injuries these players came back from since a day, to see whether one is in the same place. */
  async function loadPastInjuries(playerIds: string[], since: string): Promise<Injury[]> {
    if (playerIds.length === 0) return [];
    return everyRowFor([...new Set(playerIds)], (some, from, to) => supabase.from('injury_record').select('*').in('player_id', some).gte('resolved_at', since).order('resolved_at').order('id').range(from, to));
  }
  /** Every injury one player has had, or null when this person isn't their physio, so an empty list only ever means none. */
  async function loadInjuryHistory(playerId: string): Promise<Injury[] | null> {
    const treats = await supabase.rpc('treats_academy_player', { p_player: playerId });
    if (treats.error) throw treats.error;
    if (!treats.data) return null;
    return must(await supabase.from('injury_record').select('*').eq('player_id', playerId).order('injury_date', { ascending: false }));
  }
  async function addInjury(row: Pick<TablesInsert<'injury_record'>, 'player_id' | 'injury_date' | 'body_part' | 'injury_type' | 'severity' | 'notes'>): Promise<void> {
    mustChange(await supabase.from('injury_record').insert(row).select('id'));
  }
  async function moveInjury(id: string, patch: { rtp_phase?: number; resolved_at?: string }): Promise<void> {
    mustChange(await supabase.from('injury_record').update(patch).eq('id', id).select('id'));
  }
  async function loadProspects(academyId: string) {
    const prospects = must(await supabase.from('academy_prospects').select('*').eq('academy_id', academyId).order('created_at', { ascending: false }).limit(1000));
    const ids = prospects.map((row) => row.id);
    if (ids.length === 0) return { prospects, reports: [] as ScoutReport[], matches: [] as TrialMatch[] };
    const [reports, matches] = await Promise.all([
      supabase.from('academy_scout_reports').select('*, academy_prospects!inner(academy_id)').eq('academy_prospects.academy_id', academyId).order('seen_on', { ascending: false }).limit(1000),
      supabase.from('academy_trial_matches').select('*, academy_prospects!inner(academy_id)').eq('academy_prospects.academy_id', academyId).order('played_on').limit(1000),
    ]);
    return { prospects, reports: must(reports) as ScoutReport[], matches: must(matches) as TrialMatch[] };
  }
  async function addProspect(row: Pick<TablesInsert<'academy_prospects'>, 'academy_id' | 'name' | 'age_group' | 'birth_date' | 'position' | 'current_club' | 'registered_with' | 'found_through' | 'club_agreed_on' | 'club_agreed_by' | 'parents_agreed_on'>): Promise<void> {
    mustChange(await supabase.from('academy_prospects').insert(row).select('id'));
  }
  async function changeProspect(id: string, patch: Omit<TablesUpdate<'academy_prospects'>, 'stage'> & { stage?: Stage }): Promise<void> {
    mustChange(await supabase.from('academy_prospects').update(patch).eq('id', id).select('id'));
  }
  async function removeProspect(id: string): Promise<void> {
    mustChange(await supabase.from('academy_prospects').delete().eq('id', id).select('id'));
  }
  async function addReport(row: Pick<TablesInsert<'academy_scout_reports'>, 'prospect_id' | 'seen_on' | 'body' | 'advice' | 'seen_how' | 'minutes_watched' | 'played_as' | 'size_beside' | 'on_ball' | 'decisions' | 'movement' | 'response' | 'with_others'>): Promise<void> {
    mustChange(await supabase.from('academy_scout_reports').insert(row).select('id'));
  }
  async function addTrialMatch(row: Pick<TablesInsert<'academy_trial_matches'>, 'prospect_id' | 'played_on' | 'opponent' | 'kind' | 'note'>): Promise<void> {
    mustChange(await supabase.from('academy_trial_matches').insert(row).select('id'));
  }
  /** Saves the concern, then emails the officer that one is waiting. The report is safe even if the email fails, and the reporter is told which. */
  async function reportConcern(academyId: string, playerId: string | null, about: string, body: string): Promise<ConcernAlert> {
    const id = must(await supabase.rpc('report_concern', { p_academy: academyId, p_player: playerId as unknown as string, p_about: about, p_body: body }));
    return (await alertOfficers(supabase, id)) ? 'sent' : 'not_sent';
  }
  async function loadConcerns(academyId: string) {
    const [concerns, openings] = await Promise.all([supabase.rpc('list_concerns', { p_academy: academyId }), supabase.rpc('concern_openings', { p_academy: academyId })]);
    return { concerns: must(concerns) as unknown as ConcernRow[], openings: must(openings) };
  }
  async function openConcern(id: string) {
    const row = must(await supabase.rpc('open_concern', { p_concern: id }))[0];
    if (!row) throw new Error('not_allowed');
    return row as unknown as { player_name: string | null; about: string | null; body: string; reporter_name: string; reported_at: string };
  }
  async function markRecorded(id: string, reference: string): Promise<void> {
    must(await supabase.rpc('mark_concern_recorded', { p_concern: id, p_comet_reference: reference }));
  }
  async function loadStandards(academy: Academy) {
    const [standards, evidence] = await Promise.all([
      supabase.from('academy_standards').select('*').eq('framework', academy.framework).eq('level', academy.level ?? '').eq('season', academy.book.season).order('sort'),
      supabase.from('academy_evidence').select('*').eq('academy_id', academy.id),
    ]);
    return { standards: must(standards), evidence: must(evidence) };
  }
  async function saveEvidence(row: Pick<TablesInsert<'academy_evidence'>, 'academy_id' | 'standard_id' | 'summary' | 'owner_name' | 'current_until'>, by: string): Promise<void> {
    mustChange(await supabase.from('academy_evidence').upsert({ ...row, updated_by_name: by, updated_at: new Date().toISOString() }).select('standard_id'));
  }
  async function createAcademy(clubId: string, name: string, framework: string, level: string | null): Promise<string> {
    return must(await supabase.rpc('create_academy', { p_club: clubId, p_name: name, p_framework: framework, p_level: level as unknown as string }));
  }
  async function loadRulebooks(): Promise<Tables<'academy_rulebooks'>[]> {
    return must(await supabase.from('academy_rulebooks').select('*').order('nation'));
  }
  async function changeAcademy(id: string, patch: TablesUpdate<'academies'>): Promise<void> {
    mustChange(await supabase.from('academies').update(patch).eq('id', id).select('id'));
  }
  async function loadSettings(academy: Academy) {
    const [people, squads, linked, owned] = await Promise.all([
      supabase.rpc('get_academy_people', { p_academy: academy.id }),
      supabase.from('academy_squads').select('team_id').eq('academy_id', academy.id),
      supabase.from('club_teams').select('team_id').eq('club_id', academy.club_id),
      supabase.from('teams').select('id').eq('club_id', academy.club_id),
    ]);
    const ids = [...new Set([...must(linked).map((row) => row.team_id), ...must(owned).map((row) => row.id)])];
    const teams = ids.length ? must(await supabase.from('teams').select('id, name, age_group').in('id', ids).order('name')) : [];
    return { people: must(people), squadIds: must(squads).map((row) => row.team_id), teams };
  }
  async function setSquad(academyId: string, teamId: string, included: boolean): Promise<void> {
    mustChange(
      included
        ? await supabase.from('academy_squads').insert({ academy_id: academyId, team_id: teamId }).select('team_id')
        : await supabase.from('academy_squads').delete().eq('team_id', teamId).eq('academy_id', academyId).select('team_id'),
    );
  }
  async function addPerson(academyId: string, email: string, role: string, teamIds: string[]): Promise<'added' | 'no_account'> {
    return must(await supabase.rpc('add_academy_person', { p_academy: academyId, p_email: email, p_role: role, ...(teamIds.length ? { p_team_ids: teamIds } : {}) })) as 'added' | 'no_account';
  }
  async function removePerson(membershipId: string): Promise<void> {
    mustChange(await supabase.from('user_academies').delete().eq('id', membershipId).select('id'));
  }
  /** A child's plan as their family sees it, or null when their team is not an academy squad. */
  async function loadFamilyPlan(playerId: string): Promise<FamilyPlan | null> {
    const answer = await supabase.rpc('academy_family_plan', { p_player: playerId });
    if (answer.error) throw answer.error;
    return answer.data as unknown as FamilyPlan | null;
  }
  async function answerInvite(reviewId: string, coming: boolean): Promise<void> {
    must(await supabase.rpc('answer_review_invite', { p_review: reviewId, p_coming: coming }));
  }
  async function signAsParent(reviewId: string): Promise<void> {
    must(await supabase.rpc('sign_review_as_parent', { p_review: reviewId }));
  }
  async function logEffort(playerId: string, day: string, effort: number, minutes: number): Promise<void> {
    must(await supabase.from('training_load').insert({ player_id: playerId, session_date: day, rpe: effort, duration_minutes: minutes, load_au: effort * minutes }));
  }

  return {
    loadAcademy,
    loadAccess,
    loadPlayers,
    loadReviews,
    loadRecord,
    loadReview,
    addGoal,
    setGoalStatus,
    addNote,
    planReview,
    changeReview,
    saveVoice,
    signReview,
    changeTraining,
    endTrainingChanges,
    loadGrowth,
    addMeasurement,
    loadLoad,
    loadPlayDowns,
    submitPlayDown,
    answerPlayDown,
    loadInjuries,
    loadPastInjuries,
    loadInjuryHistory,
    addInjury,
    moveInjury,
    loadProspects,
    addProspect,
    changeProspect,
    removeProspect,
    addReport,
    addTrialMatch,
    reportConcern,
    loadConcerns,
    openConcern,
    markRecorded,
    loadStandards,
    saveEvidence,
    createAcademy,
    loadRulebooks,
    changeAcademy,
    loadSettings,
    setSquad,
    addPerson,
    removePerson,
    loadFamilyPlan,
    answerInvite,
    signAsParent,
    logEffort,
  };
}
