import { describe, expect, it } from 'vitest';

import { agesFor, balanceOf, bankHolidays, caseSystem, checksFor, clubLetter, compareReports, isEarly, lateHalf, matchLimit, nextFor, noticeOver, parentsLetter, quarterLabels, schoolLetter, standardsMissing, scoutMissing, tellFamilyBy, tellHostBy, trialBlocks, trialLastDay, ukMoment, visitState, type Rulebook, type ProspectRow, type ReportRow, type VisitRow } from '@/lib/academy/scouting';
import { playDownText } from '@/lib/academy/growth';
import { levelName } from '@/lib/academy/rules';

const today = '2026-12-27';
/** As the migration writes them; supabase/tests/academy/scouting.sql checks the database's own use of them. */
const scotland: Rulebook = {
  framework: 'cas', name: 'Club Academy Scotland', nation: 'Scotland', season: '2025/26', recruitment_ready: true, early_last: 9, new_year_on: null, year_starts: 1, club_first: 'permission', notice_days: 0, school_notice: false, academy_consent: false,
  league_confirms_trial: false, travel_young_minutes: null, travel_older_minutes: null, trial_matches_counted: true, trial_match_free_age: 'U11', trial_weeks: null, trial_extra_weeks: null, trialists_a_match: 'Three', visit_notice: 'hours',
  visit_notice_hours: 72, background_check: 'PVG membership', talent_ok: ['working', 'level1', 'level2', 'level3'], scout_with_league: false, source: null,
  level_label: 'Club Academy Scotland level', levels: [{ value: 'elite', label: 'Elite' }], standards_from: "the Scottish FA's 2025/26 minimum criteria", play_down_by: 'The Scottish FA', play_down_opens: [1, 4, 7, 10], wellbeing_years: 3, policy_yearly: true, first_aid_needed: false, case_system: 'COMET',
};
const england: Rulebook = {
  ...scotland, framework: 'eppp', name: 'Premier League and EFL academies', nation: 'England', early_last: 8, year_starts: 9, club_first: 'notice', notice_days: 7, school_notice: true, academy_consent: true, league_confirms_trial: true,
  travel_young_minutes: 60, travel_older_minutes: 90, trial_matches_counted: false, trial_match_free_age: null, trial_weeks: 8, trial_extra_weeks: 4, trialists_a_match: null, visit_notice: 'noon_working_day', visit_notice_hours: null,
  background_check: 'enhanced DBS check', talent_ok: ['held'], scout_with_league: true,
  level_label: 'Academy category', levels: [{ value: 'category1', label: 'Category 1' }], standards_from: "the Premier League's rules", play_down_by: null, play_down_opens: null, case_system: null,
};
const kid = (part: Partial<ProspectRow> = {}): ProspectRow => ({
  id: 'k', name: 'Callum Reid', age_group: 'U13', birth_date: null, current_club: 'Local Boys Club', stage: 'watching', created_at: '2026-12-01T10:00:00Z', delete_after: '2027-12-01', registered_with: 'grassroots', found_through: 'match',
  club_asked_on: null, club_agreed_on: null, parents_agreed_on: null, registration_checked_on: null, medical_received_on: null, decision_explained_on: null, family_told_on: null, look_again_on: null, trial_ends_on: null, school_told_on: null, league_confirmed_on: null, travel_checked_on: null, trial_started_on: null, trial_extended_on: null, ...part,
});
const report = (who: string, part: Partial<ReportRow> = {}): ReportRow => ({ prospect_id: 'k', author_id: who, author_name: who, advice: 'watch_again', ...part });
const two = [report('Ann'), report('Bob')];

describe('early years', () => {
  it('ends at under 9s, and those ages are offered only once switched on', () => {
    expect(['U6', 'U9', 'U10', 'U19'].map((age) => isEarly(age, scotland))).toEqual([true, true, false, false]);
    expect(agesFor(scotland, false)).toEqual(['U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U18', 'U19']);
    expect(agesFor(scotland, true)[0]).toBe('U6');
    expect(agesFor(scotland, true).at(-1)).toBe('U19');
  });
});

