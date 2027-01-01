import { describe, expect, it } from 'vitest';

import * as phone from '../../expo/lib/passport';
import { lowerIsBetter } from '../lib/academy/growing';
import { byCorner, bySeason, byTest, fromAcademy, Passport, partsWith, plot, startsWith } from '../lib/academy/passport';

const passport = Passport.parse({
  name: 'Robin Vale', teamName: 'U14s', clubName: null, ageGroup: 'U14', photoUrl: null, about: null, foot: 'left', likesToPlay: null, summary: null, summaryBy: null, summaryAt: null, mayWrite: true, maySum: false,
  played: [{ season: 2025, team: 'U14s', matches: 10, minutes: 500 }, { season: 2026, team: 'U14s', matches: 2, minutes: 120 }, { season: 2025, team: 'U15s', matches: 1, minutes: 40 }],
  positions: [{ season: 2025, position: 'GK', minutes: 10 }, { season: 2025, position: 'CM', minutes: 400 }, { season: 2025, position: 'RW', minutes: 90 }, { season: 2025, position: 'LB', minutes: 20 }],
  tests: [{ test: '10 m sprint', unit: 's', day: '2026-02-01', value: 1.9 }, { test: '10 m sprint', unit: 's', day: '2025-09-01', value: 2.1 }],
  clips: [{ id: '1', title: 'Turn', url: 'https://x.test', startsAt: null, goal: 'Scan' }],
  milestones: [], goals: [{ title: 'Scan', corner: 'tactical', status: 'achieved', since: '2025-08-01', changed: '2026-01-01' }, { title: 'Talk', corner: 'tactical', status: 'started', since: '2025-08-01', changed: '2025-08-01' }], reviews: [], notes: [],
});

describe('the development passport', () => {
  it('adds a season up across squads, newest first, with the three positions played most', () => {
    expect(bySeason(passport)).toEqual([
      { season: 2026, label: '2026/27', teams: ['U14s'], matches: 2, minutes: 120, positions: [] },
      { season: 2025, label: '2025/26', teams: ['U14s', 'U15s'], matches: 11, minutes: 540, positions: ['CM', 'RW', 'LB'] },
    ]);
  });
  it('offers only the parts with something in them, and leaves clips out until they are chosen', () => {
    expect(partsWith(passport)).toEqual(['about', 'played', 'goals', 'tests', 'clips']);
    expect(startsWith(passport)).not.toContain('clips');
  });
  it('counts goals by area, leaving out areas with none', () => expect(byCorner(passport.goals)).toEqual([{ corner: 'tactical', worked: 2, achieved: 1 }]));
  it('draws a test oldest first, and one result in the middle', () => {
    const [line] = byTest(passport.tests);
    expect(line!.points.map((point) => point.value)).toEqual([2.1, 1.9]);
    expect(plot(line!.points, 100, 50, 10)).toEqual([{ x: 10, y: 10 }, { x: 90, y: 40 }]);
    expect(plot([{ day: '2026-01-01', value: 3 }], 100, 50, 10)).toEqual([{ x: 50, y: 25 }]);
  });
  it('is not from an academy when it only holds matches', () => {
    expect(fromAcademy(passport)).toBe(true);
    expect(fromAcademy({ ...passport, goals: [] })).toBe(false);
  });
  it('reads the same on the phone', () => {
    expect(phone.bySeason(passport)).toEqual(bySeason(passport));
    expect(phone.byArea(passport.goals)).toEqual(byCorner(passport.goals));
    expect(phone.testLines(passport.tests)).toEqual(byTest(passport.tests));
    expect(phone.plot(passport.tests, 100, 50, 10)).toEqual(plot(passport.tests, 100, 50, 10));
    for (const test of ['10 m sprint', '505 change of direction', 'Standing jump', 'Yo-Yo test', 'Grip strength']) expect(phone.lowerIsFaster(test), test).toBe(lowerIsBetter(test));
    expect(phone.footOf('left')).toBe('left');
    expect(phone.footOf('__unknown__')).toBeNull();
  });
});
