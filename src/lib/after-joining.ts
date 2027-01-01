import type { Joined } from '@/lib/joining';
import { leftOf } from '@/lib/academy/joining';
import { logger } from '@/lib/logger';
import { loadMyJoining } from '@/services/academyJoiningService';

/** Where to go once someone has joined: the academy's joining form when it is waiting for them, and otherwise where they were going. */
export async function afterJoining<T extends string | null = string>(joined: Joined, otherwise: T = '/dashboard' as T): Promise<string | T> {
  if (joined.pending || !joined.playerId) return otherwise;
  try {
    const joiner = (await loadMyJoining()).find((entry) => entry.player === joined.playerId);
    return joiner && leftOf(joiner).length > 0 ? `/joining?player=${joiner.player}` : otherwise;
  } catch (error) {
    // They have joined all the same, and Home offers the form.
    logger.error('The joining form could not be read:', error);
    return otherwise;
  }
}
