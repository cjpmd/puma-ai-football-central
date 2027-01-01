import { supabase } from '@/integrations/supabase/client';
import { joiningDb } from '@/lib/academy/db/joining';

/** The website's joining form and the staff's list. They live in `lib/academy/db/joining.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/joining';

export const { loadMyJoining, saveJoining, loadJoining, loadJoiningCard, putRight, remindJoining } = joiningDb(supabase);
