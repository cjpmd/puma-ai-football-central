import { describe, expect, it } from 'vitest';

import { agesFor, balanceOf, clubLetter, compareReports, isEarly, nextFor, parentsLetter, scoutMissing, tellFamilyBy, ukMoment, visitState, type ProspectRow, type ReportRow, type VisitRow } from '@/lib/academy/scouting';

const today = '2026-12-27';
const kid = (part: Partial<ProspectRow> = {}): ProspectRow => ({
  id: 'k', name: 'Callum Reid', age_group: 'U13', birth_date: null, current_club: 'Local Boys Club', stage: 'watching', created_at: '2026-12-01T10:00:00Z', delete_after: '2027-12-01', registered_with: 'grassroots', found_through: 'match',
  club_asked_on: null, club_agreed_on: null, parents_agreed_on: null, registration_checked_on: null, medical_received_on: null, decision_explained_on: null, family_told_on: null, look_again_on: null, trial_ends_on: null, ...part,
});
const report = (who: string, part: Partial<ReportRow> = {}): ReportRow => ({ prospect_id: 'k', author_id: who, author_name: who, advice: 'watch_again', ...part });
const two = [report('Ann'), report('Bob')];

describe('early years', () => {
  it('ends at under 9s, and those ages are offered only once switched on', () => {
    expect(['U6', 'U9', 'U10', 'U19'].map(isEarly)).toEqual([true, true, false, false]);
    expect(agesFor(false)).toEqual(['U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U18', 'U19']);
    expect(agesFor(true)[0]).toBe('U6');
    expect(agesFor(true).at(-1)).toBe('U19');
  });
});

