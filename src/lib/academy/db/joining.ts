import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database, Json } from '@/integrations/supabase/types';
import { everyRow } from '@/lib/every-row';
import { permissionKinds } from '@/lib/media';
import { joiningParts, type Joiner, type JoiningCard, type JoiningPart, type JoiningRow } from '../joining';

/** Reads and writes for the joining form. Each one throws when the database says no. */
const text = z.string().nullable();
const state = z.enum(['yes', 'no', 'waiting']);
const part = z.enum(joiningParts);
const JoinerShape = z.array(z.object({
  player: z.string(), name: z.string(), teamId: z.string(), team: z.string(), academy: z.string(), self: z.boolean(), mayAnswer: z.boolean(),
  parts: z.array(z.object({ part, state: z.enum(['todo', 'check', 'done']) })),
  answers: z.object({
    born: text, wrong: text, oneName: text, oneWho: text, onePhone: text, twoName: text, twoWho: text, twoPhone: text, conditions: text, treatment: text, dietary: text, treatmentOk: z.boolean().nullable(), myName: text, myPhone: text,
    permissions: z.array(z.object({ kind: z.enum(permissionKinds), state, mine: z.boolean().nullable() })),
    kit: z.array(z.object({ name: z.string(), sizes: z.array(z.coerce.string()), size: text })),
    documents: z.array(z.object({ id: z.string(), title: z.string(), body: z.string(), link: text, agreed: z.boolean() })),
  }).nullable(),
}));
const CardShape = z.object({
  player: z.string(), contactsAt: text, oneName: text, oneWho: text, onePhone: text, twoName: text, twoWho: text, twoPhone: text, healthAt: text, conditions: text, treatment: text, dietary: text, treatmentOk: z.boolean().nullable(),
  permissions: z.array(z.object({ kind: z.enum(permissionKinds), state })), adults: z.array(z.object({ name: z.string(), email: text, phone: text })),
});
export type JoiningSave =
  | { part: 'details'; wrong: string }
  | { part: 'contacts'; oneName: string; oneWho: string; onePhone: string; twoName: string; twoWho: string; twoPhone: string }
  | { part: 'health'; conditions: string; treatment: string; nothing: boolean; dietary: string; treatmentOk: boolean | null }
  | { part: 'kit'; sizes: Record<string, string> }
  | { part: 'same' };

export function joiningDb(supabase: SupabaseClient<Database>) {
  async function loadMyJoining(): Promise<Joiner[]> {
    const { data, error } = await supabase.rpc('my_joining');
    if (error) throw error;
    return JoinerShape.parse(data);
  }
  async function saveJoining(playerId: string, answers: JoiningSave): Promise<void> {
    const { part: name, ...rest } = answers;
    const { error } = await supabase.rpc('save_joining', { p_player: playerId, p_part: name, p_answers: ('sizes' in rest ? rest.sizes : rest) as Json });
    if (error) throw error;
  }
  async function loadJoining(academyId: string): Promise<JoiningRow[]> {
    const rows = await everyRow((first, last) => supabase.rpc('academy_joining', { p_academy: academyId }).range(first, last));
    const known = (parts: string[]) => parts.filter((entry): entry is JoiningPart => part.safeParse(entry).success);
    return rows.map((row) => ({
      player: row.player_id, name: row.player_name, teamId: row.team_id, team: row.team_name, linked: row.linked, missing: known(row.missing), toCheck: known(row.to_check),
      wrong: (row.wrong as string | null) ?? null, remindedAt: (row.reminded_at as string | null) ?? null, mayOpen: row.may_open,
    }));
  }
  async function loadJoiningCard(playerId: string): Promise<JoiningCard> {
    const { data, error } = await supabase.rpc('player_joining_card', { p_player: playerId });
    if (error) throw error;
    return CardShape.parse(data);
  }
  async function putRight(playerId: string): Promise<void> {
    const { error } = await supabase.rpc('joining_put_right', { p_player: playerId });
    if (error) throw error;
  }
  /** Alerts the families in these squads who haven't finished. Gives the number of devices reached, or null when none could be sent. */
  async function remindJoining(teamIds: string[]): Promise<number | null> {
    let reached: number | null = null;
    for (const teamId of teamIds) {
      const sent = await supabase.functions.invoke('send-push-notification', { body: { joiningTeamId: teamId } }).catch(() => null);
      const count = (sent?.data as { sent?: unknown } | null | undefined)?.sent;
      if (!sent || sent.error || typeof count !== 'number') continue;
      reached = (reached ?? 0) + count;
      // Noted only once it has reached somebody, so a failed alert can be tried again.
      if (count > 0) {
        const { error } = await supabase.rpc('joining_reminded', { p_team: teamId });
        if (error) throw error;
      }
    }
    return reached;
  }
  return { loadMyJoining, saveJoining, loadJoining, loadJoiningCard, putRight, remindJoining };
}
/** What to tell the person who pressed Remind. */
export const remindedText = (reached: number | null): string =>
  reached === null ? "The reminder didn't go. Tell families another way." : reached === 0 ? "Nobody was reached. They were reminded today already, or don't have alerts on." : `Reminder sent to ${reached} ${reached === 1 ? 'device' : 'devices'}.`;
