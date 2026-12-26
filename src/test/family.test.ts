import { describe, expect, it } from 'vitest';

import type { FamilyCare } from '@/lib/academy/care';
import type { FamilyPlan } from '@/lib/academy/db/core';
import { familyItems } from '@/lib/academy/family';

const today = '2026-12-26';
const plan = (over: Partial<FamilyPlan> = {}): FamilyPlan => ({ academyId: 'a', academyName: 'Academy', teamName: 'U14', concernsOpen: true, isParent: true, goals: [], notes: [], change: null, nextReview: null, reviews: [], ...over });
const review = (dueOn: string, over = {}) => ({ id: 'r', dueOn, time: '18:00', place: 'Clubhouse', withParent: true, coming: false, myWords: null, ...over });
const care = (over: Partial<FamilyCare> = {}): FamilyCare => ({ recovery: [], food: [], checkin: null, clips: [], ...over });
const kinds = (...args: Parameters<typeof familyItems>) => familyItems(...args).map((item) => [item.kind, item.waiting]);

describe('what a family sees about one child', () => {
  it('has nothing for a child who is not in an academy', () => expect(familyItems(null, care(), null, today)).toEqual([]));
  it('asks a parent about a review soon, and stops asking once they answer', () => {
    expect(kinds(plan({ nextReview: review('2026-12-30') }), null, null, today)).toEqual([['review', true]]);
    expect(kinds(plan({ nextReview: review('2026-12-30', { coming: true }) }), null, null, today)).toEqual([['review', false]]);
    expect(kinds(plan({ nextReview: review('2027-02-01') }), null, null, today)).toEqual([]);
  });
  it('never asks the player to answer for a parent', () => {
    const signed = { id: 'x', on: today, agreed: 'Words', coach: 'Coach', parentSigned: false };
    expect(kinds(plan({ isParent: false, nextReview: review('2026-12-30'), reviews: [signed] }), null, null, today)).toEqual([['review', false]]);
    expect(kinds(plan({ reviews: [signed] }), null, null, today)).toEqual([['sign', true]]);
  });
  it('offers a check-in without counting it as owed, and only once a parent has agreed', () => {
    const checkin = { agreed: true, mayAgree: true, latest: null };
    expect(kinds(plan(), care({ checkin }), null, today)).toEqual([['checkin', false]]);
    expect(kinds(plan(), care({ checkin: { ...checkin, agreed: false } }), null, today)).toEqual([]);
  });
});
