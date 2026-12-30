import { supabase } from '@/integrations/supabase/client';
import { curriculumDb } from '@/lib/academy/db/curriculum';

/** The website's curriculum, staff checks and coaches' views. They live in `lib/academy/db/curriculum.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/curriculum';

const db = curriculumDb(supabase);
export const { loadCurriculum, addTopics, changeTopic, loadCoachedSquads, loadTraining, setSessionTopics, loadStaffChecks, saveStaffChecks, loadCoachViews, giveView } = db;
