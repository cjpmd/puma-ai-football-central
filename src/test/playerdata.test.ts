import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEMO_CLUB, eventFor, firstMatches, problemWords, rowProblems } from '@/lib/playerdata';
import { canConnect, checkTeam, finishSignIn, headline, outsideClubs, positions, queries, readRow, seal, settings, signInAddress, unseal } from '@/lib/playerdata.server';

const key = new Uint8Array(32).fill(7);
const [CLUB, USER, TEAM, FIRST, BACKUP] = ['c', 'u', 't', 'first', 'backup'].map((name) => `id-${name}`) as [string, string, string, string, string];
const metrics = (over = {}) => ({ totalDistanceM: 6543.21, highSpeedRunDistanceM: 400, totalSprintDistanceM: 90, sprintEvents: 7, maxSpeedKph: 27.14, ...over });
const person = (id: string, over = {}) => ({ id: `p${id}`, athlete: { id, name: `Player ${id}` }, warnings: [], diagnosticWarnings: [], training: metrics(), ...over });

/** PlayerData, as its guides describe it: each refresh token works once, and a team opens only for its own staff. */
function fakePlayerData({ sees = { a: ['pd-1'], b: ['pd-1'] } as Record<string, string[]>, busy = false } = {}) {
  const good = new Map<string, string>([['access-a', 'a'], ['access-b', 'b']]);
  const refresh = new Map<string, string>([['refresh-a', 'a'], ['refresh-b', 'b']]);
  const asked: { query: string; variables: Record<string, any> }[] = [];
  const forms: Record<string, string>[] = [];
  let made = 0;
  const give = (who: string) => { made += 1; good.set(`access-${who}${made}`, who); refresh.set(`refresh-${who}${made}`, who); return Response.json({ access_token: `access-${who}${made}`, refresh_token: `refresh-${who}${made}`, expires_in: 7200 }); };
  const answer = async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    if (String(url).endsWith('/oauth/token')) {
      const form = Object.fromEntries(new URLSearchParams(String(init?.body)));
      forms.push(form);
      if (form['grant_type'] === 'authorization_code') return form['code'] === 'good-code' ? give('a') : Response.json({ error: 'invalid_grant' }, { status: 400 });
      const who = refresh.get(form['refresh_token'] ?? '');
      if (!who) return Response.json({ error: 'invalid_grant' }, { status: 400 });
      refresh.delete(form['refresh_token']!);
      return give(who);
    }
    const who = good.get(new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '');
    if (!who) return new Response(null, { status: 401 });
    if (busy) return new Response(null, { status: 429 });
    const { query, variables } = JSON.parse(String(init?.body));
    asked.push({ query, variables });
    const refuse = () => Response.json({ data: null, errors: [{ message: 'no', extensions: { permissionError: true } }] });
    if (query === queries.clubs) return Response.json({ data: { currentPerson: { staffRecords: [{ archivedAt: null, club: { id: 'pd-2', name: 'U14', archived: false, athletesCount: 9 } }, { archivedAt: null, club: { id: 'pd-1', name: 'U12', archived: false, athletesCount: 12 } }, { archivedAt: '2025-01-01', club: { id: 'pd-3', name: 'Old', archived: false, athletesCount: 1 } }] } } });
    if (query === queries.session) {
      const all = Array.from({ length: 31 }, (_, at) => person(String(at)));
      return Response.json({ data: { session: { id: variables.id, sessionParticipations: all.slice(variables.offset, variables.offset + variables.limit) } } });
    }
    if (!sees[who]?.includes(variables.club)) return refuse();
    if (query === queries.athletes) return Response.json({ data: { club: { athletes: variables.offset === 0 ? [{ id: '0', name: 'Player 0' }] : [] } } });
    const at = (id: string, day: string, over = {}) => ({ __typename: 'TrainingSession', id, startTime: `2026-12-${day}T18:30:00Z`, endTime: `2026-12-${day}T19:30:00Z`, dataProcessing: false, sessionParticipationsCount: 31, ...over });
    return Response.json({ data: { sessions: variables.offset === 0 ? [at('done', '01'), at('new', '19', { __typename: 'MatchSession', opponent: 'Rovers' }), at('busy', '20', { dataProcessing: true }), at('empty', '18', { sessionParticipationsCount: 0 }), at('waiting', '17')] : [] } });
  };
  return { answer, asked, forms, good, refresh };
}
/** Origin's database functions, as far as the server calls them. */
function fakeDb(sealed: Record<string, string>) {
  const held = { ...sealed };
  const stopped: string[] = [];
  const got: { people: any[]; sessions: any[] } = { people: [], sessions: [] };
  const say = (data: unknown) => Promise.resolve({ data, error: null });
  const rpc = vi.fn((name: string, args: Record<string, any>) => {
    if (name === 'my_tracker_signin') return say(FIRST);
    if (name === 'keep_tracker_signin') { held[args['p_signin']] = args['p_sealed']; return say(null); }
    if (name === 'tracker_signins_to_use') return say([FIRST, BACKUP].filter((signin) => held[signin] && !stopped.includes(signin)).map((signin) => ({ signin, sealed: held[signin] })));
    if (name === 'renew_tracker_signin') {
      if (held[args['p_signin']] !== args['p_was']) return say(false);
      if (args['p_sealed'] === null) stopped.push(args['p_signin']); else held[args['p_signin']] = args['p_sealed'];
      return say(true);
    }
    if (name === 'start_tracker_check') return say({ due: true, club: CLUB, startsOn: '2026-12-01', outside: ['pd-1'], finished: ['done'], here: ['waiting'] });
    if (name === 'receive_tracker_people') { got.people.push(args['p_people']); return say(null); }
    if (name === 'receive_tracker_session') { got.sessions.push(args['p_session']); return say(null); }
    throw new Error(name);
  });
  return { db: { rpc } as never, held, stopped, got };
}
const hours = (count: number) => Date.now() + count * 3_600_000;
const signin = (id: string, who: string, until = hours(1)) => seal(key, id, { access: `access-${who}`, refresh: `refresh-${who}`, until });

