import { describe, expect, it } from 'vitest';
import { clashesWith, moveWords, readDay, readFixtures, readTime, titleFor, type Commitment } from '@/lib/academy/squads';
import { teamsOrCallUps } from '@/lib/squad';
import { clashesFor } from '@/lib/family-children';

const squads = [{ id: 'a', name: 'Under 13 Reds', ageGroup: 'U13' }, { id: 'b', name: 'U14s', ageGroup: 'U14' }, { id: 'c', name: 'U15 East', ageGroup: 'U15' }, { id: 'd', name: 'U15 West', ageGroup: 'U15' }];
const today = '2026-12-28';

describe("a season's list", () => {
  it('reads dates the British way, and the next one when no year is given', () => {
    expect(readDay('14/08/2027', today)).toBe('2027-08-14');
    expect(readDay('Sat 14th August 2027', today)).toBe('2027-08-14');
    expect(readDay('14-Aug-27', today)).toBe('2027-08-14');
    expect(readDay('2027-08-14 00:00:00', today)).toBe('2027-08-14');
    expect(readDay('3 Jan', today)).toBe('2027-01-03');
    expect(readDay('30/12', today)).toBe('2026-12-30');
    expect(readDay('31/02/2027', today)).toBeNull();
    expect(readDay('08/14/2027', today)).toBeNull();
    expect(readDay('TBC', today)).toBeNull();
  });
  it('reads times however they are written, and not a bare number', () => {
    expect(['10:30', '10.30', '2pm', '2:15 PM', '12am', '09:00:00'].map(readTime)).toEqual(['10:30', '10:30', '14:00', '14:15', '00:00', '09:00']);
    expect(readTime('11')).toBeNull();
    expect(readTime('25:00')).toBeNull();
  });
  it('takes a pasted spreadsheet with its columns in any order', () => {
    const { rows, problem } = readFixtures('Season 2027\n\nKO\tFixture\tDate\tAge Group\tH/A\tGround\n10:30\tRovers\t14/08/2027\tU13\tH\tMain pitch\ntbc\tv City (A)\t15/08/2027\tU14s\t\tCity Park', squads, '', today);
    expect(problem).toBeNull();
    expect(rows.map(({ teamId, opponent, date, startTime, home, place, problems }) => ({ teamId, opponent, date, startTime, home, place, problems }))).toEqual([
      { teamId: 'a', opponent: 'Rovers', date: '2027-08-14', startTime: '10:30', home: true, place: 'Main pitch', problems: [] },
      { teamId: 'b', opponent: 'City', date: '2027-08-15', startTime: null, home: false, place: 'City Park', problems: [] },
    ]);
  });
  it('never guesses between two squads of one age, and says what is wrong line by line', () => {
    const { rows } = readFixtures('Squad,Date,Opponent,Time\nU15,14/08/2027,Rovers,10:00\nU15 East,yesterday,Rovers,10:00\nU13,01/08/2026,,noon', squads, '', today);
    expect(rows.map((row) => row.problems)).toEqual([['No single squad matches "U15"'], ['"yesterday" isn\'t a date'], ['That day has gone', '"noon" isn\'t a time', 'No opponent']]);
    expect(rows.map((row) => row.line)).toEqual([2, 3, 4]);
  });
  it('asks which squad only when the list does not say', () => {
    expect(readFixtures('Date,Opponent\n14/08/2027,Rovers', squads, '', today).problem).toMatch(/Squad column/);
    expect(readFixtures('Date,Opponent\n14/08/2027,Rovers', squads, 'c', today).rows[0]).toMatchObject({ teamId: 'c', problems: [] });
    expect(readFixtures('14/08/2027,Rovers', squads, 'c', today).problem).toMatch(/headings/);
  });
  it('knows a festival from a match', () => {
    const { rows } = readFixtures('Date,Opponent,Type\n14/08/2027,Summer festival,Festival\n15/08/2027,Rovers,League Cup', squads, 'a', today);
    expect(rows.map((row) => [row.kind, row.opponent, row.title])).toEqual([['festival', null, 'Summer festival'], ['fixture', 'Rovers', null]]);
  });
  it('titles a match as the calendar form does', () => {
    expect(titleFor('fixture', 'Rovers', null)).toBe('vs Rovers');
    expect(titleFor('training', null, null)).toBe('Training');
  });
});

describe('asking for a player from another squad', () => {
  const match = { date: '2027-08-14', type: 'fixture', startTime: '10:30', endTime: null };
  const other = (patch: Partial<Commitment>): Commitment => ({ team: 'U13s', type: 'fixture', title: 'vs City', opponent: 'City', date: '2027-08-14', startTime: '11:00', endTime: null, ...patch });
  it('says when they are wanted twice at once, the same day, or on days next to each other', () => {
    expect(clashesWith(match, [other({})])).toEqual([{ text: 'U13s v City at the same time, 11:00', sameTime: true }]);
    expect(clashesWith(match, [other({ startTime: '15:00' })])[0]).toEqual({ text: 'U13s v City the same day, 15:00', sameTime: false });
    expect(clashesWith(match, [other({ date: '2027-08-13' }), other({ date: '2027-08-15' })]).map((clash) => clash.text)).toEqual(['U13s v City the day before', 'U13s v City the day after']);
  });
  it('leaves training the day before alone, and counts no time as unknown', () => {
    expect(clashesWith(match, [other({ date: '2027-08-13', type: 'training', title: 'Training', opponent: null })])).toEqual([]);
    expect(clashesWith(match, [other({ startTime: null })])[0]!.sameTime).toBe(false);
  });
  it("puts the clash on the family's page for one child in one squad", () => {
    const event = (id: string, teamId: string) => ({ id, teamId, title: id, isMatch: true, date: '2027-08-14', startTime: '10:30', endTime: null, replies: [{ playerId: 'p', going: null }] });
    const child = [{ id: 'p', name: 'A', photoUrl: null, playerIds: ['p'], shares: false, mayChange: false }];
    expect(clashesFor(child, [event('x', 't1'), event('y', 't2')])).toHaveLength(2);
    expect(clashesFor(child, [event('x', 't1'), event('y', 't1')])).toHaveLength(0);
  });
});

it('sums up the end of the year in words', () => {
  expect(moveWords([{ what: 'move' }, { what: 'move' }, { what: 'leave' }, { what: 'choose' }])).toBe('2 moving, 1 leaving, 1 to decide');
});
it('reads a calendar for the teams and the call-ups together', () => {
  expect(teamsOrCallUps(['t'], [])).toBe('team_id.in.(t)');
  expect(teamsOrCallUps(['t', 'u'], [{ eventId: 'e' }])).toBe('team_id.in.(t,u),id.in.(e)');
});
