import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

/**
 * Asks for the wellbeing officers to be emailed about a concern that is already saved. True only when an email was
 * accepted, so the person who reported it is never told someone knows when nobody does.
 */
export async function alertOfficers(supabase: SupabaseClient<Database>, concernId: string): Promise<boolean> {
  try {
    const alert = await supabase.functions.invoke('send-invitation-email', { body: { kind: 'wellbeing-alert', concernId } });
    return !alert.error && (alert.data as { success?: boolean } | null)?.success === true;
  } catch {
    return false;
  }
}