beforeEach(() => {
  vi.stubEnv('PLAYERDATA_CLIENT_ID', 'origin'); vi.stubEnv('PLAYERDATA_CLIENT_SECRET', 'hush'); vi.stubEnv('PLAYERDATA_TOKEN_KEY', Buffer.from(key).toString('base64'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('what PlayerData is asked', () => {
  it('only ever reads, and never asks for what Origin promises not to keep', () => {
    const file = readFileSync('src/lib/playerdata.server.ts', 'utf8');
    for (const query of Object.values(queries)) expect(query).toMatch(/^query /);
    // The one exception prepares a file to read, and is the only way PlayerData gives positions.
    expect(file.match(/['"`]\s*mutation\b/g)).toHaveLength(1);
    expect(positions).toMatch(/^mutation OriginPositions\(\$id: ID!\) \{ requestRawDataExport\(sessionParticipationId: \$id, dataType: GPS, format: CSV\) \{ status downloadUrl \} \}$/);
    expect(Object.values(queries).join(' ')).not.toMatch(/heart|birth|email|gender|datafile|personId|picture/i);
    // A place on the earth is asked for the pitch's corners alone.
    const { times, ...others } = queries;
    expect(times.match(/latitude/g)).toHaveLength(4);
    expect(Object.values(others).join(' ')).not.toMatch(/latitude|longitude|pitch/i);
  });
  it('is off until the site has all three secrets', () => {
    expect(settings()).not.toBeNull();
    vi.stubEnv('PLAYERDATA_TOKEN_KEY', 'c2hvcnQ=');
    expect(settings()).toBeNull();
    vi.stubEnv('PLAYERDATA_TOKEN_KEY', 'not base64 !');
    expect(settings()).toBeNull();
  });
});

describe('a sealed sign-in', () => {
  it('opens only with the key, and only for the place it was made for', async () => {
    const sealed = await seal(key, FIRST, { access: 'secret-token' });
    expect(sealed).not.toContain('secret');
    expect(await unseal(key, FIRST, sealed)).toEqual({ access: 'secret-token' });
    expect(await unseal(key, BACKUP, sealed)).toBeNull();
    expect(await unseal(new Uint8Array(32).fill(8), FIRST, sealed)).toBeNull();
    expect(await unseal(key, FIRST, 'rubbish')).toBeNull();
  });
});

describe('signing in', () => {
  const begin = async (db: never) => new URL(await signInAddress(db, USER, CLUB, 'https://site.test'));
  it('goes to PlayerData with a challenge, and comes back to the same person', async () => {
    const pd = fakePlayerData(); vi.stubGlobal('fetch', pd.answer);
    const { db, held } = fakeDb({});
    const address = await begin(db);
    expect(address.origin + address.pathname).toBe('https://app.playerdata.co.uk/oauth/authorize');
    expect(Object.fromEntries(address.searchParams)).toMatchObject({ response_type: 'code', client_id: 'origin', redirect_uri: 'https://site.test/playerdata', code_challenge_method: 'S256' });
    expect(address.toString()).not.toContain('hush');
    const state = address.searchParams.get('state')!;
    await expect(finishSignIn(db, 'somebody-else', 'good-code', state, 'https://site.test')).rejects.toThrow('started by somebody else');
    await expect(finishSignIn(db, USER, 'bad-code', state, 'https://site.test')).rejects.toThrow("didn't accept");
    expect(await finishSignIn(db, USER, 'good-code', state, 'https://site.test')).toBe(CLUB);
    const sent = pd.forms.at(-1)!;
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sent['code_verifier']))).toString('base64url');
    expect(hash).toBe(address.searchParams.get('code_challenge'));
    expect(held[FIRST]).not.toContain('access-a1');
    expect(await unseal(key, FIRST, held[FIRST]!)).toMatchObject({ access: 'access-a1', refresh: 'refresh-a1' });
  });
  it('runs out after a quarter of an hour', async () => {
    const { db } = fakeDb({});
    const state = (await begin(db)).searchParams.get('state')!;
    vi.spyOn(Date, 'now').mockReturnValue(hours(1));
    await expect(finishSignIn(db, USER, 'good-code', state, 'https://site.test')).rejects.toThrow('ran out');
  });
});

describe('looking for sessions', () => {
  it('brings in what is new, all of it, and leaves out what is checked, empty or still being worked out', async () => {
    const pd = fakePlayerData(); vi.stubGlobal('fetch', pd.answer);
    const { db, got } = fakeDb({ [FIRST]: await signin(FIRST, 'a') });
    expect(await checkTeam(db, TEAM, true)).toEqual({ arrived: 1, more: false });
    expect(got.people).toEqual([[{ id: '0', name: 'Player 0' }]]);
    expect(got.sessions.map((session) => session.id)).toEqual(['new', 'waiting']);
    expect(got.sessions[0]).toMatchObject({ title: 'v Rovers', match: true });
    expect(got.sessions[0].rows, 'a second page of players').toHaveLength(31);
    expect(got.sessions[0].rows[0]).toEqual({ athlete: '0', distance: 6543.2, highSpeed: 400, sprintDistance: 90, sprints: 7, topSpeed: 27.1 });
    expect(JSON.stringify(got.sessions), 'names go only to the matching list').not.toContain('Player 0');
    expect(pd.asked.find(({ query }) => query === queries.sessions)!.variables).toMatchObject({ club: 'pd-1', from: '2026-12-01T00:00:00Z' });
  });
  it('renews a token before it runs out, and keeps the new one', async () => {
    const pd = fakePlayerData(); vi.stubGlobal('fetch', pd.answer);
    const { db, held, stopped } = fakeDb({ [FIRST]: await signin(FIRST, 'a', Date.now() + 1000) });
    await checkTeam(db, TEAM, true);
    expect(await unseal(key, FIRST, held[FIRST]!)).toMatchObject({ refresh: 'refresh-a1' });
    expect(stopped).toEqual([]);
  });
  it('renews one PlayerData has ended early', async () => {
    const pd = fakePlayerData(); pd.good.delete('access-a'); vi.stubGlobal('fetch', pd.answer);
    const { db, stopped, got } = fakeDb({ [FIRST]: await signin(FIRST, 'a') });
    await checkTeam(db, TEAM, true);
    expect([stopped, got.sessions.length]).toEqual([[], 2]);
  });
  it('uses the backup when the first is refused, and says the first has stopped', async () => {
    const pd = fakePlayerData(); pd.good.delete('access-a'); pd.refresh.delete('refresh-a'); vi.stubGlobal('fetch', pd.answer);
    const { db, stopped, got } = fakeDb({ [FIRST]: await signin(FIRST, 'a'), [BACKUP]: await signin(BACKUP, 'b') });
    await checkTeam(db, TEAM, true);
    expect([stopped, got.sessions.length]).toEqual([[FIRST], 2]);
  });
  it('uses the backup for a team the first cannot see, without stopping anyone', async () => {
    const pd = fakePlayerData({ sees: { a: [], b: ['pd-1'] } }); vi.stubGlobal('fetch', pd.answer);
    const { db, stopped, got } = fakeDb({ [FIRST]: await signin(FIRST, 'a'), [BACKUP]: await signin(BACKUP, 'b') });
    await checkTeam(db, TEAM, true);
    expect([stopped, got.sessions.length]).toEqual([[], 2]);
  });
  it('never stops a sign-in because PlayerData is busy, down or unreadable', async () => {
    for (const [answer, words] of [[fakePlayerData({ busy: true }).answer, 'busy'], [() => Promise.reject(new Error('down')), "didn't answer"], [() => Promise.resolve(new Response('<html>', { status: 502 })), "couldn't be read"]] as const) {
      vi.stubGlobal('fetch', answer);
      const { db, stopped } = fakeDb({ [FIRST]: await signin(FIRST, 'a') });
      await expect(checkTeam(db, TEAM, true)).rejects.toThrow(words);
      expect(stopped).toEqual([]);
    }
  });
  it('says so when nobody can see the team, or nobody is signed in', async () => {
    vi.stubGlobal('fetch', fakePlayerData({ sees: {} }).answer);
    await expect(checkTeam(fakeDb({ [FIRST]: await signin(FIRST, 'a') }).db, TEAM, true)).rejects.toThrow('can see this team');
    await expect(checkTeam(fakeDb({}).db, TEAM, true)).rejects.toThrow('stopped working');
  });
  it('lists the teams somebody works with now, by name', async () => {
    vi.stubGlobal('fetch', fakePlayerData().answer);
    expect(await outsideClubs(fakeDb({ [FIRST]: await signin(FIRST, 'a') }).db, CLUB)).toEqual([{ id: 'pd-1', name: 'U12', players: 12 }, { id: 'pd-2', name: 'U14', players: 9 }]);
  });
});

describe('one player in one session', () => {
  const row = (over: object) => readRow(person('1', over) as never);
  it('says what went wrong instead of keeping a nought', () => {
    const none = { training: metrics({ totalDistanceM: 0 }) };
    expect(row({ ...none, diagnosticWarnings: [{ errorType: 'UNIT_SWITCHED_OFF' }] })).toEqual({ athlete: '1', problem: 'off' });
    expect(row({ ...none, diagnosticWarnings: [{ errorType: 'UNIT_NOT_WORN' }] }).problem).toBe('not_worn');
    expect(row({ training: null, warnings: ['EDGE_SYNC_REQUIRED'] }).problem).toBe('uploading');
    expect(row({ training: null }).problem).toBe('nothing');
  });
  it("leaves out numbers that can't be true, and keeps a measure PlayerData doesn't have empty", () => {
    for (const over of [{ maxSpeedKph: 61 }, { totalDistanceM: 90_000 }, { highSpeedRunDistanceM: 9000 }, { sprintEvents: -1 }]) expect(row({ training: metrics(over) })).toEqual({ athlete: '1', problem: 'odd' });
    expect(row({ training: undefined, match: metrics({ highSpeedRunDistanceM: null }) })).toEqual({ athlete: '1', distance: 6543.2, sprintDistance: 90, sprints: 7, topSpeed: 27.1 });
  });
  it('has words for every problem', () => { for (const problem of rowProblems) expect(problemWords[problem]('Jamie')).toContain('Jamie'); });
  it('names a session plainly', () => {
    const at = { id: 's', startTime: 'x', endTime: null, dataProcessing: false, sessionParticipationsCount: 1 };
    expect([headline({ ...at, __typename: 'MatchSession', opponent: ' ' }).title, headline({ ...at, __typename: 'TrainingSession' }).title]).toEqual(['Match', 'Training']);
  });
});

describe('the demo club', () => {
  const demoDb = (signedIn = true) => {
    const got: { people: any[]; sessions: any[]; kept: any[] } = { people: [], sessions: [], kept: [] };
    const rpc = (name: string, args: any) => {
      if (name === 'receive_tracker_people') got.people.push(...args.p_people);
      if (name === 'receive_tracker_session') got.sessions.push(args.p_session);
      if (name === 'keep_tracker_signin') got.kept.push(args);
      const data = name === 'tracker_signins_to_use' ? (signedIn ? [{ signin: FIRST, sealed: 'demo' }] : []) : name === 'my_tracker_signin' ? FIRST
        : name === 'start_tracker_check' ? { due: true, club: DEMO_CLUB, startsOn: '2026-11-01', outside: ['demo-u16'], finished: [], here: [] } : null;
      return Promise.resolve({ data, error: null });
    };
    return { db: { rpc } as never, got };
  };
  beforeEach(() => { vi.unstubAllEnvs(); vi.stubGlobal('fetch', () => { throw new Error('the demo asked the outside world'); }); });
  it('works with no credentials, sends nothing anywhere, and is the only club that does', async () => {
    expect([canConnect(DEMO_CLUB), canConnect(CLUB)]).toEqual([true, false]);
    const { db, got } = demoDb();
    expect(await signInAddress(db, USER, DEMO_CLUB, 'https://site.test')).toBe(`https://site.test/playerdata?club=${DEMO_CLUB}`);
    expect(got.kept).toEqual([{ p_signin: FIRST, p_sealed: 'demo' }]);
    await expect(signInAddress(db, USER, CLUB, 'https://site.test')).rejects.toThrow("isn't set up");
    expect((await outsideClubs(db, DEMO_CLUB)).map((club) => club.players)).toEqual([15, 14, 3]);
  });
  it('has sessions that make sense, and the same ones every time', async () => {
    const [one, two] = [demoDb(), demoDb()];
    await checkTeam(one.db, TEAM, true); await checkTeam(two.db, TEAM, true);
    expect(one.got).toEqual(two.got);
    expect(one.got.people).toHaveLength(14);
    expect(one.got.sessions.length).toBeGreaterThanOrEqual(7);
    const rows = one.got.sessions.flatMap((session) => session.rows);
    expect(rows.some((row) => row.problem === 'odd')).toBe(false);
    expect(rows.filter((row) => row.problem === 'off')).toHaveLength(one.got.sessions.length);
    for (const row of rows.filter((entry) => !entry.problem)) { expect(row.distance).toBeGreaterThan(1000); expect(row.distance).toBeLessThan(11_500); expect(row.topSpeed).toBeLessThan(33); }
    expect(one.got.sessions.every((session) => Date.parse(session.endsAt) <= Date.now())).toBe(true);
  });
  it('stops when nobody is signed in', async () => { await expect(checkTeam(demoDb(false).db, TEAM, true)).rejects.toThrow('stopped working'); });
  it("can't be reached with a demo sign-in at a real club", async () => {
    vi.stubEnv('PLAYERDATA_CLIENT_ID', 'origin'); vi.stubEnv('PLAYERDATA_CLIENT_SECRET', 'hush'); vi.stubEnv('PLAYERDATA_TOKEN_KEY', Buffer.from(key).toString('base64'));
    const { db, stopped } = fakeDb({ [FIRST]: 'demo' });
    await expect(checkTeam(db, TEAM, true)).rejects.toThrow('stopped working');
    expect(stopped).toEqual([FIRST]);
  });
});

describe('matching', () => {
  const player = (id: string, name: string) => ({ id, name, number: null, filming: 'yes' as const, tracker: 'yes' as const, outside: 'yes' as const, mayTrack: true, position: 'waiting' as const });
  const squad = [player('1', 'Jamie Kerr'), player('2', 'Rory McKay'), player('3', 'Ross McKay'), player('4', 'Sean Orr')];
  const from = (id: string, name: string, over = {}) => ({ id, name, player: null, checked: false, ...over });
  it('offers the one player with the whole name, and leaves the rest to staff', () => {
    expect(firstMatches([from('a', 'KERR, Jamie'), from('b', 'R McKay'), from('c', 'Trialist 2')], squad).map((entry) => [entry.player, entry.why])).toEqual([['1', 'same'], ['', 'nobody'], ['', 'nobody']]);
  });
  it('never offers one player for two names, or one already matched', () => {
    expect(firstMatches([from('a', 'Jamie Kerr'), from('b', 'Jamie Kerr')], squad).map((entry) => entry.why)).toEqual(['shared', 'shared']);
    expect(firstMatches([from('a', 'J K', { player: '1', checked: true }), from('b', 'Jamie Kerr'), from('c', 'Left out', { checked: true })], squad).map((entry) => entry.player)).toEqual(['1', '', 'out']);
  });
  it('suggests the calendar only when one thing fits', () => {
    const event = (id: string, match: boolean) => ({ id, title: 'x', day: '2026-12-19', match });
    expect(eventFor({ day: '2026-12-19', match: true }, [event('m', true), event('t', false)])).toBe('m');
    expect(eventFor({ day: '2026-12-19', match: true }, [event('m', true), event('n', true)])).toBe('');
    expect(eventFor({ day: '2026-12-20', match: true }, [event('m', true)])).toBe('');
  });
});
