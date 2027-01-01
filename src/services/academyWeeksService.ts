import { supabase } from '@/integrations/supabase/client';
import { weeksDb } from '@/lib/academy/db/weeks';

/** The website's registers, week plans, squad lists, notices and report. They live in `lib/academy/db/weeks.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/weeks';

const db = weeksDb(supabase);
export const { loadRegister, saveRegister, loadRegisters, loadWeeks, saveWeek, addSquad, loadMyNotices, readNotice, loadSentNotices, loadReached, sendNotice, takeDownNotice, loadReport } = db;
