import { supabase } from '@/integrations/supabase/client';
import { scoutingDb } from '@/lib/academy/db/scouting';

/** The website's scouting reads and writes. They live in `lib/academy/db/scouting.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/scouting';

const db = scoutingDb(supabase);
export const {
  loadScouts,
  saveScout,
  loadVisits,
  planVisit,
  changeVisit,
  finishVisit,
  removeVisit,
  loadOpenSessions,
  addOpenSession,
  countOpenSession,
  removeOpenSession,
  loadNeeds,
  addNeed,
  meetNeed,
  removeNeed,
} = db;
