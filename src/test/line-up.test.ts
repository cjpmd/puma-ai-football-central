import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pickedFor, readPeriod, readTeams, rowsFor, type SavedPeriod } from '@/lib/line-up';
import { replacedBy, underName } from '@/lib/pitch';
import { type PickedPeriod, withFormation, withoutPeriod, withPeriod } from '@/lib/selection';
import { formations as every } from '@/utils/formationUtils';

const read = (file: string) => readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
const formations = every['7-a-side']!;
const row = (more: Partial<SavedPeriod> = {}): SavedPeriod => ({
  team_number: 1, period_number: 1, formation: '1-2-3-1', duration_minutes: 25, captain_id: null, performance_category_id: null,
  player_positions: [], substitute_players: [], staff_selection: [], ...more,
});
const teams = (rows: SavedPeriod[], eventTeams: unknown = null, squads: { player_id: string; team_number: number | null }[] = []) =>
  readTeams({ rows, squads, eventTeams, formations, startWith: '1-2-3-1', minutes: 50 });

describe('the drawn pitch', () => {
  it('is laid out, and played on, as on the phone', () => {
    expect(read('src/lib/pitch.ts')).toBe(read('expo/lib/pitch.ts'));
    const moves = (file: string) => read(file).slice(read(file).indexOf('/** Where a player stands in a period'));
    expect(moves('src/lib/selection.ts')).toBe(moves('expo/lib/selection.ts'));
    expect(moves('src/lib/selection.ts').length).toBeGreaterThan(1000);
  });
});

describe('who a player came on for', () => {
  const at = (text: string) => text.split(' ').map((one) => { const [playerId, x, y] = one.split(','); return { playerId: playerId!, x: Number(x), y: Number(y) }; });
  const said = (before: string, now: string) => Object.fromEntries(replacedBy(at(before), at(now)));

  it('is whoever stood in their place', () => expect(said('a,20,50 b,50,50 c,80,50', 'a,20,50 x,50,50 c,80,50')).toEqual({ x: 'b' }));
  it('is whoever went off when others moved up', () => expect(said('a,20,50 b,50,50 c,80,50', 'x,20,50 a,50,50 c,80,50')).toEqual({ x: 'b' }));
  it('is nobody when two only swapped', () => expect(said('a,20,50 b,50,50', 'b,20,50 a,50,50')).toEqual({}));
  it('is whoever stood nearest after a change of shape', () => expect(said('a,20,50 b,80,50', 'x,30,40 y,70,60')).toEqual({ x: 'a', y: 'b' }));
  it('is nobody for a player filling an empty place', () => expect(said('a,20,50', 'a,20,50 x,50,50')).toEqual({}));

  it('leaves out the position when there is no room for both', () => {
    expect(underName('DL', null, 100)).toBe('DL');
    expect(underName('DL', 'Jack', 100)).toBe('DL · for Jack');
    expect(underName('DL', 'Alexander M', 70)).toBe('for Alexander M');
  });
});

describe('taking out a period', () => {
  const periods: PickedPeriod[] = [1, 2, 3].map((number) => ({ number, formation: `f${number}`, minutes: 10, starters: [], substitutes: [] }));
  const shapes = (list: PickedPeriod[]) => list.map((period) => `${period.number}${period.formation}`);

  it('numbers the rest again, and never takes the first', () => {
    expect(shapes(withoutPeriod(periods, 1))).toEqual(['1f1', '2f3']);
    expect(withoutPeriod(periods, 0)).toBe(periods);
  });

  it('can be undone', () => {
    expect(withPeriod(withoutPeriod(periods, 1), 1, periods[1]!)).toEqual(periods);
    expect(withPeriod(withoutPeriod(periods, 2), 2, periods[2]!)).toEqual(periods);
  });
});

describe('a saved line-up', () => {
  it('puts players in the positions they were saved in', () => {
    const period = readPeriod(row({ player_positions: [{ playerId: 'a', position: 'Goalkeeper' }, { player_id: 'b', position: 'Striker Centre' }], substitute_players: ['c', 'a'] }), formations);
    expect(period.starters).toEqual([{ slot: 0, playerId: 'a' }, { slot: 6, playerId: 'b' }]);
    expect(period.substitutes).toEqual(['c']);
  });

  it('never loses a player whose position or formation is gone', () => {
    const spots = Array.from({ length: 9 }, (_, i) => ({ playerId: `p${i}`, position: `Old name ${i}`, x: 10 * i, y: 50 }));
    const period = readPeriod(row({ formation: 'from another format', player_positions: spots }), formations);
    expect(new Set(period.starters.map((one) => one.slot)).size).toBe(7);
    expect([...period.starters.map((one) => one.playerId), ...period.substitutes].sort()).toEqual(spots.map((spot) => spot.playerId));
  });

  it('comes back the same after saving', () => {
    const [team] = teams([row({ captain_id: 'a', player_positions: [{ playerId: 'a', position: 'Goalkeeper' }], substitute_players: ['c'], staff_selection: [{ staffId: 's' }] })]);
    const again = teams(rowsFor(team!, 'e', 't', formations) as SavedPeriod[]);
    expect(again).toEqual([team]);
  });

  it('keeps a team out once it has been taken out, and shows one that was planned', () => {
    expect(teams([row({ team_number: 2 })], ['2']).map((team) => team.number)).toEqual([2]);
    expect(teams([row()], ['cat-a', 'cat-b']).map((team) => team.number)).toEqual([1, 2]);
    expect(teams([], null).map((team) => team.number)).toEqual([1]);
  });

  it('benches a squad put together before any team was saved, and leaves a picked team as it was picked', () => {
    const squad = [{ player_id: 'x', team_number: 1 }];
    expect(pickedFor(teams([], null, squad)[0]!)).toEqual(['x']);
    expect(pickedFor(teams([row({ substitute_players: ['c'] })], null, squad)[0]!)).toEqual(['c']);
  });

  it('does not save a captain who is out of the team', () => {
    const [team] = teams([row({ captain_id: 'gone', substitute_players: ['c'] })]);
    expect(rowsFor(team!, 'e', 't', formations)[0]!.captain_id).toBeNull();
  });

  it('gives every position of every formation a place on the pitch', () => {
    for (const list of Object.values(every)) for (const formation of list) {
      expect(new Set(formation.positions.map((one) => one.position)).size, formation.id).toBe(formation.positions.length);
      expect(withFormation(readPeriod(row(), formations), formation.id, formation.positions.length).formation).toBe(formation.id);
    }
  });
});
