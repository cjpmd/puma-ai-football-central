import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database, Json, Tables } from '@/integrations/supabase/types';
import { everyRow } from '@/lib/every-row';
import type { StaffChecks } from '@/lib/academy/checks';
import { viewAnswers, type CoachViews, type TrainingSession, type ViewAnswers } from '@/lib/academy/curriculum';
import type { Corner } from '@/lib/academy/rules';
import { ageOf } from '@/lib/academy/squads';

/** Reads and writes for the curriculum, staff checks and two coaches' views. Each one throws when the database says no. */

export type CurriculumTopic = Tables<'academy_curriculum'>;
export interface CoachedSquad { id: string; name: string; /** As the curriculum writes it, "U13". Null when the team has none we can read. */ age: string | null }
export type StaffCheckRow = StaffChecks & { user_id: string; person_name: string; roles: string[]; coaches: boolean; updated_at: string | null; updated_by_name: string | null };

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

const Answer = z.enum(viewAnswers);
const Views = z.object({
  given: z.boolean(),
  others: z.number(),
  views: z.array(z.object({ mine: z.boolean(), author: z.string(), answers: z.object({ technical: Answer, tactical: Answer, physical: Answer, psychological: Answer, social: Answer }), seen: z.string(), at: z.string() })),
});

export function curriculumDb(supabase: SupabaseClient<Database>) {
  /** Every age group's list, with what has been taken off it, which old sessions and goals still name. */
  async function loadCurriculum(academyId: string): Promise<CurriculumTopic[]> {
    return everyRow((from, to) => supabase.from('academy_curriculum').select('*').eq('academy_id', academyId).order('title').order('id').range(from, to));
  }
  async function addTopics(academyId: string, ageGroup: string, topics: { corner: string; title: string; detail: string | null }[]): Promise<void> {
    mustChange(await supabase.from('academy_curriculum').insert(topics.map((topic) => ({ academy_id: academyId, age_group: ageGroup, ...topic }))).select('id'));
  }
  async function changeTopic(id: string, patch: { corner?: Corner; title?: string; detail?: string | null; archived_at?: string }): Promise<void> {
    mustChange(await supabase.from('academy_curriculum').update(patch).eq('id', id).select('id'));
  }
  async function loadCoachedSquads(academyId: string): Promise<CoachedSquad[]> {
    return must(await supabase.rpc('academy_coached_squads', { p_academy: academyId })).map((row) => {
      const age = ageOf(row.age_group);
      return { id: row.team_id, name: row.team_name, age: age === null ? null : `U${age}` };
    });
  }
  async function loadTraining(academyId: string, from: string, to: string): Promise<TrainingSession[]> {
    const rows = await everyRow((first, last) => supabase.rpc('academy_training_topics', { p_academy: academyId, p_from: from, p_to: to }).range(first, last));
    return rows.map((row) => ({ id: row.event_id, teamId: row.team_id, title: row.title, day: row.day, startTime: (row.start_time as string | null) ?? null, topics: row.topics }));
  }
  async function setSessionTopics(eventId: string, topicIds: string[]): Promise<void> {
    done(await supabase.rpc('set_session_topics', { p_event: eventId, p_topics: topicIds }));
  }

  /** Everyone for the people who lead the academy, and only themselves for anyone else. */
  async function loadStaffChecks(academyId: string): Promise<StaffCheckRow[]> {
    return must(await supabase.rpc('academy_staff_check_list', { p_academy: academyId }));
  }
  async function saveStaffChecks(academyId: string, userId: string, row: StaffChecks): Promise<void> {
    done(await supabase.rpc('save_staff_checks', {
      p_academy: academyId, p_user: userId, p_background: orNull(row.background_on), p_background_again: orNull(row.background_again_on), p_references: orNull(row.references_on), p_wellbeing: orNull(row.wellbeing_on),
      p_policy: orNull(row.policy_on), p_first_aid_until: orNull(row.first_aid_until), p_licence: orNull(row.licence), p_licence_until: orNull(row.licence_until),
    }));
  }

  async function loadCoachViews(reviewId: string): Promise<CoachViews> {
    return Views.parse(must(await supabase.rpc('review_views', { p_review: reviewId })));
  }
  async function giveView(reviewId: string, answers: ViewAnswers, seen: string): Promise<void> {
    done(await supabase.rpc('give_view', { p_review: reviewId, p_answers: answers as unknown as Json, p_seen: seen }));
  }

  return { loadCurriculum, addTopics, changeTopic, loadCoachedSquads, loadTraining, setSessionTopics, loadStaffChecks, saveStaffChecks, loadCoachViews, giveView };
}
