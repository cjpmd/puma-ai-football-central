import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Tables, TablesInsert } from '@/integrations/supabase/types';
import { FamilyGrowing, type FamilyKind, type Helped, type TimeRow } from '@/lib/academy/growing';

/** Reads and writes for playing time, late developers, meetings, school, video, tests, steps, coaches and mind skills. Each one throws when the database says no. */

export type Action = Tables<'academy_actions'>;
export type Futures = Tables<'academy_futures'>;
export type SchoolNote = Tables<'academy_school_notes'>;
export type Exam = Tables<'academy_exams'>;
export type Milestone = Tables<'academy_milestones'>;
export type CoachPlan = Tables<'academy_coach_plans'>;
export type CoachLog = Tables<'academy_coach_log'>;
export type MindFocus = Tables<'academy_mind_focus'>;
export type Clip = Tables<'academy_goal_clips'>;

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
const PAGE = 1000;
async function everyRow<T>(read: (from: number, to: number) => PromiseLike<Answer<T[] | null>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = must(await read(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}
/** The generated types can't say that a text or date argument may be empty. */
const orNull = (value: string): string => (value.trim() || null) as unknown as string;

export interface PlayingTime {
  player_id: string;
  matches: number;
  minutes: number;
  other_team_matches: number;
  squad_matches: number;
  squad_minutes: number;
  possible_minutes: number;
  positions: { position: string; minutes: number }[];
}

// Late developers
export interface AgeRow {
  player_id: string;
  age: number;
  quarter: number;
}

// Meetings
export interface StaffMember {
  user_id: string;
  person_name: string;
  roles: string[];
  coaches: boolean;
}

// Fitness tests
export interface TestRow {
  player_id: string;
  test_name: string;
  unit: string | null;
  test_date: string;
  value: number;
}

/** Everything, asked as whoever the client is signed in as. The website passes its own client and the phone's operations pass the caller's. */
export function growingDb(supabase: SupabaseClient<Database>) {
  // Time on the ball and playing time
  async function loadBallTime(academyId: string): Promise<Map<string, TimeRow[]>> {
    const rows = await everyRow((from, to) => supabase.rpc('academy_ball_time', { p_academy: academyId }).range(from, to));
    const found = new Map<string, TimeRow[]>();
    for (const { player_id, ...row } of rows) found.set(player_id, [...(found.get(player_id) ?? []), row]);
    return found;
  }
  async function loadPlayingTime(academyId: string, from: string): Promise<PlayingTime[]> {
    return must(await supabase.rpc('academy_playing_time', { p_academy: academyId, p_from: from })) as unknown as PlayingTime[];
  }
  async function logSquadTraining(teamId: string, day: string, minutes: number, playerIds: string[]): Promise<void> {
    must(await supabase.rpc('log_squad_training', { p_team: teamId, p_day: day, p_minutes: minutes, p_players: playerIds }));
  }
  async function loadAges(academyId: string): Promise<AgeRow[]> {
    return must(await supabase.rpc('academy_ages', { p_academy: academyId })).map((row) => ({ ...row, age: Number(row.age) }));
  }
  async function loadBandGroups(academyId: string, from: string) {
    return must(await supabase.from('academy_band_groups').select('*, academy_band_players(player_id)').eq('academy_id', academyId).gte('on_day', from).order('on_day').limit(50));
  }
  async function planBandGroup(academyId: string, group: { title: string; day: string; time: string; place: string; playerIds: string[] }): Promise<void> {
    must(await supabase.rpc('plan_band_group', { p_academy: academyId, p_title: group.title, p_day: group.day, p_time: orNull(group.time), p_place: orNull(group.place), p_players: group.playerIds }));
  }
  async function removeBandGroup(id: string): Promise<void> {
    mustChange(await supabase.from('academy_band_groups').delete().eq('id', id).select('id'));
  }
  async function loadFutures(playerIds: string[]): Promise<Futures[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_futures').select('*').in('player_id', playerIds).order('review_on'));
  }
  async function saveFutures(isNew: boolean, playerId: string, row: { why: string; support: string; review_on: string; family_told_on: string | null }): Promise<void> {
    mustChange(
      isNew
        ? await supabase.from('academy_futures').insert({ player_id: playerId, ...row }).select('player_id')
        : await supabase.from('academy_futures').update(row).eq('player_id', playerId).select('player_id'),
    );
  }
  async function removeFutures(playerId: string): Promise<void> {
    mustChange(await supabase.from('academy_futures').delete().eq('player_id', playerId).select('player_id'));
  }
  async function loadStaff(academyId: string): Promise<StaffMember[]> {
    return must(await supabase.rpc('academy_staff', { p_academy: academyId }));
  }
  async function loadOpenActions(playerIds: string[]): Promise<Action[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_actions').select('*').in('player_id', playerIds).is('done_at', null).order('due_on').limit(1000));
  }
  async function addAction(playerId: string, body: string, ownerId: string, dueOn: string): Promise<void> {
    done(await supabase.rpc('add_action', { p_player: playerId, p_body: body, p_owner: ownerId, p_due: dueOn }));
  }
  async function finishAction(id: string): Promise<void> {
    mustChange(await supabase.from('academy_actions').update({ done_at: new Date().toISOString() }).eq('id', id).select('id'));
  }
  async function loadGoals(playerIds: string[], achievedToo = false): Promise<Tables<'academy_goals'>[]> {
    if (playerIds.length === 0) return [];
    return everyRow((from, to) => supabase.from('academy_goals').select('*').in('player_id', playerIds).not('status', 'in', achievedToo ? '(dropped)' : '(dropped,achieved)').order('created_at').order('id').range(from, to));
  }
  // School and life
  async function loadSchoolNotes(playerIds: string[]): Promise<SchoolNote[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_school_notes').select('*').in('player_id', playerIds).order('noted_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000));
  }
  async function addSchoolNote(row: Pick<TablesInsert<'academy_school_notes'>, 'player_id' | 'noted_on' | 'attendance' | 'going' | 'note'>): Promise<void> {
    mustChange(await supabase.from('academy_school_notes').insert(row).select('id'));
  }
  async function loadExams(playerIds: string[], from: string): Promise<Exam[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_exams').select('*').in('player_id', playerIds).gte('ends_on', from).order('starts_on').limit(1000));
  }
  async function saveExam(playerId: string, what: string, from: string, to: string): Promise<void> {
    done(await supabase.rpc('save_exam', { p_player: playerId, p_what: what, p_from: from, p_to: to }));
  }
  async function removeExam(id: string): Promise<void> {
    done(await supabase.rpc('remove_exam', { p_exam: id }));
  }
  async function loadWorkshops(academyId: string) {
    return must(await supabase.from('academy_workshops').select('*, academy_workshop_players(player_id)').eq('academy_id', academyId).order('held_on', { ascending: false }).limit(50));
  }
  async function saveWorkshop(academyId: string, day: string, title: string, ledBy: string, playerIds: string[]): Promise<void> {
    done(await supabase.rpc('save_workshop', { p_academy: academyId, p_day: day, p_title: title, p_led_by: orNull(ledBy), p_players: playerIds }));
  }
  // Video
  async function loadAllClips(playerIds: string[]): Promise<(Clip & { academy_goals: { title: string } })[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_goal_clips').select('*, academy_goals!inner(title)').in('player_id', playerIds).order('created_at', { ascending: false }).limit(500)) as (Clip & { academy_goals: { title: string } })[];
  }
  async function answerClip(id: string, answer: string): Promise<void> {
    done(await supabase.rpc('answer_clip', { p_clip: id, p_answer: answer }));
  }
  async function loadTests(academyId: string): Promise<TestRow[]> {
    return (await everyRow((from, to) => supabase.rpc('academy_tests', { p_academy: academyId }).range(from, to))).map((row) => ({ ...row, value: Number(row.value) }));
  }
  async function saveTests(day: string, test: string, unit: string, results: Record<string, number>): Promise<void> {
    must(await supabase.rpc('save_academy_tests', { p_day: day, p_test: test, p_unit: unit, p_results: results }));
  }
  // Steps towards the first team
  async function loadMilestones(playerIds: string[]): Promise<Milestone[]> {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_milestones').select('*').in('player_id', playerIds).order('happened_on', { ascending: false }).limit(1000));
  }
  async function addMilestone(row: Pick<TablesInsert<'academy_milestones'>, 'player_id' | 'kind' | 'happened_on' | 'ends_on' | 'detail'>): Promise<void> {
    mustChange(await supabase.from('academy_milestones').insert(row).select('id'));
  }
  async function removeMilestone(id: string): Promise<void> {
    mustChange(await supabase.from('academy_milestones').delete().eq('id', id).select('id'));
  }
  // Coaches
  async function loadCoachWork(academyId: string, season: { label: string; from: string }) {
    const [plans, log] = await Promise.all([
      supabase.from('academy_coach_plans').select('*').eq('academy_id', academyId).eq('season', season.label),
      supabase.from('academy_coach_log').select('*').eq('academy_id', academyId).gte('on_day', season.from).order('on_day', { ascending: false }).limit(1000),
    ]);
    return { plans: must(plans), log: must(log) };
  }
  async function saveCoachPlan(academyId: string, userId: string, season: string, plan: { workingOn: string; support: string; reviewOn: string }): Promise<void> {
    done(await supabase.rpc('save_coach_plan', { p_academy: academyId, p_user: userId, p_season: season, p_working_on: plan.workingOn, p_support: orNull(plan.support), p_review_on: orNull(plan.reviewOn) }));
  }
  async function addCoachLog(row: Pick<TablesInsert<'academy_coach_log'>, 'academy_id' | 'user_id' | 'on_day' | 'kind' | 'title' | 'hours' | 'learned'>): Promise<void> {
    mustChange(await supabase.from('academy_coach_log').insert(row).select('id'));
  }
  async function removeCoachLog(id: string): Promise<void> {
    mustChange(await supabase.from('academy_coach_log').delete().eq('id', id).select('id'));
  }
  // Mind skills
  async function loadMind(playerIds: string[]) {
    if (playerIds.length === 0) return [];
    return must(await supabase.from('academy_mind_focus').select('*, academy_mind_tries(day, helped)').in('player_id', playerIds).order('created_at', { ascending: false }).limit(1000));
  }
  async function setMindSkill(playerId: string, skill: string, practice: string): Promise<void> {
    mustChange(await supabase.from('academy_mind_focus').insert({ player_id: playerId, skill, practice: practice.trim() }).select('id'));
  }
  async function endMindSkill(id: string): Promise<void> {
    mustChange(await supabase.from('academy_mind_focus').update({ ended_at: new Date().toISOString() }).eq('id', id).select('id'));
  }
  // The family's own view
  async function loadFamilyGrowing(playerId: string): Promise<FamilyGrowing | null> {
    const answer = await supabase.rpc('academy_family_growing', { p_player: playerId });
    if (answer.error) throw answer.error;
    return answer.data === null ? null : FamilyGrowing.parse(answer.data);
  }
  async function savePractice(playerId: string, day: string, kind: FamilyKind, minutes: number, what: string): Promise<void> {
    done(await supabase.rpc('save_practice', { p_player: playerId, p_day: day, p_kind: kind, p_minutes: minutes, p_what: what }));
  }
  async function removePractice(id: string): Promise<void> {
    done(await supabase.rpc('remove_practice', { p_practice: id }));
  }
  async function logMindTry(focusId: string, day: string, helped: Helped): Promise<void> {
    done(await supabase.rpc('log_mind_try', { p_focus: focusId, p_day: day, p_helped: helped }));
  }

  return {
    loadBallTime,
    loadPlayingTime,
    logSquadTraining,
    loadAges,
    loadBandGroups,
    planBandGroup,
    removeBandGroup,
    loadFutures,
    saveFutures,
    removeFutures,
    loadStaff,
    loadOpenActions,
    addAction,
    finishAction,
    loadGoals,
    loadSchoolNotes,
    addSchoolNote,
    loadExams,
    saveExam,
    removeExam,
    loadWorkshops,
    saveWorkshop,
    loadAllClips,
    answerClip,
    loadTests,
    saveTests,
    loadMilestones,
    addMilestone,
    removeMilestone,
    loadCoachWork,
    saveCoachPlan,
    addCoachLog,
    removeCoachLog,
    loadMind,
    setMindSkill,
    endMindSkill,
    loadFamilyGrowing,
    savePractice,
    removePractice,
    logMindTry,
  };
}
