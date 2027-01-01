import { supabase } from '@/integrations/supabase/client';
import { careDb } from '@/lib/academy/db/care';

/** The website's academy reads and writes. They live in `lib/academy/db/care.ts`, which the phone app uses too. */
export * from '@/lib/academy/db/care';

const db = careDb(supabase);
export const {
  loadRecovery,
  saveRecoveryPlan,
  addExercise,
  endExercise,
  setSymptomFree,
  loadAvailability,
  setLookAgain,
  loadFood,
  saveFood,
  addFoodDrafts,
  removeFood,
  approveFood,
  loadCheckins,
  sawCheckin,
  loadClips,
  addClip,
  removeClip,
  loadPathway,
  savePathway,
  loadAftercare,
  startAftercare,
  recordCall,
  changeAftercare,
  endAftercare,
  loadFamilyCare,
  logRecoveryDay,
  agreeToCheckins,
  saveCheckin,
  loadPassport,
  savePassportWords,
  savePassportSummary,
} = db;

/** A first draft of what was agreed, for the coach to correct. Throws words that can be shown as they are. */
export async function draftReview(reviewId: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const answer = await fetch('/api/public/academy-review-draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify({ reviewId }),
  });
  const body = (await answer.json().catch(() => null)) as { draft?: string; error?: string } | null;
  if (!answer.ok || !body?.draft) throw new Error(`said: ${(body?.error ?? "The draft couldn't be written. Try again, or write it yourself").replace(/\.$/, "")}.`);
  return body.draft;
}
