import { describe, expect, it } from 'vitest';
import { clipLink, clipSeconds, clipTime, comparisons, familyKinds, hoursText, lowerIsBetter, mindSkill, placeIn, quarterCounts, tooMuch, usualFootball, weekTo, type Tested } from '@/lib/academy/growing';
import { accessFrom, areaGroups, areasFor, problemText } from '@/lib/academy/rules';

const row = (day: string, kind: string, minutes: number) => ({ day, kind, minutes });

describe('time on the ball', () => {
  const rows = [row('2027-03-08', 'club', 90), row('2027-03-08', 'home', 20), row('2027-03-10', 'match', 60), row('2027-03-14', 'other_sport', 45), row('2027-03-07', 'club', 90), row('2027-03-15', 'home', 30)];
  it('counts seven days, ending today, and keeps other sports apart from football', () => {
    expect(weekTo(rows, '2027-03-14')).toMatchObject({ football: 170, otherSport: 45, days: 2, organised: 195, active: 3, byKind: { club: 90, home: 20, match: 60 } });
  });
  it('sets a week against the four before it, empty weeks included', () => {
    expect(usualFootball(rows, '2027-03-14')).toBe(Math.round(90 / 4));
    expect(usualFootball([], '2027-03-14')).toBe(0);
  });
  it('flags more hours of organised sport than years of age, and leaves out practice at home', () => {
    const busy = weekTo([1, 2, 3, 4, 5].map((n) => row(`2027-03-0${n}`, 'club', 150)), '2027-03-07');
    expect(tooMuch(busy, 12.4)).toBe(true);
    expect(tooMuch(busy, 12.5)).toBe(false);
    expect(tooMuch(busy, null)).toBe(false);
    expect(tooMuch(weekTo([1, 2, 3, 4, 5].map((n) => row(`2027-03-0${n}`, 'home', 200)), '2027-03-07'), 12)).toBe(false);
  });
  it('never offers a family club training or matches, which come from elsewhere', () => {
    expect(familyKinds).not.toContain('club');
    expect(familyKinds).not.toContain('match');
  });
  it('writes minutes as people say them', () => {
    expect([0, 45, 60, 135].map(hoursText)).toEqual(['0 min', '45 min', '1 h', '2 h 15 min']);
  });
});

describe('fitness tests', () => {
  it('says nothing about a group under five', () => {
    expect(placeIn(1.9, [1.9, 2, 2.1, 2.2], true)).toBeNull();
  });
  it('knows a lower sprint time and a higher jump are both better', () => {
    expect(placeIn(1.8, [1.8, 1.9, 2, 2.1, 2.2, 2.3], true)).toBe('upper');
    expect(placeIn(30, [30, 32, 34, 36, 38, 40], false)).toBe('lower');
    expect([lowerIsBetter('10 m sprint'), lowerIsBetter('Standing jump'), lowerIsBetter('Illinois Agility')]).toEqual([true, false, true]);
  });
  it('puts equal results together in the middle', () => {
    expect(placeIn(2, [2, 2, 2, 2, 2], true)).toBe('middle');
  });
  it('compares a late developer with players at the same stage, not only the same age', () => {
    const late: Tested = { id: 'x', value: 2.1, band: 'before', age: 13.9 };
    const early = [1.8, 1.82, 1.84, 1.86, 1.88].map((value, n): Tested => ({ id: `a${n}`, value, band: 'after', age: 13.8 }));
    const same = [2.1, 2.2, 2.25, 2.3, 2.35].map((value, n): Tested => ({ id: `b${n}`, value, band: 'before', age: 12 }));
    expect(comparisons(late, [late, ...early, ...same], true)).toMatchObject({ age: 'lower', stage: 'upper' });
    expect(comparisons({ ...late, band: null, age: null }, [late], true)).toMatchObject({ age: null, stage: null });
  });
});

describe('clips', () => {
  it('reads a time, and refuses anything else', () => {
    expect(['1:20', '12:05', '1:02:03'].map(clipSeconds)).toEqual([80, 725, 3723]);
    expect(['80', '1:75', '', 'a:bc'].map(clipSeconds)).toEqual([null, null, null, null]);
    expect(clipTime(65)).toBe('1:05');
  });
  it('starts YouTube at the moment and leaves other links alone', () => {
    expect(clipLink('https://www.youtube.com/watch?v=abc', 80)).toBe('https://www.youtube.com/watch?v=abc&t=80s');
    expect(clipLink('https://notyoutube.com/x', 80)).toBe('https://notyoutube.com/x');
    expect(clipLink('https://youtu.be/abc', null)).toBe('https://youtu.be/abc');
  });
});

describe('who opens what', () => {
  it('puts every area in exactly one group', () => {
    const all = areaGroups.flatMap((group) => group.areas);
    expect(new Set(all).size).toBe(all.length);
  });
  it('gives the education officer school and meetings, and no growth, injuries or full records', () => {
    expect(areasFor(accessFrom(['analyst'], false, false))).toEqual(['overview', 'playing', 'video', 'growth', 'tests', 'wellbeing', 'staff', 'coaches', 'checks']);
    expect(areasFor(accessFrom(['education_officer'], false, false))).toEqual(['overview', 'meeting', 'teams', 'fixtures', 'school', 'wellbeing', 'staff', 'checks']);
  });
  it('gives the psychologist mind skills, and no wellbeing officer rights', () => {
    const access = accessFrom(['psychologist'], false, false);
    expect(areasFor(access)).toEqual(['overview', 'meeting', 'teams', 'fixtures', 'mind', 'wellbeing', 'staff', 'checks']);
    expect(access.officer).toBe(false);
  });
  it("keeps coaches' own plans from a system administrator", () => {
    expect(areasFor(accessFrom([], false, true))).not.toContain('coaches');
    expect(areasFor(accessFrom([], true, false))).toContain('coaches');
  });
});

it('counts birth quarters', () => {
  expect(quarterCounts([1, 1, 4, 2])).toEqual([2, 1, 0, 1]);
});
it('keeps mind skills to practice, never treatment', () => {
  for (const { label, practice } of Object.values(mindSkill)) expect(`${label} ${practice}`).not.toMatch(/anxi|depress|therap|disorder|stress|treat/i);
});
it('says what to do when the database refuses', () => {
  for (const code of ['practice_day_range', 'practice_too_long', 'training_day_range', 'group_needs_players', 'group_in_past', 'owner_not_staff', 'answer_needed', 'test_incomplete']) expect(problemText({ message: code })).not.toBe(problemText({ message: '' }));
});
