import { describe, expect, it } from 'vitest';

import { type Answer, answersFor, withAnswers } from '@/lib/event-availability';

const reply = (x: { user_id?: string; player_id?: string; status: string; role?: string }) => ({ user_id: null, player_id: null, role: 'player', ...x });

describe('answers to an event', () => {
  it('takes the reply saved for the player over an older one from a linked account', () => {
    const answers = answersFor(['a', 'b'], [reply({ user_id: 'mum', status: 'available' }), reply({ user_id: 'mum', player_id: 'a', status: 'unavailable' })], [
      { user_id: 'mum', player_id: 'a' },
      { user_id: 'mum', player_id: 'b' },
    ]);
    expect([...answers]).toEqual([['a', 'unavailable'], ['b', 'available']]);
  });

  it('counts any linked account that said yes, ignores staff replies, and is pending otherwise', () => {
    const links = [{ user_id: 'mum', player_id: 'a' }, { user_id: 'dad', player_id: 'a' }, { user_id: 'coach', player_id: 'b' }];
    const answers = answersFor(['a', 'b'], [reply({ user_id: 'mum', status: 'unavailable' }), reply({ user_id: 'dad', status: 'available' }), reply({ user_id: 'coach', status: 'available', role: 'coach' })], links);
    expect([...answers]).toEqual([['a', 'available'], ['b', 'pending']]);
  });

  it('changes only the answer, and hands back the same list when nothing is new', () => {
    const squad: { id: string; availabilityStatus: Answer; squadRole: string }[] = [
      { id: 'a', availabilityStatus: 'pending', squadRole: 'captain' },
      { id: 'c', availabilityStatus: 'available', squadRole: 'player' },
    ];
    expect(withAnswers(squad, new Map([['a', 'unavailable']]))).toEqual([{ id: 'a', availabilityStatus: 'unavailable', squadRole: 'captain' }, squad[1]]);
    expect(withAnswers(squad, new Map([['a', 'pending']]))).toBe(squad);
  });
});
