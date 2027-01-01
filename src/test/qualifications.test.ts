import { describe, expect, it } from 'vitest';

import { inQualificationOrder, qualificationLine, qualificationLines, qualificationProblem, type Qualification } from '@/lib/qualifications';
import { ukToday } from '@/lib/phone-rules';

const today = '2027-01-10';
const one = (patch: Partial<Qualification>): Qualification => ({ id: '1', kind: 'badge', title: 'C Licence', awardedBy: null, gotOn: null, until: null, ...patch });

describe('what staff say they have trained in', () => {
  it('says what it is, who gave it and how long it lasts', () => {
    expect(qualificationLine(one({ awardedBy: 'The college', gotOn: '2025-05-03', until: '2028-05-03' }), today)).toEqual({ id: '1', title: 'C Licence', detail: 'Coaching badge, The college', when: 'Until 3 May 2028', state: 'ok' });
    expect(qualificationLine(one({ kind: 'course', gotOn: '2025-05-03' }), today)).toMatchObject({ detail: 'Course attended', when: '3 May 2025' });
    expect(qualificationLine(one({}), today)).toMatchObject({ detail: 'Coaching badge', when: '', state: 'ok' });
  });
  it('warns six weeks before, and counts the last day as still good', () => {
    const state = (until: string) => qualificationLine(one({ until }), today).state;
    expect([state('2027-02-22'), state('2027-02-21'), state(today), state('2027-01-09')]).toEqual(['ok', 'soon', 'soon', 'over']);
    expect(qualificationLine(one({ until: '2027-01-09' }), today).when).toBe('Ran out 9 January 2027');
  });
  it('puts badges first and the newest of a kind first', () => {
    const list = [one({ id: 'c', kind: 'course' }), one({ id: 'f', kind: 'first_aid' }), one({ id: 'old', gotOn: '2020-01-01' }), one({ id: 'new', gotOn: '2024-01-01' })];
    expect(inQualificationOrder(list).map((item) => item.id)).toEqual(['new', 'old', 'f', 'c']);
    expect(qualificationLines(list, today)).toHaveLength(4);
  });
  it('says what is wrong with a form', () => {
    const draft = one({});
    expect(qualificationProblem(draft, today)).toBeNull();
    expect(qualificationProblem({ ...draft, title: ' ' }, today)).toMatch(/called/);
    expect(qualificationProblem({ ...draft, gotOn: '2027-01-11' }, today)).toMatch(/future/);
    expect(qualificationProblem({ ...draft, gotOn: today, until: '2027-01-01' }, today)).toMatch(/run out/);
  });
  it("uses the UK's day", () => expect(ukToday(new Date('2026-07-01T23:30:00Z'))).toBe('2026-07-02'));
});
