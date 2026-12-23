import { supabase } from '@/integrations/supabase/client';

export type Answer = 'available' | 'unavailable' | 'pending';

interface Reply {
  user_id: string | null;
  player_id: string | null;
  status: string;
  role: string;
}

const asAnswer = (status: string): Answer => (status === 'available' || status === 'unavailable' ? status : 'pending');

/**
 * Each player's answer. A reply saved for a player is that player's answer, whichever linked account saved it.
 * Older replies carry only the account: any linked account that said yes counts as yes.
 */
export function answersFor(playerIds: readonly string[], replies: readonly Reply[], links: readonly { user_id: string; player_id: string }[]): Map<string, Answer> {
  const byPlayer = new Map<string, Answer>();
  const byAccount = new Map<string, Answer>();
  for (const reply of replies) {
    if (reply.role !== 'player') continue;
    if (reply.player_id) {
      if (!byPlayer.has(reply.player_id)) byPlayer.set(reply.player_id, asAnswer(reply.status));
    } else if (reply.user_id && !byAccount.has(reply.user_id)) {
      byAccount.set(reply.user_id, asAnswer(reply.status));
    }
  }
  const accounts = new Map<string, string[]>();
  for (const link of links) accounts.set(link.player_id, [...(accounts.get(link.player_id) ?? []), link.user_id]);
  return new Map(
    playerIds.map((id) => {
      const own = byPlayer.get(id);
      if (own) return [id, own];
      const said = (accounts.get(id) ?? []).map((account) => byAccount.get(account));
      return [id, said.includes('available') ? 'available' : said.includes('unavailable') ? 'unavailable' : 'pending'];
    }),
  );
}

/** The answers as they stand in the database now. */
export async function loadAnswers(eventId: string, playerIds: readonly string[]): Promise<Map<string, Answer>> {
  if (playerIds.length === 0) return new Map();
  const [replies, links] = await Promise.all([
    supabase.from('event_availability').select('user_id, player_id, status, role').eq('event_id', eventId),
    supabase.from('user_players').select('user_id, player_id').in('player_id', [...playerIds]),
  ]);
  if (replies.error) throw replies.error;
  if (links.error) throw links.error;
  return answersFor(playerIds, replies.data, links.data);
}

/** The same players with their latest answers. The same list comes back when nothing changed, so nothing redraws. */
export function withAnswers<P extends { id: string; availabilityStatus: Answer | 'maybe' }>(players: P[], answers: ReadonlyMap<string, Answer>): P[] {
  const stale = (player: P) => answers.has(player.id) && answers.get(player.id) !== player.availabilityStatus;
  return players.some(stale) ? players.map((player) => (stale(player) ? { ...player, availabilityStatus: answers.get(player.id)! } : player)) : players;
}
