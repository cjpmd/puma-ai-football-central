import { supabase } from '@/integrations/supabase/client';
import { squadsDb } from '@/lib/academy/db/squads';

/** The website's teams, fixtures and call-ups. They live in `lib/academy/db/squads.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/squads';

const db = squadsDb(supabase);
export const {
  loadTeams, loadTeamPeople, loadStaffList, loadQualifications, createTeam, changeTeam, setTeamStaff, removeTeamStaff,
  loadCalendar, addFixtures, changeFixture, removeFixture,
  loadCallUpChoices, loadCallUpsFor, loadCallUps, callUp, answerCallUp, endCallUp, loadOtherSquads, setOtherSquad, loadPathwayTeams, setPathwayTeam, loadMyPathwayTeams,
  loadYearMove, startYearMove, changeYearMoveDay, decideYearMove, confirmYearMove, cancelYearMove, undoYearMove,
} = db;
