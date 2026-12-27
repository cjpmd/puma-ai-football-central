import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { mediaActs, mediaScreen, mediaWaiting } from '@/lib/media-phone';

const code = readFileSync(path.resolve(__dirname, '../lib/media-phone.ts'), 'utf8');
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const child = (part = {}) => ({
  player: uid(1), name: 'Jamie Kerr', team: 'Under 13s', nation: 'england', self: false, adult: false, videoOn: true, numbersOn: true,
  permissions: [{ kind: 'filming', state: 'waiting', mine: null, at: null }, { kind: 'tracker', state: 'yes', mine: true, at: null }, { kind: 'outside', state: 'no', mine: null, at: null }], videos: [], numbers: [], ...part,
});
const squad = { videoOn: true, numbersOn: true, fullMatchesOk: false, adds: true, shares: false, manages: false, sharing: { who: 'manager', distance: true, sprints: false, speed: false, clips: true, fullMatches: false, underEights: false },
  players: [{ id: uid(1), name: 'Jamie Kerr', number: 8, filming: 'no', tracker: 'yes', outside: 'waiting', mayTrack: true }], videos: [], names: [], events: [], opened: null,
  sessions: [{ id: uid(9), day: '2026-12-20', label: 'v Riverside', supplier: 'catapult', importedBy: 'Sam', sharedAt: null, rows: [{ player: uid(1), minutes: 60, distance: 5200 }] }] };
/** Answers the reads these screens make: functions by name, and tables with whatever rows are given. */
function asking(rpc: Record<string, unknown>, tables: Record<string, unknown[]> = {}) {
  const calls: [string, unknown][] = [];
  const table = (name: string) => {
    const rows = tables[name] ?? [];
    const query: Record<string, unknown> = { then: (done: (answer: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(done), maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }) };
    for (const step of ['select', 'eq', 'in', 'limit', 'order']) query[step] = () => query;
    return query;
  };
  const supabase = { rpc: (name: string, args: unknown) => { calls.push([name, args]); return Promise.resolve({ data: rpc[name] ?? null, error: null }); }, from: table };
  return { calls, it: { supabase: supabase as never, userId: uid(7), today: '2026-12-27' } };
}
const all = async (...args: Parameters<typeof mediaScreen>) => JSON.stringify(await mediaScreen(...args));

describe('video and numbers on the phone', () => {
  it('offers only what the server can do', () => {
    const offered = [...code.matchAll(/, '([a-z]+(?:_[a-z]+)?)', (?:\{|title|'|\.\.\.)/g)].map((found) => found[1]!).filter((name) => name.includes('_') || name === 'answer');
    expect(offered.length).toBeGreaterThan(6);
    expect(offered.filter((name) => !Object.hasOwn(mediaActs, name))).toEqual([]);
  });
  it('counts only the questions this person can answer', async () => {
    const waiting = async (...family: object[]) => (await mediaWaiting(asking({ my_family_media: family, media_teams: [] }).it));
    expect(await waiting(child())).toEqual({ show: true, waiting: 1 });
    expect(await waiting(child({ adult: true }))).toEqual({ show: true, waiting: 0 });
    expect(await waiting(child({ videoOn: false, numbersOn: false, permissions: [{ kind: 'filming', state: 'waiting', mine: null, at: null }] }))).toEqual({ show: false, waiting: 0 });
    expect(await waiting()).toEqual({ show: false, waiting: 0 });
  });
  it("asks a parent whether they've asked the child, and a player nothing extra", async () => {
    expect(await all(asking({ my_family_media: [child()] }).it, 'child', uid(1))).toContain("I've asked Jamie Kerr");
    expect(await all(asking({ my_family_media: [child({ self: true })] }).it, 'child', uid(1))).not.toContain("I've asked");
  });
  it("won't open a child who isn't the person's own", async () => {
    await expect(mediaScreen(asking({ my_family_media: [child()] }).it, 'child', uid(2))).rejects.toThrow('not_allowed');
    await expect(mediaScreen(asking({}).it, 'nothing', null)).rejects.toThrow();
  });
  it("sets a family's numbers beside the child's own usual", async () => {
    const day = (n: number, distance: number) => ({ id: uid(20 + n), day: `2026-12-0${n}`, label: `Session ${n}`, supplier: 'catapult', minutes: 60, distance, sprints: 11 });
    const seen = await all(asking({ my_family_media: [child({ numbers: [day(9, 9000), day(1, 4000), day(2, 4100), day(3, 4200), day(4, 4300), day(5, 4400)] })] }).it, 'child', uid(1));
    expect(seen).toContain('Distance: 9.0 km, more than usual (4.1 km to 4.3 km)');
    expect(seen).toContain('Sprints: 11');
    expect(seen).not.toContain('Top speed');
  });
  it('gives a coach who may not share no way to share', async () => {
    const seen = await all(asking({ open_team_media: squad }, { teams: [{ name: 'Under 13s', clubs: { nation: 'england' } }] }).it, 'team', uid(3));
    expect(seen).not.toContain('Show it to families');
    expect(seen).not.toContain('save_sharing');
    expect(seen).toContain("nobody who isn't to be filmed");
    const session = await all(asking({ open_team_media: squad }).it, 'session', `${uid(3)}.${uid(9)}`);
    expect(session).toContain('5.2 km');
    expect(session).not.toContain('share_session');
  });
  it('refuses a full match without the other team, a bad start and an unchecked player', async () => {
    const save = (part: object) => { const act = mediaActs['save_video']!; return act.run(asking({}).it, act.takes.parse({ team: uid(3), id: '', kind: 'clip', event: '', title: 'Goal', url: 'https://x.test', start: '', told: '', looked: '', refused: '', families: '', ...part })); };
    await expect(save({ kind: 'match' })).rejects.toThrow(/other team/);
    await expect(save({ start: 'later' })).rejects.toThrow(/12:30/);
    await expect(save({ refused: 'yes' })).rejects.toThrow(/filmed/);
    await expect(save({})).resolves.toEqual({ message: 'Video saved' });
  });
});
