import { supabase } from '@/integrations/supabase/client';
import { localDay } from '@/lib/academy/rules';
import { Family } from '@/lib/api-schemas/family';

/** Asks one of the operations the phone app uses, as whoever is signed in here. Its own words for a refusal come back in the error. */
export async function callApi(path: string, body?: unknown, method: 'GET' | 'POST' | 'DELETE' = body ? 'POST' : 'GET'): Promise<unknown> {
  const { data } = await supabase.auth.getSession();
  const answer = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const found: unknown = await answer.json().catch(() => null);
  if (answer.ok) return found;
  const said = found && typeof found === 'object' && 'error' in found && typeof found.error === 'string' && answer.status < 500 ? found.error : null;
  throw new Error(said ? `said: ${said}` : `Request failed: ${answer.status}`);
}
/** Every linked player together, from the same operation the phone app uses. */
export const loadFamily = async (): Promise<Family> => Family.parse(await callApi(`/api/public/family?input=${encodeURIComponent(JSON.stringify({ today: localDay() }))}`));
export const saveReply = (eventId: string, playerId: string | null, going: boolean) => callApi('/api/public/availability', { eventId, playerId, going });
export type FamilyChange = { kind: 'join'; first: string; second: string } | { kind: 'separate'; playerId: string } | { kind: 'share'; playerId: string; share: boolean };
export const changeFamily = (change: FamilyChange) => callApi('/api/public/family', { change });
