import { describe, expect, it } from 'vitest';

import { childrenOf, clashesFor, type FamilyRecord } from '@/lib/family-children';
import { headingAdvice, samePeriod, squadAge } from '@/lib/session-care';

const record = (id: string, name: string, teamId: string): FamilyRecord => ({ id, name, teamId, photoUrl: null });
const joined = (playerId: string, childId = 'c') => ({ playerId, childId, shares: false, mayChange: true });

describe('one child in several teams', () => {
  const children = childrenOf([record('a', 'Jamie', 'academy'), record('b', 'Jamie Kerr', 'club'), record('s', 'Ailsa', 'club')], [joined('a'), joined('b')]);
  it('is one child with a record in each', () => {
    expect(children.map((child) => [child.name, child.playerIds])).toEqual([['Jamie Kerr', ['a', 'b']], ['Ailsa', ['s']]]);
  });
  const event = (id: string, playerId: string, startTime: string | null, going: boolean | null = true, over = {}) => ({ id, title: id, isMatch: false, date: '2027-01-09', startTime, endTime: null, replies: [{ playerId, going }], ...over });
  it('is warned about when wanted in two places, and only then', () => {
    expect(clashesFor(children, [event('Training', 'a', '18:00'), event('Forfar', 'b', '19:00', null, { isMatch: true })]).map((clash) => [clash.eventId, clash.other, clash.at])).toEqual([['Training', 'v Forfar', '19:00'], ['Forfar', 'Training', '18:00']]);
    expect(clashesFor(children, [event('x', 'a', '18:00'), event('y', 'b', '19:30')])).toEqual([]);
    expect(clashesFor(children, [event('x', 'a', '18:00'), event('y', 'b', '18:00', false)])).toEqual([]);
    expect(clashesFor(children, [event('x', 'a', '18:00'), event('y', 's', '18:00')])).toEqual([]);
    expect(clashesFor(children, [event('x', 'a', null), event('y', 'b', '18:00')])).toEqual([]);
  });
});

describe('heading practice', () => {
  it('reads the age of a squad however it is written', () => {
    expect(['U13', 'under 13s', '13s', '2014s', 'U-13 Girls', 'Seniors', 'Dynamos', '', null].map((text) => squadAge(text, '2027-02-01'))).toEqual([13, 13, 13, 13, 13, 18, null, null, null]);
  });
  const advise = (age: number | null, headers: number | null, others: string[] = [], matches: string[] = []) => headingAdvice({ age, day: '2027-01-06', headers, others, matches });
  it('follows the limits for each age', () => {
    expect(advise(11, 1)).toHaveLength(1);
    expect(advise(12, 5, ['2027-01-20'])).toHaveLength(1);
    expect(advise(12, 6, ['2027-02-02'])).toEqual(["That's more than the 5 headers each recommended at this age."]);
    expect([advise(13, 5), advise(15, 10), advise(17, 30)]).toEqual([[], [], []]);
    expect(advise(14, 11, ['2027-01-04'])).toHaveLength(2);
    expect(advise(18, 20, [], ['2027-01-07'])).toEqual(['There is a match the day before or after.']);
    expect(advise(null, 5)[0]).toContain('age group');
    expect(advise(9, null)).toEqual([]);
  });
  it('counts a week from Monday to Sunday', () => {
    expect(samePeriod('week', '2027-01-04', '2027-01-10')).toBe(true);
    expect(samePeriod('week', '2027-01-10', '2027-01-11')).toBe(false);
  });
});
