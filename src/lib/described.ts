import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { Done, Screen } from '@/lib/academy/phone/screen';
import { localDay } from '@/lib/academy/rules';

/**
 * The website's way to the screens the server describes for the phone. The performance screens are drawn from the very same words and numbers in both,
 * so nothing about a player can be worked out one way here and another way there.
 */
export const describedPath = (screen: string, id: string): string => `/performance?screen=${screen}&id=${encodeURIComponent(id)}`;

async function call(db: SupabaseClient<Database>, address: string, init: RequestInit = {}): Promise<unknown> {
  const { data } = await db.auth.getSession();
  const answer = await fetch(address, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` } });
  const body: unknown = await answer.json().catch(() => null);
  if (answer.ok) return body;
  const said = (body as { error?: unknown } | null)?.error;
  throw new Error(`said: ${(answer.status < 500 && typeof said === 'string' ? said : "That couldn't be loaded. Try again in a moment").replace(/\.$/, '')}.`);
}
export async function openDescribed(db: SupabaseClient<Database>, screen: string, id: string): Promise<Screen> {
  const body = await call(db, `/api/public/media?input=${encodeURIComponent(JSON.stringify({ today: localDay(), screen, id }))}`);
  return Screen.parse((body as { screen: unknown }).screen);
}
export const doDescribed = async (db: SupabaseClient<Database>, action: string, answers: Record<string, string>): Promise<Done> => Done.parse(await call(db, '/api/public/media', { method: 'POST', body: JSON.stringify({ today: localDay(), action, answers }) }));
