import { supabase } from '@/integrations/supabase/client';
import { growingDb } from '@/lib/academy/db/growing';

/** The website's academy reads and writes. They live in `lib/academy/db/growing.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/growing';

const db = growingDb(supabase);
export const {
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
} = db;
