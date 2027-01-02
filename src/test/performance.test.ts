import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addUp, apartOf, choiceOf, groundOf, middle, mostIn, shades, SQUARES, thirds } from '@/lib/ground';
import { attacking, groundFrom, readTrack, sumUp, type Corners, type Track } from '@/lib/ground.server';
import { showMedia } from '@/lib/media-phone.server';
import { DEMO_CLUB } from '@/lib/playerdata';
import { demoAnswer } from '@/lib/playerdata-demo';
import { bandsFrom, bringDetail, paceFrom, positions, queries, readRow, seal, spellsOf } from '@/lib/playerdata.server';

const M = 111_320;
/** A pitch 100 by 64, turned by some degrees, somewhere in Scotland. */
function pitch(degrees: number) {
  const [lat, lon, turn] = [56.46, -2.97, (degrees * Math.PI) / 180];
  const place = (up: number, across: number) => { const east = up * Math.sin(turn) + across * Math.cos(turn); const north = up * Math.cos(turn) - across * Math.sin(turn); return { latitude: lat + north / M, longitude: lon + east / (M * Math.cos((lat * Math.PI) / 180)) }; };
  const corners: Corners = { topLeft: place(50, -32), topRight: place(50, 32), bottomLeft: place(-50, -32), bottomRight: place(-50, 32) };
  return { place, corners };
}
async function* chunks(text: string, size = 37) { for (let at = 0; at < text.length; at += size) yield text.slice(at, at + size); }
const file = (rows: [time: number, place: { latitude: number; longitude: number }][]) => `time,timestamp,latitude,longitude,speed\n${rows.map(([time, { latitude, longitude }]) => `${time},x,${latitude.toFixed(8)},${longitude.toFixed(8)},1`).join('\n')}`;

describe('the pitch', () => {
  it('is measured from its corners whichever way it lies', () => {
    for (const degrees of [0, 30, 90, 200, 315]) {
      const ground = groundFrom(pitch(degrees).corners)!;
      expect(ground.length).toBeCloseTo(50, 0);
      expect(ground.width).toBeCloseTo(32, 0);
    }
  });
  it('is refused when it could not be one', () => {
    const { corners } = pitch(0);
    expect(groundFrom({ ...corners, topLeft: corners.bottomLeft, topRight: corners.bottomRight })).toBeNull();
  });
});

describe('a track', () => {
  it('keeps one place a second, and none off the pitch or between the halves', async () => {
    const { corners, place } = pitch(30);
    const ground = groundFrom(corners)!;
    const rows: [number, { latitude: number; longitude: number }][] = [[0, place(10, 5)], [100, place(40, 5)], [1000, place(10, 45)], [2500, place(-20, 0)], [5000, place(0, 0)], [11_000, place(30, -10)]];
    const track = await readTrack(chunks(file(rows)), ground, [{ from: 0, to: 4000 }, { from: 10_000, to: 12_000 }]);
    const sign = Math.sign(track[0]![0]!);
    expect(Math.abs(track[0]![0]!)).toBeCloseTo(10, 0);
    expect([...track[0]!.slice(2, 4)].every(Number.isNaN)).toBe(true);
    expect(track[0]![4]! * sign).toBeCloseTo(-20, 0);
    expect(track[1]![2]! * sign).toBeCloseTo(30, 0);
  });
  it('is refused without the columns it needs', async () => {
    await expect(readTrack(chunks('a,b\n1,2'), groundFrom(pitch(0).corners)!, [{ from: 0, to: 1 }])).rejects.toThrow('unreadable');
  });
});

