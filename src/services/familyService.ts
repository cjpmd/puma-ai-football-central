import { supabase } from '@/integrations/supabase/client';
import { localDay } from '@/lib/academy/rules';
import { Family } from '@/lib/api-schemas/family';

async function call(path: string, body?: unknown): Promise<unknown> {
  const { data } = await supabase.auth.getSession();
  const answer = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!answer.ok) throw new Error(`Family request failed: ${answer.status}`);
  return answer.json();
}
/** Every linked player together, from the same operation the phone app uses. */
export const loadFamily = async (): Promise<Family> => Family.parse(await call(`/api/public/family?input=${encodeURIComponent(JSON.stringify({ today: localDay() }))}`));
export const saveReply = (eventId: string, playerId: string | null, going: boolean) => call('/api/public/availability', { eventId, playerId, going });
