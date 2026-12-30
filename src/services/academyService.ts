import { supabase } from '@/integrations/supabase/client';
import { coreDb } from '@/lib/academy/db/core';
import type { AcademyPlayer } from '@/lib/academy/db/core';
import { setSquads, setTeamNameDisplay } from '@/lib/playerNames';

/** The website's academy reads and writes. They live in `lib/academy/db/core.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/core';

const db = coreDb(supabase);
export const {
  loadAcademy,
  loadAccess,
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
} = db;

/** Also tells shownName() how each team shows its players. */
export async function loadPlayers(academyId: string): Promise<AcademyPlayer[]> {
  const players = await db.loadPlayers(academyId);
  for (const player of players) setTeamNameDisplay(player.team_id, player.nameDisplay);
  setSquads(players);
  return players;
}