describe('what to do next', () => {
  it('goes in the order the rules do: second opinion, their club, their parents, checks', () => {
    expect(nextFor(kid({ registered_with: null }), two, today, scotland).text).toMatch(/where they are registered/);
    expect(nextFor(kid(), [], today, scotland).text).toMatch(/Send a scout/);
    expect(nextFor(kid(), [report('Ann'), report('Ann')], today, scotland).text).toMatch(/second person/);
    expect(nextFor(kid(), two, today, scotland).text).toMatch(/Write to their club/);
    expect(nextFor(kid({ club_asked_on: '2026-12-20' }), two, today, scotland).text).toMatch(/Waiting for their club/);
    expect(nextFor(kid({ club_agreed_on: '2026-12-21' }), two, today, scotland).text).toMatch(/parents/);
    expect(nextFor(kid({ club_agreed_on: '2026-12-21', parents_agreed_on: '2026-12-22' }), two, today, scotland).text).toMatch(/checks/);
  });
  it("never suggests contact with another academy's player", () => {
    expect(nextFor(kid({ registered_with: 'academy' }), two, today, scotland)).toMatchObject({ tone: 'bad', text: expect.stringMatching(/Don't contact/) });
  });
  it('asks for an answer once a trial is over', () => {
    expect(nextFor(kid({ stage: 'trial', trial_ends_on: '2026-12-26' }), two, today, scotland).tone).toBe('bad');
    expect(nextFor(kid({ stage: 'trial', trial_ends_on: today }), two, today, scotland).tone).toBe('plain');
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
    expect(visitState(visit(), at('2027-01-06T14:00:00Z'), scotland).tone).toBe('warn');
    expect(visitState(visit(), at('2027-01-06T14:00:01Z'), scotland).text).toMatch(/Too late/);
    expect(visitState(visit({ host_told_at: '2027-01-06T14:00:00Z' }), at('2027-01-08T00:00:00Z'), scotland).tone).toBe('good');
    expect(visitState(visit({ host_told_at: '2027-01-06T14:00:01Z' }), at('2027-01-08T00:00:00Z'), scotland).text).toMatch(/only if they agree/);
    expect(visitState(visit({ host_told_at: '2027-01-07T14:00:00Z', host_agreed_on: '2027-01-08' }), at('2027-01-08T00:00:00Z'), scotland).tone).toBe('good');
  });
  it('needs agreement for training and schools, and no notice for a grassroots match', () => {
    for (const kind of ['academy_training', 'club_training', 'school']) {
      expect(visitState(visit({ kind }), at('2027-01-01T00:00:00Z'), scotland).act).toBe(true);
      expect(visitState(visit({ kind, host_agreed_on: today }), at('2027-01-01T00:00:00Z'), scotland).act).toBe(false);
    }
    expect(visitState(visit({ kind: 'club_match' }), at('2027-01-01T00:00:00Z'), scotland).act).toBe(false);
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
  const checked = { league_on: null, background_on: today, references_on: today, wellbeing_on: today, code_on: today, talent_id: 'working', card_ends_on: today };
  it('names each thing missing, and counts a card on its last day', () => {
    expect(scoutMissing(checked, today, scotland)).toEqual([]);
    expect(scoutMissing({ ...checked, background_on: null, talent_id: 'none', card_ends_on: '2026-12-26' }, today, scotland)).toEqual(['PVG membership', 'talent ID course', 'ID card renewal']);
  });
});

describe('balance', () => {
  it('counts found and given a trial by quarter, including trials that ended', () => {
    const rows = [kid({ id: 'a', birth_date: '2014-01-02', stage: 'trial' }), kid({ id: 'b', birth_date: '2014-03-31', stage: 'not_now' }), kid({ id: 'c', birth_date: '2014-10-01' }), kid({ id: 'd' })];
    const found = balanceOf(rows, new Set(['b']), scotland);
    expect(found.known).toBe(3);
    expect(found.quarters.map((entry) => [entry.found, entry.trialled])).toEqual([[2, 2], [0, 0], [0, 0], [1, 0]]);
    expect(found.early).toBe(2);
  });
});

describe('letters', () => {
  it('promise no place, name the deletion day, and leave the limit out when there is none', () => {
    const letter = parentsLetter('Academy', { ...kid(), trial_contact: 'Sam' }, 5, scotland);
    expect(letter).toMatch(/can't promise a place/);
    expect(letter).toMatch(/1 December 2027/);
    expect(letter).toMatch(/up to 5 trial matches/);
    expect(parentsLetter('Academy', { ...kid(), trial_contact: null }, null, scotland)).not.toMatch(/up to/);
    expect(clubLetter('Academy', kid(), scotland)).toMatch(/haven't contacted them/);
  });
});

describe('England', () => {
  const told = { club_asked_on: '2026-12-20', school_told_on: '2026-12-20' };
  const ticked = { registration_checked_on: today, parents_agreed_on: today, medical_received_on: today, decision_explained_on: today };
  it('starts at under 9 and counts weeks, not matches', () => {
    expect(['U8', 'U9'].map((age) => isEarly(age, england))).toEqual([true, false]);
    expect(agesFor(england, false)[0]).toBe('U9');
    expect(matchLimit({ trial_match_limit: 5 }, england, 'U13')).toBeNull();
    expect(matchLimit({ trial_match_limit: 5 }, scotland, 'U13')).toBe(5);
    expect(matchLimit({ trial_match_limit: 5 }, scotland, 'U11')).toBeNull();
    const row = { trial_started_on: '2027-01-04', trial_extended_on: null, age_group: 'U13' };
    expect(trialLastDay(row, england, today)).toBe('2027-02-28');
    expect(trialLastDay({ ...row, trial_extended_on: today }, england, today)).toBe('2027-03-28');
    expect(trialLastDay({ ...row, age_group: 'U17', trial_extended_on: today }, england, today)).toBe('2027-02-28');
    expect(trialLastDay(row, scotland, today)).toBeNull();
  });
  it('gives the club and the school seven days, and asks no permission of a grassroots club', () => {
    expect(nextFor(kid(), two, today, england).text).toMatch(/parents/);
    expect(noticeOver(kid(), england)).toBeNull();
    expect(noticeOver(kid(told), england)).toBe(today);
    expect(noticeOver(kid({ ...told, school_told_on: '2026-12-22' }), england)).toBe('2026-12-29');
    expect(noticeOver(kid({ age_group: 'U17', club_asked_on: '2026-12-20' }), england)).toBe(today);
    expect(noticeOver(kid(), scotland)).toBe('0000-01-01');
  });
  it('adds the journey and the league to the checks, by age', () => {
    expect(checksFor('U11', england).map((check) => check.label).join()).toMatch(/within an hour of/);
    expect(checksFor('U13', england).map((check) => check.label).join()).toMatch(/hour and a half/);
    expect(checksFor('U14', england).map((check) => check.key)).not.toContain('travel_checked_on');
    expect(checksFor('U13', scotland)).toHaveLength(4);
    expect(trialBlocks(kid({ ...told, ...ticked }), england, today)).toEqual(['Finish the checks: 2 to do.']);
    expect(trialBlocks(kid({ ...told, ...ticked, travel_checked_on: today, league_confirmed_on: today }), england, today)).toEqual([]);
    expect(trialBlocks(kid({ ...told, ...ticked, travel_checked_on: today, league_confirmed_on: today, trial_started_on: '2026-09-01' }), england, today)).toEqual(['They have had their trial this season.']);
  });
  it("allows contact with another academy's player only once it agrees", () => {
    expect(nextFor(kid({ registered_with: 'academy' }), two, today, england).text).toMatch(/Write to their academy/);
    expect(nextFor(kid({ registered_with: 'academy', club_agreed_on: today }), two, today, england).text).toMatch(/parents/);
  });
  it('counts notice of a visit to noon on the last working day', () => {
    const by = (day: string) => tellHostBy({ starts_at: ukMoment(day, '11:00') }, england).toISOString();
    expect(by('2027-01-09')).toBe('2027-01-08T12:00:00.000Z');
    expect(by('2027-01-10')).toBe('2027-01-08T12:00:00.000Z');
    // Boxing Day 2026 is a Saturday, so Monday the 28th is a holiday too; Christmas Day is the Friday.
    expect(by('2026-12-29')).toBe('2026-12-24T12:00:00.000Z');
    expect(by('2027-07-10')).toBe('2027-07-09T11:00:00.000Z');
  });
  it('knows the bank holidays', () => {
    expect(bankHolidays(2026)).toEqual(['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28']);
    expect(bankHolidays(2027)).toEqual(['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30', '2027-12-27', '2027-12-28']);
    expect(bankHolidays(2022).slice(-2)).toEqual(['2022-12-27', '2022-12-26']);
  });
  it('needs a qualification held and the league to register a scout', () => {
    const scout = { background_on: today, references_on: today, wellbeing_on: today, code_on: today, league_on: null, talent_id: 'working', card_ends_on: today };
    expect(scoutMissing(scout, today, england)).toEqual(['registration with the league', 'scouting qualification']);
    expect(scoutMissing({ ...scout, league_on: today, talent_id: 'held' }, today, england)).toEqual([]);
  });
  it("starts the birth quarters in September, so an autumn child is the oldest and a summer one the youngest", () => {
    expect(quarterLabels(england)).toEqual(['September to November', 'December to February', 'March to May', 'June to August']);
    expect(quarterLabels(scotland)[0]).toBe('January to March');
    expect([lateHalf(england), lateHalf(scotland)]).toEqual(['March to August', 'July to December']);
    const born = (day: string) => balanceOf([kid({ birth_date: day })], new Set(), england).quarters.findIndex((entry) => entry.found === 1);
    expect(['2013-09-01', '2013-12-01', '2014-02-28', '2014-03-01', '2014-08-31'].map(born)).toEqual([0, 1, 1, 2, 3]);
  });
  it('writes notice, not a request, to the club and the school', () => {
    expect(clubLetter('Academy', kid(), england)).toMatch(/7 days' written notice/);
    expect(clubLetter('Academy', kid({ registered_with: 'academy' }), england)).toMatch(/written permission/);
    expect(schoolLetter('Academy', kid(), england)).not.toMatch(/Local Boys Club/);
    expect(parentsLetter('Academy', { ...kid(), trial_contact: null }, null, england)).toMatch(/up to 8 weeks/);
  });
});

describe('the rest of the academy, by rulebook', () => {
  it('says who approves playing down, or that no rule was found', () => {
    expect(playDownText(scotland, '2026-12-23')).toMatch(/next window is January.*Scottish FA approves/);
    expect(playDownText(scotland, '2027-01-02')).toMatch(/January window is open/);
    expect(playDownText(scotland, '2026-08-02')).toMatch(/next window is October/);
    expect(playDownText(england, '2026-12-23')).toMatch(/haven't found a rule for England/);
    expect(playDownText(england, '2026-12-23')).not.toMatch(/Scottish|window/);
  });
  it("names a level only in its own nation's words", () => {
    expect(levelName(england, 'category1')).toBe('Category 1');
    expect(levelName(england, 'elite')).toBeNull();
    expect(levelName(scotland, null)).toBeNull();
  });
  it("keeps case notes in the association's system or the club's own", () => {
    expect([caseSystem(scotland), caseSystem(england)]).toEqual(['COMET', 'your case system']);
    expect(standardsMissing(england)).toMatch(/level in Settings/);
    expect(standardsMissing({ ...england, standards_from: null })).toMatch(/haven't been added/);
  });
});
