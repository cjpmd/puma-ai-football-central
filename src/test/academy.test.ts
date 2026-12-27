import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { bandOf, growthPerYear, nextWindow, quarterStart, summarise, type Measurement } from '@/lib/academy/growth';
import { accessFrom, addDays, areaGroups, areasFor, localDay, problemText, reviewState, seasonOf } from '@/lib/academy/rules';
import { playDownProblems } from '@/lib/academy/playDown';
import { countGrowth, countParentReviews, toCsv, writtenState } from '@/lib/academy/standards';

const at = (measured_on: string, height_cm: number, extra: Partial<Measurement> = {}): Measurement => ({ measured_on, height_cm, predicted_adult_cm: null, joint_pain: null, ...extra });

describe('growth', () => {
  it('uses the Scottish FA bands, with the edges on the right side', () => {
    expect([84.9, 85, 95.9, 96].map(bandOf)).toEqual(['before', 'during', 'during', 'after']);
  });
  it('works out growth a year from readings far enough apart', () => {
    expect(growthPerYear([at('2026-01-01', 160), at('2026-07-01', 164)])).toBeCloseTo(8.1, 1);
    expect(growthPerYear([at('2026-06-01', 163), at('2026-07-01', 164)])).toBeNull();
    expect(growthPerYear([at('2024-01-01', 150), at('2026-07-01', 164)])).toBeNull();
    expect(growthPerYear([])).toBeNull();
  });
  it('keeps the last prediction when a new reading has none, and never invents a band', () => {
    const rows = [at('2026-01-01', 160, { predicted_adult_cm: 180 }), at('2026-04-01', 162, { joint_pain: true })];
    expect(summarise(rows)).toMatchObject({ percent: 90, band: 'during', signs: 3 });
    expect(summarise([at('2026-01-01', 160)])).toMatchObject({ percent: null, band: null, signs: 0 });
  });
  it('knows quarters and play-down windows', () => {
    expect(quarterStart('2026-12-23')).toBe('2026-10-01');
    expect(nextWindow('2026-12-23')).toEqual({ month: 'January', open: false });
    expect(nextWindow('2027-01-02')).toEqual({ month: 'January', open: true });
  });
});

