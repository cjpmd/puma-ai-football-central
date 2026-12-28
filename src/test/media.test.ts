import { describe, expect, it } from 'vitest';

import { askedOf, mediaProblem, owesAnswer, readStart, startText, usualRange } from '@/lib/media';
import type { ChildMedia } from '@/lib/media';
import { formatFor, nationOf, nations } from '@/lib/nations';
import { headingAdvice, headingLimit, squadAge } from '@/lib/session-care';
import { guessLayout, headingLine, readNumber, readRows, readTable, readText, sharesName, suggestPlayer } from '@/lib/tracker-file';

describe('heading limits by nation', () => {
  it('has none up to the 11s anywhere', () => {
    for (const nation of [...nations, null]) for (const age of [5, 8, 11]) expect(headingLimit(age, nation).none).toBe(true);
  });
  it("uses the FA's numbers in England and Northern Ireland", () => {
    for (const nation of ['england', 'northern_ireland'] as const) {
      expect([12, 13, 14, 16, 18].map((age) => [headingLimit(age, nation).headers, headingLimit(age, nation).every])).toEqual([[5, 'month'], [5, 'week'], [10, 'week'], [10, 'week'], [10, 'week']]);
    }
    expect(headingAdvice({ age: 16, day: '2027-01-06', headers: 12, others: [], matches: [], nation: 'england' })[0]).toContain('10 headers');
  });
  it('gives no number for Wales where its rules give none per session', () => {
    expect(headingLimit(12, 'wales').headers).toBeNull();
    expect(headingLimit(12, 'wales').words).toContain('four headers in a row');
    for (const age of [14, 15, 17, 18]) expect(headingLimit(age, 'wales')).toMatchObject({ none: false, headers: null, words: expect.stringContaining('ten minutes') });
    expect(headingLimit(18, 'wales').words).toContain("haven't found a limit for adults");
  });
  it("says a deliberate header is a free kick in England's grassroots matches, and nowhere else", () => {
    expect(headingLimit(11, 'england').words).toContain('free kick');
    expect(headingLimit(12, 'england').words).not.toContain('free kick');
    for (const nation of ['scotland', 'wales', 'northern_ireland', null] as const) expect(headingLimit(11, nation).words).not.toContain('free kick');
  });
  it('leaves Scotland, and clubs that have not said, as they were', () => {
    for (const age of [11, 12, 13, 15, 17, 18]) expect(headingLimit(age, 'scotland')).toEqual(headingLimit(age));
  });
  it('takes the younger age group for a birth year outside Scotland', () => {
    expect([squadAge('2013s', '2026-10-01', 'england'), squadAge('2013s', '2027-02-01', 'england'), squadAge('2013s', '2027-02-01')]).toEqual([13, 13, 14]);
    expect(squadAge('U12', '2027-02-01', 'england')).toBe(12);
  });
});

describe('formats', () => {
  it('follows England and Wales for 2026/27 and guesses nowhere else', () => {
    expect([7, 9, 11, 13, 14].map((age) => formatFor('england', age))).toEqual(['3-a-side', '5-a-side', '7-a-side', '9-a-side', '11-a-side']);
    expect(formatFor('wales', 7)).toBe('4-a-side');
    expect([formatFor('scotland', 9), formatFor(null, 9), formatFor('england', null), formatFor('england', 5)]).toEqual([null, null, null, null]);
    expect(nationOf('france')).toBeNull();
  });
});