describe('heat maps', () => {
  /** A winger who attacks up the right, in two halves with the ends changed. */
  const winger = async (degrees: number, mirror = false) => {
    const { corners, place } = pitch(degrees);
    const rows: [number, { latitude: number; longitude: number }][] = [];
    for (let second = 0; second < 600; second++) {
      const half = second < 300 ? 0 : 1;
      const way = half ? -1 : 1;
      const into = second % 300;
      rows.push([second * 1000, place(way * (into < 40 ? -20 : 35), way * (mirror ? -25 : 25))]);
    }
    const ground = groundFrom(corners)!;
    return sumUp([{ player: 'w', track: await readTrack(chunks(file(rows), 999), ground, [{ from: 0, to: 300_000 }, { from: 300_000, to: 600_000 }]) }], ground, 2);
  };
  it('always attack up the page, with the right on the right, whichever way the pitch lies', async () => {
    for (const degrees of [0, 75, 180, 260]) {
      const { ground } = await winger(degrees);
      expect(ground.map(({ part }) => part)).toEqual([1, 2]);
      for (const { squares } of ground) {
        const spot = middle(squares)!;
        expect(spot.x).toBeGreaterThan(0.8);
        expect(spot.y).toBeLessThan(0.3);
        expect(squares.reduce((sum, seconds) => sum + seconds, 0)).toBe(300);
      }
    }
    expect(middle((await winger(75, true)).ground[0]!.squares)!.x).toBeLessThan(0.2);
  });
  it('take it that a team changed ends when the kick-off says nothing', () => {
    const still = (up: number): Float32Array => Float32Array.from({ length: 80 }, (_, at) => (at % 2 ? 0 : up));
    expect(attacking([[still(-20), still(0), still(0)] as Track], 3)).toEqual([true, false, true]);
  });
  it('measure two players only while both are on', () => {
    const place = (up: number, from: number, to: number) => Float32Array.from({ length: 400 }, (_, at) => (Math.floor(at / 2) < from || Math.floor(at / 2) >= to ? NaN : at % 2 ? 0 : up));
    const ground = { middle: { latitude: 0, longitude: 0 }, east: 0, north: 1, length: 50, width: 32 };
    const { pairs, ground: squares } = sumUp([{ player: 'a', track: [place(-10, 0, 150)] }, { player: 'b', track: [place(-22, 70, 200)] }, { player: 'c', track: [place(0, 0, 30)] }], ground, 1);
    expect(pairs).toEqual([{ one: 'a', two: 'b', part: 1, seconds: 80, apart: 12 }]);
    expect(squares.map(({ player }) => player)).toEqual(['a', 'b']);
  });
  it('add up, share out and say who was where', () => {
    const grid = (from: number, seconds: number) => Array.from({ length: SQUARES }, (_, at) => (at >= from && at < from + SQUARES / 3 ? seconds : 0));
    expect(thirds(addUp([grid(0, 3), grid(256, 1)]))).toEqual([75, 0, 25]);
    expect(thirds(grid(0, 0))).toEqual([0, 0, 0]);
    expect(groundOf([grid(0, 20), grid(0, 20), grid(256, 20)])).toEqual({ covered: 67, shared: 33 });
    expect(shades(grid(0, 0)).some(Boolean)).toBe(false);
    expect(mostIn([grid(0, 20), grid(256, 20)])[300]).toMatchObject({ who: 1, both: false });
    const pairs = [{ one: 'a', two: 'b', part: 1, seconds: 100, apart: 10 }, { one: 'a', two: 'b', part: 2, seconds: 300, apart: 20 }];
    expect([apartOf(pairs, ['a', 'b'], [1]), apartOf(pairs, ['a', 'b'], [1, 2]), apartOf(pairs, ['a', 'c'], [1])]).toEqual([10, 18, null]);
    expect(choiceOf([], [], 0, 2)).toMatchObject({ covered: 0, distance: null, topSpeed: null });
  });
  it('are worked out the same way on the phone', () => expect(readFileSync('expo/lib/ground.ts', 'utf8')).toBe(readFileSync('src/lib/ground.ts', 'utf8')));
});

describe('pace and bands', () => {
  it('puts speeds in their band', () => {
    expect(bandsFrom([{ startInclusive: 0, value: 100 }, { startInclusive: 7.2, value: 10 }, { startInclusive: 10.8, value: 5 }, { startInclusive: 14.4, value: 3 }, { startInclusive: 19.8, value: 2 }, { startInclusive: 25.2, value: 1 }, { startInclusive: 28.8, value: 1 }])).toEqual([100, 15, 3, 2, 2]);
    expect(bandsFrom([])).toBeNull();
  });
  it('is given in ten-minute spells, with a short end joined to the one before', () => {
    const spells = spellsOf([{ from: 0, to: 32 * 60_000 }, { from: 50 * 60_000, to: 90 * 60_000 }]);
    expect(spells.map(({ part, from, to }) => [part, (to - from) / 60_000])).toEqual([[1, 10], [1, 10], [1, 12], [2, 10], [2, 10], [2, 10], [2, 10]]);
    const at = (minute: number, value: number) => ({ startTime: new Date(minute * 60_000).toISOString(), value });
    expect(paceFrom([at(1, 100), at(12, 50), at(40, 999), at(55, 70)], spells)).toEqual([100, 50, 0, 70, 0, 0, 0]);
    // A running total comes to the same.
    expect(paceFrom([at(0, 0), at(5, 400), at(9, 800), at(12, 900), at(15, 1200), at(55, 1500)], spells)).toEqual([800, 400, 0, 300, 0, 0, 0]);
  });
});