describe('days and reviews', () => {
  it('counts late evening as today and crosses months and clock changes', () => {
    expect(localDay(new Date(2026, 11, 23, 23, 59))).toBe('2026-12-23');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('turns the season over on 1 July', () => {
    expect(seasonOf('2026-06-30').label).toBe('2025/26');
    expect(seasonOf('2026-07-01').label).toBe('2026/27');
  });
  it('calls a review overdue only the day after', () => {
    expect([null, '2026-12-22', '2026-12-23'].map((due) => reviewState(due, '2026-12-23'))).toEqual(['none', 'overdue', 'planned']);
  });
});

describe('who opens what', () => {
  it('gives a scout recruitment and nothing about players', () => {
    expect(areasFor(accessFrom(['scout'], false, false))).toEqual(['overview', 'recruitment', 'wellbeing']);
  });
  it("gives a squad's own coach the players without the settings", () => {
    const areas = areasFor(accessFrom([], true, false));
    expect(areas).toContain('players');
    expect(areas).not.toContain('settings');
  });
  it('does not make an administrator a wellbeing officer or a physio', () => {
    expect(accessFrom(['academy_admin'], false, true)).toMatchObject({ head: true, officer: false, physio: false });
  });
});

describe('standards', () => {
  const review = (player_id: string, on: string | null, with_parent = true) => ({ player_id, with_parent, coach_signed_at: on });
  it('counts only signed reviews with a parent, this season', () => {
    const held = [review('a', '2026-09-01T10:00:00Z'), review('a', '2026-12-01T10:00:00Z'), review('b', '2026-05-01T10:00:00Z'), review('b', '2026-09-01T10:00:00Z', false), review('b', null)];
    expect(countParentReviews(['a', 'b'], held, 2, '2026-12-23')).toEqual({ text: '1 of 2 players have had 2, 1 at least one', state: 'on_track' });
    expect(countParentReviews(['a', 'b'], held, 2, '2027-01-02').state).toBe('action');
    expect(countParentReviews(['a'], held, 2, '2026-12-23').state).toBe('current');
    expect(countParentReviews([], held, 2, '2026-12-23').state).toBe('none');
  });
  it('counts growth by quarter and warns before evidence runs out', () => {
    expect(countGrowth(['a', 'b'], [{ player_id: 'a', measured_on: '2026-10-02' }, { player_id: 'b', measured_on: '2026-09-30' }], '2026-12-23')).toEqual({ text: '1 of 2 players measured this quarter', state: 'on_track' });
    expect([null, '2026-12-22', '2027-01-01', '2027-06-01'].map((until) => writtenState(until, '2026-12-23', '2027-01-22'))).toEqual(['current', 'action', 'on_track', 'current']);
  });
  it('downloads text safely into a spreadsheet', () => {
    expect(toCsv([['=HYPERLINK("x")', 'He said "yes", twice']])).toBe('"\'=HYPERLINK(""x"")","He said ""yes"", twice"');
  });
});

describe('playing down', () => {
  const row = (player_id: string, status: string, submitted_on: string, expires_on: string | null = null) => ({ player_id, status, submitted_on, expires_on });
  it('goes by the newest application and the day of the match', () => {
    const found = playDownProblems([row('a', 'submitted', '2026-12-01'), row('b', 'approved', '2026-10-01', '2027-01-02'), row('c', 'declined', '2026-10-01'), row('c', 'approved', '2026-12-01', '2027-03-01'), row('d', 'declined', '2026-01-01')], '2027-01-02');
    expect([...found.keys()]).toEqual(['a']);
    expect(playDownProblems([row('b', 'approved', '2026-10-01', '2027-01-02')], '2027-01-03').get('b')).toBe("can't play down, approval ended 2 January");
  });
});

describe('failures', () => {
  it('says what to do about a rule and never repeats a raw database message', () => {
    expect(problemText({ message: 'no_officer' })).toMatch(/wellbeing officer/);
    expect(problemText({ message: 'new row violates row-level security policy for table "x"' })).toBe("You don't have access to do that.");
    expect(problemText(new Error('duplicate key value violates "abc"'))).not.toMatch(/duplicate/);
  });
});

/** The first version hid 81 broken calls behind an untyped database client. This keeps the types watching. */
describe('academy code keeps the database types', () => {
  const root = path.resolve(__dirname, '..');
  const files = ['pages/academy', 'components/academy', 'lib/academy', 'lib/academy/db', 'lib/academy/phone', 'services', 'routes/api/public'].flatMap((folder) =>
    readdirSync(path.join(root, folder))
      .filter((name) => /\.tsx?$/.test(name) && (folder.includes('academy') || name.startsWith('academy')))
      .map((name) => path.join(root, folder, name)),
  );
  it.each(files.map((file) => [path.relative(root, file), file]))('%s', (_, file) => {
    const code = readFileSync(file, 'utf8');
    expect(code).not.toMatch(/\bas any\b|: any\b|@ts-(ignore|nocheck|expect-error)/);
  });
  it('found the files', () => expect(files.length).toBeGreaterThan(20));
});

/** The phone draws what the server describes, so a button naming something the server can't do would only fail in someone's hand. */
describe('academy screens on the phone', () => {
  const folder = path.resolve(__dirname, '../lib/academy/phone');
  const code = ['development', 'body', 'club', 'scouting'].map((name) => readFileSync(path.join(folder, `${name}.ts`), 'utf8')).join('\n');
  const can = new Set([...code.matchAll(/^ {2}([a-z_]+): act\(/gm)].map((found) => found[1]));
  const offered = [...code.matchAll(/\b(?:form|press)\((?:[^()'"`]|'[^']*'|"[^"]*"|`[^`]*`)*?, '([a-z_]+)'/g)].map((found) => found[1]!);
  it('offers only what the server can do', () => {
    expect(offered.length).toBeGreaterThan(40);
    expect(offered.filter((name) => !can.has(name))).toEqual([]);
  });
  it('has a screen for every area', () => {
    const missing = areaGroups.flatMap((group) => group.areas).filter((area) => !new RegExp(`^(export )?(async function|const|function) ${area}\\b|\\b${area}\\b[,:]`, 'm').test(code));
    expect(missing).toEqual([]);
  });
});