describe('a supplier file', () => {
  const read = (text: string) => { const table = readTable(text); const at = headingLine(table); return readRows(table, at, guessLayout(table[at]!)); };
  it('is read with details above the headings, quotes and a squad average below', () => {
    const rows = read('Session,Tuesday\nExported,2027-01-05\n\nPlayer Name,Duration (min),Total Distance (km),High Speed Running (m),Sprint Distance (m),Sprints,Max Speed (m/s)\n"Kerr, Jamie",61.5,4.5126,410,95,7,7.5\nOwen Tait,60,3.9,300,40,3,6.9\nAverage,60,4.2,355,67,5,7.2\n');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ name: 'Kerr, Jamie', values: { minutes: 61.5, distance: 4512.6, highSpeed: 410, sprintDistance: 95, sprints: 7, topSpeed: 27 }, problems: [] });
  });
  it('joins first and last names, and takes semicolons and decimal commas', () => {
    expect(read('First Name;Last Name;Distance (m);Top Speed (km/h);Time (h:mm:ss)\nJamie;Kerr;4.512,6;27,1;1:01:30')[0]).toMatchObject({ name: 'Jamie Kerr', values: { minutes: 61.5, distance: 4512.6, topSpeed: 27.1 } });
    // A clock time isn't how long they played.
    expect(guessLayout(['Player', 'Time', 'Distance']).columns.minutes).toBeUndefined();
  });
  it('does not take a rate or a percentage for a total', () => {
    expect(guessLayout(['Athlete', 'Distance Per Min', 'Distance', 'Sprint Distance % of total']).columns).toEqual({ distance: { index: 2, unit: 'm' } });
  });
  it('knows the usual names for high-speed running, and leaves efforts alone', () => {
    for (const heading of ['High Speed Running (m)', 'High Speed Distance', 'HSR (m)', 'High Intensity Distance (km)', 'highspeed_running']) expect(guessLayout(['Player', heading]).columns.highSpeed?.index).toBe(1);
    for (const heading of ['HSR Efforts', 'High Speed Running (m/min)', 'High Speed Running Efforts']) expect(guessLayout(['Player', heading]).columns.highSpeed).toBeUndefined();
  });
  it('says what is odd and never saves it quietly', () => {
    const rows = read('Player,Distance (m),Sprint Distance (m),Top Speed (km/h)\nA,99000,10,20\nB,3000,3500,20\nC,3000,abc,20\nD,,,\n');
    expect(rows.map((row) => row.problems.length > 0)).toEqual([true, true, true, true]);
  });
  it('stops at a player listed twice, such as once for each half', () => {
    const rows = read('Player,Distance (m)\nA,2000\nA,2100\nB,3000\n');
    expect(rows.map((row) => row.problems.length)).toEqual([1, 1, 0]);
  });
  it("keeps an accented name, however the spreadsheet saved it", () => {
    const text = 'Player,Distance\nSeán,3000\n';
    const old = Uint8Array.from(text, (letter) => letter.charCodeAt(0));
    const wide = new Uint8Array([0xff, 0xfe, ...[...text].flatMap((letter) => [letter.charCodeAt(0), 0])]);
    for (const bytes of [new TextEncoder().encode(text), old, wide]) expect(readTable(readText(bytes.buffer as ArrayBuffer))[1]).toEqual(['Seán', '3000']);
  });
  it('reads units and times', () => {
    expect([readNumber('1.5', 'km'), readNumber('5', 'm/s'), readNumber('1:30', 'h:m:s'), readNumber('4,512', 'm'), readNumber('x', 'm')]).toEqual([1500, 18, 1.5, 4512, null]);
  });
  it('suggests a player only on a whole name, or as staff matched before', () => {
    const players = [{ id: '1', name: 'Jamie Kerr' }, { id: '2', name: 'Seán Óg' }, { id: '3', name: 'Alex Hill' }, { id: '4', name: 'Alex Hill' }];
    expect(suggestPlayer('Kerr, Jamie', players, [])).toEqual({ id: '1', sure: false });
    expect(suggestPlayer('Sean Og', players, [])?.id).toBe('2');
    expect([suggestPlayer('Jamie', players, []), suggestPlayer('Alex Hill', players, [])]).toEqual([null, null]);
    expect([sharesName('Hill, Alex', players), sharesName('Jamie Kerr', players)]).toEqual([true, false]);
    expect(suggestPlayer('Vest 9', players, [{ name: 'Vest 9', player: '3' }])).toEqual({ id: '3', sure: true });
    expect(suggestPlayer('Vest 9', players, [{ name: 'Vest 9', player: 'gone' }])).toBeNull();
  });
});

const child = (part: Partial<ChildMedia> = {}): ChildMedia => ({
  player: 'p', name: 'Jamie Kerr', team: 'U13', nation: null, self: false, adult: false, videoOn: true, numbersOn: false, videos: [], numbers: [],
  permissions: (['filming', 'tracker', 'outside'] as const).map((kind) => ({ kind, state: 'waiting' as const, mine: null, at: null })), ...part,
});
describe('what a family is asked', () => {
  it('is only what the club uses, and anything already answered', () => {
    expect(askedOf(child()).map(({ kind }) => kind)).toEqual(['filming', 'outside']);
    expect(askedOf(child({ videoOn: false })).map(({ kind }) => kind)).toEqual([]);
    expect(askedOf(child({ videoOn: false, permissions: [{ kind: 'tracker', state: 'yes', mine: true, at: null }] }))).toHaveLength(1);
  });
  it('counts as owed until answered, and never from the parent of an adult', () => {
    expect([owesAnswer(child()), owesAnswer(child({ videoOn: false })), owesAnswer(child({ adult: true })), owesAnswer(child({ adult: true, self: true }))]).toEqual([true, false, false, true]);
  });
});

describe('what families are told', () => {
  it('compares a player with themselves, once there are five others', () => {
    expect(usualRange(5000, [4000, 4100, 4200, 4300])).toBeNull();
    expect(usualRange(5000, [4000, 4100, 4200, 4300, 4400])).toEqual({ from: 4100, to: 4300, words: 'more than usual' });
    expect(usualRange(4200, [4000, 4100, 4200, 4300, 4400])?.words).toBe('about usual');
  });
  it('reads a start time and refuses nonsense', () => {
    expect([readStart('12:30'), readStart('1:02:03'), readStart(''), readStart('12:75'), readStart('soon')]).toEqual([750, 3723, null, undefined, undefined]);
    expect([startText(750), startText(3723)]).toEqual(['12:30', '1:02:03']);
  });
  it('turns a refusal into words, whichever rule made it', () => {
    expect(mediaProblem({ message: 'new row for relation "match_videos" violates check constraint "match_videos_url_check"' }).message).toBe('said: Paste a full link that starts with https://');
    expect(mediaProblem({ message: 'no_permission' }).message).toContain('permission to wear a tracker');
  });
});