/** The database, as far as bringing a session in goes. */
function fakeDb(begun: object | null, sealed: string) {
  const saved: any[] = [];
  const db = { rpc: vi.fn((name: string, args: any) => { if (name === 'save_tracker_detail') saved.push(args.p_detail); return Promise.resolve({ error: null, data: name === 'start_tracker_detail' ? begun : name === 'tracker_signins_to_use' ? [{ signin: 's', sealed }] : name === 'renew_tracker_signin' ? true : null }); }) };
  return { db: db as never, saved };
}
describe('bringing a session in', () => {
  const people = (position: boolean) => [1, 2].map((at) => ({ athlete: `demo-u16-${at + 1}`, player: `p${at}`, position }));
  const outside = 'demo-u16:match:2026-11-07';
  it('makes the demo club heat maps through the same path as a real one', async () => {
    const { db, saved } = fakeDb({ club: DEMO_CLUB, team: 't', outside, match: true, positions: true, people: people(true) }, 'demo');
    expect(await bringDetail(db, 's', false)).toEqual({ looked: true, waiting: 0 });
    const [detail] = saved;
    expect(detail).toMatchObject({ state: 'here', done: true });
    expect(detail.spells).toHaveLength(8);
    expect(detail.ground.length).toBeGreaterThanOrEqual(3);
    const [back, centre] = [1, 2].map((at) => middle(addUp(detail.ground.filter((one: any) => one.player === `p${at}`).map((one: any) => one.squares)))!);
    // The right back is to the right of the centre back in both halves, and both are in their own half.
    expect(back!.x).toBeGreaterThan(centre!.x);
    expect(Math.min(back!.y, centre!.y)).toBeGreaterThan(0.5);
    expect(detail.pairs.length).toBeGreaterThan(0);
  });
  it('never asks where anybody was without a yes', async () => {
    for (const begun of [{ positions: true, match: true, people: people(false) }, { positions: false, match: true, people: people(true) }, { positions: true, match: false, people: people(true) }]) {
      const { db, saved } = fakeDb({ club: DEMO_CLUB, team: 't', outside, ...begun }, 'demo');
      await bringDetail(db, 's', false);
      expect(saved).toHaveLength(1);
      expect(saved[0].ground).toBeUndefined();
      expect(saved[0].people[0].bands).toHaveLength(5);
    }
  });
  it('does nothing when it is not time', async () => expect(await bringDetail(fakeDb(null, 'demo').db, 's', false)).toEqual({ looked: false, waiting: 0 }));

  describe('from PlayerData itself', () => {
    const key = new Uint8Array(32).fill(7);
    const { corners, place } = pitch(140);
    const end = Date.now() - 3_600_000;
    const from = end - 600_000;
    beforeEach(() => { vi.stubEnv('PLAYERDATA_CLIENT_ID', 'o'); vi.stubEnv('PLAYERDATA_CLIENT_SECRET', 'h'); vi.stubEnv('PLAYERDATA_TOKEN_KEY', Buffer.from(key).toString('base64')); vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
    afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
    const begun = { club: 'c', team: 't', outside: 'x', match: true, positions: true, people: ['1', '2', '3'].map((at) => ({ athlete: at, player: `p${at}`, position: at !== '3' })) };
    const site = (status: (id: string) => { status: string; downloadUrl: string | null }, asked: any[]) => async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url).startsWith('https://files.test/')) {
        asked.push({ file: String(url), signedIn: new Headers(init?.headers).has('Authorization') });
        return String(url).endsWith('bad') ? new Response('nonsense') : new Response(file(Array.from({ length: 600 }, (_, at) => [from + at * 1000, place(at < 30 ? -20 : 10, 0)])));
      }
      const { query, variables } = JSON.parse(String(init?.body));
      asked.push({ query, variables });
      if (query === queries.times) return Response.json({ data: { session: { id: 'x', startTime: new Date(from).toISOString(), endTime: new Date(end).toISOString(), matchSessionPeriods: [{ startTime: new Date(from - 900_000).toISOString(), endTime: new Date(from).toISOString(), contributeToTotals: false }, { startTime: new Date(from).toISOString(), endTime: new Date(end).toISOString(), contributeToTotals: true }], pitchCoordinateSet: corners } } });
      if (query === queries.detail) return Response.json({ data: { session: { sessionParticipations: variables.offset ? [] : ['1', '2', '3'].map((at) => ({ id: `part-${at}`, athlete: { id: at, name: 'N' }, matchMinutesPlayed: 10, match: { distanceMAtKph: [{ startInclusive: 0, value: 900 }], distanceMOverTime: [{ startTime: new Date(from).toISOString(), value: 900 }] } })) } } });
      expect(query).toBe(positions);
      return Response.json({ data: { requestRawDataExport: status(variables.id) } });
    };
    const token = () => seal(key, 's', { access: 'a', refresh: 'r', until: Date.now() + 9_000_000 });
    it('waits while files are being prepared, keeping the rest', async () => {
      const asked: any[] = []; vi.stubGlobal('fetch', site((id) => (id === 'part-1' ? { status: 'READY', downloadUrl: 'https://files.test/1' } : { status: 'PROCESSING', downloadUrl: null }), asked));
      const { db, saved } = fakeDb(begun, await token());
      expect(await bringDetail(db, 's', false)).toEqual({ looked: true, waiting: 1 });
      expect(saved[0]).toMatchObject({ state: 'waiting', done: false, people: [{ minutes: 10, bands: [900, 0, 0, 0, 0], pace: [900] }, {}, {}] });
      expect(asked.some((one) => one.file)).toBe(false);
    });
    it('reads only those allowed, sends no sign-in to the file, and lets one bad file spoil nothing', async () => {
      const asked: any[] = []; vi.stubGlobal('fetch', site((id) => ({ status: 'READY', downloadUrl: id === 'part-2' ? 'https://files.test/bad' : 'https://files.test/1' }), asked));
      const { db, saved } = fakeDb(begun, await token());
      await bringDetail(db, 's', false);
      expect(asked.filter((one) => one.query === positions).map((one) => one.variables.id)).toEqual(['part-1', 'part-2']);
      expect(asked.filter((one) => one.file).every((one) => !one.signedIn)).toBe(true);
      expect(saved[0].ground.map((one: any) => one.player)).toEqual(['p1']);
      expect(JSON.stringify(saved)).not.toMatch(/latitude|longitude|56\.4/);
    });
    it('refuses a file that is not behind https', async () => {
      const asked: any[] = []; vi.stubGlobal('fetch', site(() => ({ status: 'READY', downloadUrl: 'http://files.test/1' }), asked));
      const { db, saved } = fakeDb(begun, await token());
      await bringDetail(db, 's', false);
      expect(saved[0]).toMatchObject({ state: 'none', done: true, ground: [] });
    });
  });
});