describe('what to do next', () => {
  it('goes in the order the rules do: second opinion, their club, their parents, checks', () => {
    expect(nextFor(kid({ registered_with: null }), two, today).text).toMatch(/where they are registered/);
    expect(nextFor(kid(), [], today).text).toMatch(/Send a scout/);
    expect(nextFor(kid(), [report('Ann'), report('Ann')], today).text).toMatch(/second person/);
    expect(nextFor(kid(), two, today).text).toMatch(/Write to their club/);
    expect(nextFor(kid({ club_asked_on: '2026-12-20' }), two, today).text).toMatch(/Waiting for their club/);
    expect(nextFor(kid({ club_agreed_on: '2026-12-21' }), two, today).text).toMatch(/parents/);
    expect(nextFor(kid({ club_agreed_on: '2026-12-21', parents_agreed_on: '2026-12-22' }), two, today).text).toMatch(/checks/);
  });
  it("never suggests contact with another academy's player", () => {
    expect(nextFor(kid({ registered_with: 'academy' }), two, today)).toMatchObject({ tone: 'bad', text: expect.stringMatching(/Don't contact/) });
  });
  it('asks for an answer once a trial is over', () => {
    expect(nextFor(kid({ stage: 'trial', trial_ends_on: '2026-12-26' }), two, today).tone).toBe('bad');
    expect(nextFor(kid({ stage: 'trial', trial_ends_on: today }), two, today).tone).toBe('plain');
  });
});

describe('telling the family', () => {
  it('allows one month, ending on the last day of a shorter one', () => {
    expect(tellFamilyBy(kid())).toBe('2027-01-01');
    expect(tellFamilyBy(kid({ created_at: '2027-01-31T10:00:00Z' }))).toBe('2027-02-28');
    expect(tellFamilyBy(kid({ created_at: '2026-12-31T10:00:00Z' }))).toBe('2027-01-31');
    expect(tellFamilyBy(kid({ family_told_on: today }))).toBeNull();
  });
});

describe('visits', () => {
  const visit = (part: Partial<VisitRow> = {}): VisitRow => ({ kind: 'academy_match', starts_at: '2027-01-09T14:00:00Z', host_told_at: null, host_agreed_on: null, done_at: null, ...part });
  const at = (moment: string) => new Date(moment);
  it("needs 72 hours' notice for an academy match, to the minute", () => {
    expect(visitState(visit(), at('2027-01-06T14:00:00Z')).tone).toBe('warn');
    expect(visitState(visit(), at('2027-01-06T14:00:01Z')).text).toMatch(/Too late/);
    expect(visitState(visit({ host_told_at: '2027-01-06T14:00:00Z' }), at('2027-01-08T00:00:00Z')).tone).toBe('good');
    expect(visitState(visit({ host_told_at: '2027-01-06T14:00:01Z' }), at('2027-01-08T00:00:00Z')).text).toMatch(/only if they agree/);
    expect(visitState(visit({ host_told_at: '2027-01-07T14:00:00Z', host_agreed_on: '2027-01-08' }), at('2027-01-08T00:00:00Z')).tone).toBe('good');
  });
  it('needs agreement for training and schools, and no notice for a grassroots match', () => {
    for (const kind of ['academy_training', 'club_training', 'school']) {
      expect(visitState(visit({ kind }), at('2027-01-01T00:00:00Z')).act).toBe(true);
      expect(visitState(visit({ kind, host_agreed_on: today }), at('2027-01-01T00:00:00Z')).act).toBe(false);
    }
    expect(visitState(visit({ kind: 'club_match' }), at('2027-01-01T00:00:00Z')).act).toBe(false);
  });
  it('reads a kick-off as UK time in winter and summer', () => {
    expect(ukMoment('2027-01-09', '14:00')).toBe('2027-01-09T14:00:00.000Z');
    expect(ukMoment('2027-06-09', '14:00')).toBe('2027-06-09T13:00:00.000Z');
    expect(ukMoment('2027-06-09', '00:30')).toBe('2027-06-08T23:30:00.000Z');
  });
});

describe('reports side by side', () => {
  it('flags only opposite views, needs two people, and never adds anything up', () => {
    const found = compareReports([report('Ann', { on_ball: 'rarely', decisions: 'often' }), report('Bob', { on_ball: 'often', decisions: 'sometimes', movement: 'often' })]);
    expect(found.map((entry) => [entry.behaviour, entry.differ])).toEqual([['on_ball', true], ['decisions', false]]);
    expect(Object.keys(found[0]!).sort()).toEqual(['behaviour', 'differ', 'seen']);
  });
});

describe('scouts', () => {
  const checked = { pvg_on: today, references_on: today, wellbeing_on: today, code_on: today, talent_id: 'working', card_ends_on: today };
  it('names each thing missing, and counts a card on its last day', () => {
    expect(scoutMissing(checked, today)).toEqual([]);
    expect(scoutMissing({ ...checked, pvg_on: null, talent_id: 'none', card_ends_on: '2026-12-26' }, today)).toEqual(['PVG membership', 'talent ID course', 'ID card renewal']);
  });
});

describe('balance', () => {
  it('counts found and given a trial by quarter, including trials that ended', () => {
    const rows = [kid({ id: 'a', birth_date: '2014-01-02', stage: 'trial' }), kid({ id: 'b', birth_date: '2014-03-31', stage: 'not_now' }), kid({ id: 'c', birth_date: '2014-10-01' }), kid({ id: 'd' })];
    const found = balanceOf(rows, new Set(['b']));
    expect(found.known).toBe(3);
    expect(found.quarters.map((entry) => [entry.found, entry.trialled])).toEqual([[2, 2], [0, 0], [0, 0], [1, 0]]);
    expect(found.early).toBe(2);
  });
});

describe('letters', () => {
  it('promise no place, name the deletion day, and leave the limit out when there is none', () => {
    const letter = parentsLetter('Academy', { ...kid(), trial_contact: 'Sam' }, 5);
    expect(letter).toMatch(/can't promise a place/);
    expect(letter).toMatch(/1 December 2027/);
    expect(letter).toMatch(/up to 5 trial matches/);
    expect(parentsLetter('Academy', { ...kid(), trial_contact: null }, null)).not.toMatch(/up to/);
    expect(clubLetter('Academy', kid())).toMatch(/haven't contacted them/);
  });
});