describe('the screens', () => {
  const uuid = (at: number) => `de300000-0000-4000-8000-${String(at).padStart(12, '0')}`;
  const TEAM = uuid(16);
  const days = ['2026-12-19', '2026-12-05', '2026-11-21', '2026-11-07', '2026-10-24', '2026-10-10', '2026-09-26', '2026-09-12'];
  const sessions = days.map((day, match) => ({
    id: uuid(700 + match), day, label: `v Team ${match}`, match: true, event: null, supplier: 'playerdata', importedBy: 'C', sharedAt: null,
    rows: (demoAnswer(queries.session, { id: `demo-u16:match:${day}`, limit: 30, offset: 0 }) as any).session.sessionParticipations.map((one: any, at: number) => ({ ...readRow(one), player: uuid(1601 + at), minutes: one.matchMinutesPlayed, keeper: at === 0 })).filter((one: any) => !one.problem),
  }));
  const media = {
    videoOn: false, numbersOn: true, fullMatchesOk: false, positionsOn: true, adds: true, shares: true, manages: true, sharing: { who: 'manager', distance: true, sprints: true, speed: true, clips: true, fullMatches: false, underEights: false, positions: true },
    players: Array.from({ length: 14 }, (_, at) => ({ id: uuid(1601 + at), name: `Name${at} Sur${at}`, number: at + 1, filming: 'waiting', tracker: 'yes', outside: 'waiting', mayTrack: true, position: 'yes' })),
    videos: [], sessions, names: [], events: [], opened: null,
  };
  let detail: any;
  const report = () => ({
    id: sessions[0]!.id, team: TEAM, match: true, fromPlayerData: true, wanted: false, ground: 'here', positionsOn: true, spells: detail.spells, event: { opponent: 'Team 0', scored: '3', conceded: '1', two: false },
    players: sessions[0]!.rows.map((entry: any, at: number) => ({ id: entry.player, mayPosition: true, position: at ? 'Midfielder Centre' : 'Goalkeeper', bands: null, pace: null, ...detail.people.find((one: any) => one.player === entry.player) })),
    squares: detail.ground, pairs: detail.pairs, questions: [{ player: sessions[0]!.rows[1]!.player, question: 'Why?', askedBy: 'C', answer: null, answeredBy: null }],
  });
  const asking = (over: object = {}) => {
    const answers: Record<string, unknown> = { open_team_media: media, open_tracker_report: { ...report(), ...over }, preview_family_report: { session: sessions[0]!.id, player: uuid(1602), name: 'Name1 Sur1', match: true, shared: false, self: true, bands: null, squares: detail.ground.filter((one: any) => one.player === uuid(1602)), question: null, numbers: sessions.flatMap((one) => one.rows.filter((entry: any) => entry.player === uuid(1602)).map(({ distance, sprints, minutes }: any) => ({ id: one.id, day: one.day, label: one.label, match: true, supplier: 'playerdata', distance, sprints, minutes }))) } };
    const table = (rows: unknown): any => { const all: any = { select: () => all, eq: () => all, in: () => all, order: () => all, range: () => all, neq: () => all, maybeSingle: () => Promise.resolve({ data: { name: 'Demo U16s', clubs: { nation: 'scotland' } }, error: null }), then: (done: any) => Promise.resolve({ data: rows, error: null }).then(done) }; return all; };
    return { supabase: { rpc: (name: string) => Promise.resolve({ data: answers[name] ?? null, error: null }), from: () => table([]) } as never, userId: 'u', today: '2027-01-01' };
  };
  const shown = { report: sessions[0]!.id, every: sessions[0]!.id, week: `${TEAM}:2026-12-19`, track: `${sessions[0]!.id}:${uuid(1602)}`, ground: `${sessions[0]!.id}:${uuid(1602)}`, together: sessions[0]!.id, compare: sessions[0]!.id, preview: `${sessions[0]!.id}:${uuid(1602)}` };
  beforeEach(async () => {
    const { db, saved } = fakeDb({ club: DEMO_CLUB, team: 't', outside: `demo-u16:match:${days[0]}`, match: true, positions: true, people: Array.from({ length: 14 }, (_, at) => ({ athlete: `demo-u16-${at + 1}`, player: uuid(1601 + at), position: true })) }, 'demo');
    await bringDetail(db, 's', false);
    detail = saved[0];
  });
  it('are all drawn, and never show a surname', async () => {
    for (const [name, id] of Object.entries(shown)) {
      const drawn = await showMedia(asking(), name, id);
      expect(drawn.sections.length, name).toBeGreaterThan(0);
      expect(JSON.stringify(drawn), name).not.toMatch(/Sur\d|NaN|undefined|null m|Infinity/);
      for (const art of drawn.sections.flatMap((one) => one.art ?? [])) expect(art.words, name).not.toBe('');
    }
  });
  it('says how the match went, and compares with the team and player themselves', async () => {
    const drawn = await showMedia(asking(), 'report', shown.report);
    expect(drawn.detail).toMatch(/Demo U16s, 19 December 2026, won 3–1, \d+ trackers worn/);
    expect(drawn.sections[0]!.art![0]).toMatchObject({ kind: 'big', range: { from: 0.34, to: 0.66 } });
    const every = await showMedia(asking(), 'every', shown.every);
    expect(every.sections[0]!.tabs).toEqual(['Distance', 'High speed', 'Sprints', 'A minute']);
    const short = every.sections[0]!.rows.filter((one) => one.lines.includes('Too short to compare'));
    expect(short.length).toBeGreaterThan(0);
    expect(short.every((one) => !one.range)).toBe(true);
  });
  it('asks for what is missing once, and says why there is no heat map', async () => {
    expect((await showMedia(asking({ wanted: true }), 'report', shown.report)).then).toEqual({ action: 'bring_detail', fixed: { session: shown.report } });
    const none = { squares: [], pairs: [], ground: 'no_pitch' };
    expect(JSON.stringify(await showMedia(asking(none), 'report', shown.report))).toContain("didn't know which pitch");
    expect(JSON.stringify(await showMedia(asking({ ...none, positionsOn: false }), 'report', shown.report))).not.toContain('heat');
    await expect(showMedia(asking(none), 'ground', shown.ground)).rejects.toThrow('no heat map');
  });
});
