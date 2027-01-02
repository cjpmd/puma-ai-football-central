import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';

import type { Database, Json } from '@/integrations/supabase/types';
import { apiError } from '@/lib/api-route';
import type { RowProblem } from '@/lib/playerdata';
import { groundFrom, readTrack, sumUp, type Track } from '@/lib/ground.server';
import { demoAnswer, demoFile, isDemoClub } from '@/lib/playerdata-demo';

/**
 * Talks to PlayerData for a club, with a sign-in one of its own staff gave. https://playerdata.github.io/playerdatapy/
 * Reading only: PlayerData has no read-only sign-in, so nothing here may ever ask it to change anything (a test checks).
 * Its one mutation prepares a file of positions to read, which is how PlayerData hands them over, and it changes nothing there.
 * That is asked only for a checked match, at a club with heat maps on, for a player with a yes to them. The file is turned into a
 * heat map in memory and never kept. Nothing here asks for heart rate, birth dates or addresses.
 */
type Db = SupabaseClient<Database>;
interface Settings { base: string; id: string; secret: string; key: Uint8Array<ArrayBuffer> }

// The site runs on Cloudflare, so this uses the web's own cryptography and not Node's.
const toText = (bytes: Uint8Array): string => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toBytes = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0));
const random = (length: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(length));

/** Everything PlayerData and the seal need, or null where the site hasn't been given them. */
export function settings(): Settings | null {
  const id = process.env['PLAYERDATA_CLIENT_ID'];
  const secret = process.env['PLAYERDATA_CLIENT_SECRET'];
  let key: Uint8Array<ArrayBuffer>;
  try { key = toBytes((process.env['PLAYERDATA_TOKEN_KEY'] ?? '').trim()); } catch { return null; }
  if (!id || !secret || key.length !== 32) return null;
  return { base: (process.env['PLAYERDATA_BASE_URL'] ?? 'https://app.playerdata.co.uk').replace(/\/+$/, ''), id, secret, key };
}
/** The demo club's made-up account, which has no address, so nothing can be sent anywhere with it. */
const DEMO = 'demo';
const demo: Settings = { base: DEMO, id: '', secret: '', key: new Uint8Array(32) };
export const canConnect = (club: string): boolean => isDemoClub(club) || settings() !== null;
function needed(): Settings {
  const found = settings();
  if (!found) throw apiError(409, "PlayerData isn't set up on this site yet");
  return found;
}

// ---- Sealing. The database holds only this, and the key stays on the server. `about` ties each to one use, so it can't be moved. ----
const aes = (key: Uint8Array<ArrayBuffer>) => crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt', 'decrypt']);
const bytesOf = (text: string) => new TextEncoder().encode(text);
export async function seal(key: Uint8Array<ArrayBuffer>, about: string, value: unknown): Promise<string> {
  const iv = random(12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytesOf(about) }, await aes(key), bytesOf(JSON.stringify(value))));
  return `${toText(iv)}.${toText(body)}`;
}
export async function unseal(key: Uint8Array<ArrayBuffer>, about: string, sealed: string): Promise<unknown> {
  try {
    const [iv = '', body = ''] = sealed.split('.');
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(iv), additionalData: bytesOf(about) }, await aes(key), toBytes(body))));
  } catch {
    return null;
  }
}

const Token = z.object({ access: z.string(), refresh: z.string(), until: z.number() });
type Token = z.infer<typeof Token>;
const State = z.object({ user: z.string(), club: z.string(), signin: z.string(), verifier: z.string(), until: z.number() });
/** PlayerData said this sign-in is no good, rather than that it couldn't answer. */
class Refused extends Error {}
/** The sign-in works, but not for this team. */
class NotTheirs extends Error {}

async function post(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    console.warn('[playerdata] no answer', error);
    throw apiError(409, "PlayerData didn't answer. Try again in a few minutes");
  }
}
async function token({ base, id, secret }: Settings, fields: Record<string, string>): Promise<Token> {
  const answer = await post(`${base}/oauth/token`, { body: new URLSearchParams({ ...fields, client_id: id, client_secret: secret }) });
  if (answer.status === 400 || answer.status === 401) throw new Refused(((await answer.json().catch(() => null)) as { error?: string } | null)?.error);
  const body = z.object({ access_token: z.string(), refresh_token: z.string().optional(), expires_in: z.number().default(7200) }).safeParse(await answer.json().catch(() => null));
  if (!answer.ok || !body.success) throw apiError(409, "PlayerData didn't answer as expected. Try again in a few minutes");
  const refresh = body.data.refresh_token ?? fields['refresh_token'];
  if (!refresh) throw apiError(409, "PlayerData signed you in for one visit only. Ask its support team about refresh tokens");
  return { access: body.data.access_token, refresh, until: Date.now() + body.data.expires_in * 1000 };
}
async function ask<T extends z.ZodType>({ base }: Settings, { access }: Token, query: string, variables: Record<string, unknown>, shape: T): Promise<z.output<T>> {
  if (base === DEMO) return shape.parse(demoAnswer(query, variables));
  const answer = await post(`${base}/api/graphql`, { headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  if (answer.status === 401) throw new Refused('401');
  if (answer.status === 403) throw new NotTheirs();
  if (answer.status === 429) throw apiError(409, 'PlayerData is busy. Try again in a minute');
  const body = (await answer.json().catch(() => null)) as { data?: unknown; errors?: { message?: string; extensions?: { permissionError?: boolean } }[] } | null;
  if (body?.errors?.some((error) => error.extensions?.permissionError)) throw new NotTheirs();
  const read = shape.safeParse(body?.data);
  if (!answer.ok || body?.errors?.length || !read.success) {
    // Their words can name a child, so only what kind of thing went wrong is written down.
    console.error(`[playerdata] status ${answer.status}, ${body?.errors?.length ?? 0} errors, ${read.success ? 'readable' : read.error.issues.map((issue) => issue.path.join('.')).slice(0, 5).join(' ')}`);
    throw apiError(409, "PlayerData's answer couldn't be read. Try again later, or import the file instead");
  }
  return read.data;
}

// ---- Signing in ----
const returnTo = (site: string) => `${site}/playerdata`;
async function myPlace(db: Db, club: string): Promise<string> {
  const { data, error } = await db.rpc('my_tracker_signin', { p_club: club });
  if (error) throw error;
  if (!data) throw apiError(403, "You haven't been asked to sign in for this club, or the invitation has run out. Ask the club to send it again");
  return data;
}
/** Where to send somebody so that PlayerData can sign them in. They come back with a code, and the state says who set off. */
export async function signInAddress(db: Db, user: string, club: string, site: string): Promise<string> {
  if (isDemoClub(club)) {
    const { error } = await db.rpc('keep_tracker_signin', { p_signin: await myPlace(db, club), p_sealed: DEMO });
    if (error) throw error;
    return `${returnTo(site)}?club=${club}`;
  }
  const { base, id, key } = needed();
  const signin = await myPlace(db, club);
  const verifier = toText(random(32));
  const challenge = toText(new Uint8Array(await crypto.subtle.digest('SHA-256', bytesOf(verifier))));
  const address = new URL(`${base}/oauth/authorize`);
  address.search = new URLSearchParams({
    response_type: 'code', client_id: id, redirect_uri: returnTo(site), code_challenge: challenge, code_challenge_method: 'S256',
    state: await seal(key, 'state', { user, club, signin, verifier, until: Date.now() + 15 * 60_000 } satisfies z.infer<typeof State>),
  }).toString();
  return address.toString();
}
export async function finishSignIn(db: Db, user: string, code: string, state: string, site: string): Promise<string> {
  const here = needed();
  const was = State.safeParse(await unseal(here.key, 'state', state));
  if (!was.success || was.data.user !== user || was.data.until < Date.now()) throw apiError(400, 'That sign-in ran out or was started by somebody else. Start again');
  const { club, signin, verifier } = was.data;
  if ((await myPlace(db, club)) !== signin) throw apiError(400, 'The club has changed who signs in. Start again');
  let got: Token;
  try {
    got = await token(here, { grant_type: 'authorization_code', code, redirect_uri: returnTo(site), code_verifier: verifier });
  } catch (error) {
    throw error instanceof Refused ? apiError(409, "PlayerData didn't accept that sign-in. Start again") : error;
  }
  const { error } = await db.rpc('keep_tracker_signin', { p_signin: signin, p_sealed: await seal(here.key, signin, got) });
  if (error) throw error;
  return club;
}

/** Does some work with the first sign-in that can do it, renewing its token when it is nearly used up. */
async function withSignin<T>(db: Db, club: string, team: string | null, work: (here: Settings, token: Token) => Promise<T>): Promise<T> {
  const here = isDemoClub(club) ? demo : needed();
  const list = async () => {
    const { data, error } = await db.rpc('tracker_signins_to_use', { p_club: club, ...(team ? { p_team: team } : {}) });
    if (error) throw error;
    return data;
  };
  const keep = async (signin: string, was: string, next: string | null): Promise<boolean> => {
    const { data, error } = await db.rpc('renew_tracker_signin', { p_signin: signin, p_was: was, p_sealed: next as string });
    if (error) throw error;
    return data;
  };
  // Still only while somebody is signed in, so that disconnecting can be tried too.
  if (here.base === DEMO && (await list()).length > 0) return work(here, { access: '', refresh: '', until: Infinity });
  let notTheirs = false;
  for (const { signin, sealed } of await list()) {
    let held = sealed;
    let now = Token.safeParse(await unseal(here.key, signin, held));
    // A token can be refused before its time, so it is renewed once and tried again.
    for (let go = 0; go < 3; go++) {
      if (!now.success) { await keep(signin, held, null); break; }
      try {
        if (now.data.until < Date.now() + 120_000) {
          const next = await token(here, { grant_type: 'refresh_token', refresh_token: now.data.refresh });
          const packed = await seal(here.key, signin, next);
          if (!(await keep(signin, held, packed))) throw new Refused('renewed by somebody else');
          held = packed;
          now = { success: true, data: next };
        }
        return await work(here, now.data);
      } catch (error) {
        if (error instanceof NotTheirs) { notTheirs = true; break; }
        if (!(error instanceof Refused)) throw error;
        // Somebody else may have renewed it a moment ago: theirs is then the one to use.
        const latest = (await list()).find((entry) => entry.signin === signin)?.sealed;
        if (latest && latest !== held) { held = latest; now = Token.safeParse(await unseal(here.key, signin, held)); continue; }
        if (go === 0 && error.message === '401') { now = { success: true, data: { ...now.data, until: 0 } }; continue; }
        await keep(signin, held, null);
        break;
      }
    }
  }
  throw apiError(409, notTheirs ? "Nobody signed in for the club can see this team in PlayerData. Ask for them to be added to its staff there" : "The club's PlayerData sign-in has stopped working. A club administrator can ask for it again");
}

// ---- What PlayerData is asked. Checked against its published schema on 1 January 2027. ----
const PAGE = 30;
const MEASURES = 'distanceMAtKph { startInclusive value } distanceMOverTime { startTime value }';
const CORNERS = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'].map((corner) => `${corner} { latitude longitude }`).join(' ');
export const queries = {
  clubs: 'query OriginClubs { currentPerson { staffRecords { archivedAt club { id name archived athletesCount } } } }',
  athletes: 'query OriginAthletes($club: ID!, $limit: Int!, $offset: Int!) { club(id: $club) { athletes(limit: $limit, offset: $offset) { id name } } }',
  sessions: 'query OriginSessions($club: ID!, $from: ISO8601DateTime!, $to: ISO8601DateTime!, $limit: Int!, $offset: Int!) { sessions(filter: { clubIdEq: $club, startTimeGteq: $from, endTimeLteq: $to }, limit: $limit, offset: $offset) { __typename id startTime endTime dataProcessing sessionParticipationsCount ... on MatchSession { opponent } } }',
  session: `query OriginSession($id: ID!, $limit: Int!, $offset: Int!) { session(id: $id) { id sessionParticipations(limit: $limit, offset: $offset) { id athlete { id name } warnings diagnosticWarnings { errorType }
    ... on TrainingSessionParticipation { training: athleteMetricSet { totalDistanceM highSpeedRunDistanceM totalSprintDistanceM sprintEvents maxSpeedKph } }
    ... on MatchSessionParticipation { match: metricSet { totalDistanceM highSpeedRunDistanceM totalSprintDistanceM sprintEvents maxSpeedKph } } } } }`,
  detail: `query OriginDetail($id: ID!, $limit: Int!, $offset: Int!) { session(id: $id) { id sessionParticipations(limit: $limit, offset: $offset) { id athlete { id name }
    ... on TrainingSessionParticipation { training: athleteMetricSet { ${MEASURES} } }
    ... on MatchSessionParticipation { matchMinutesPlayed match: metricSet { ${MEASURES} } } } } }`,
  times: `query OriginTimes($id: ID!) { session(id: $id) { id startTime endTime ... on MatchSession { matchSessionPeriods { startTime endTime contributeToTotals } pitchCoordinateSet { ${CORNERS} } } } }`,
} as const;
/** PlayerData's word for preparing a file to download. Asking again only says whether it is ready. */
export const positions = 'mutation OriginPositions($id: ID!) { requestRawDataExport(sessionParticipationId: $id, dataType: GPS, format: CSV) { status downloadUrl } }';

const Athlete = z.object({ id: z.string(), name: z.string() });
const Metrics = z.object({ totalDistanceM: z.number().nullable(), highSpeedRunDistanceM: z.number().nullable(), totalSprintDistanceM: z.number().nullable(), sprintEvents: z.number().nullable(), maxSpeedKph: z.number().nullable() });
const Participation = z.object({ athlete: Athlete, warnings: z.array(z.string()), diagnosticWarnings: z.array(z.object({ errorType: z.string() })), training: Metrics.nullish(), match: Metrics.nullish() });
const Header = z.object({ __typename: z.string(), id: z.string(), startTime: z.string(), endTime: z.string().nullable(), dataProcessing: z.boolean(), sessionParticipationsCount: z.number(), opponent: z.string().nullish() });
type Header = z.infer<typeof Header>;

async function every<T>(read: (offset: number) => Promise<T[]>, most: number, page = PAGE): Promise<T[]> {
  const all: T[] = [];
  while (all.length < most) {
    const next = await read(all.length);
    all.push(...next);
    if (next.length < page) break;
  }
  return all;
}

export interface OutsideRow { athlete: string; distance?: number; highSpeed?: number; sprintDistance?: number; sprints?: number; topSpeed?: number; problem?: RowProblem }
/** One athlete's totals, or the one thing that went wrong. Nothing that can't be true is passed on. */
export function readRow(entry: z.infer<typeof Participation>): OutsideRow {
  const { athlete, warnings, diagnosticWarnings } = entry;
  const said = new Set(diagnosticWarnings.map((warning) => warning.errorType));
  const numbers = entry.training ?? entry.match;
  if (!numbers || !numbers.totalDistanceM) {
    const problem: RowProblem = warnings.includes('EDGE_SYNC_REQUIRED') ? 'uploading' : said.has('UNIT_SWITCHED_OFF') ? 'off' : said.has('UNIT_NOT_WORN') ? 'not_worn' : said.has('BATTERY_DEPLETION') ? 'battery' : 'nothing';
    return { athlete: athlete.id, problem };
  }
  const round = (value: number | null) => (value === null ? undefined : Math.round(value * 10) / 10);
  const row = { distance: round(numbers.totalDistanceM), highSpeed: round(numbers.highSpeedRunDistanceM), sprintDistance: round(numbers.totalSprintDistanceM), sprints: numbers.sprintEvents === null ? undefined : Math.round(numbers.sprintEvents), topSpeed: round(numbers.maxSpeedKph) };
  const { distance = 0, highSpeed = 0, sprintDistance = 0, sprints = 0, topSpeed = 0 } = row;
  const odd = Math.min(distance, highSpeed, sprintDistance, sprints, topSpeed) < 0 || distance > 30_000 || highSpeed > distance || sprintDistance > distance || sprints > 500 || topSpeed > 45;
  return odd ? { athlete: athlete.id, problem: 'odd' } : { athlete: athlete.id, ...Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined)) };
}

/** The teams in PlayerData that the person signed in works with. */
export async function outsideClubs(db: Db, club: string): Promise<{ id: string; name: string; players: number }[]> {
  const shape = z.object({ currentPerson: z.object({ staffRecords: z.array(z.object({ archivedAt: z.string().nullable(), club: z.object({ id: z.string(), name: z.string(), archived: z.boolean(), athletesCount: z.number() }).nullable() })) }) });
  const { currentPerson } = await withSignin(db, club, null, (here, now) => ask(here, now, queries.clubs, {}, shape));
  const found = currentPerson.staffRecords.flatMap((record) => (record.archivedAt || !record.club || record.club.archived ? [] : [{ id: record.club.id, name: record.club.name, players: record.club.athletesCount }]));
  return [...new Map(found.map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
}

const Start = z.object({ due: z.boolean(), club: z.string().nullable(), startsOn: z.string().nullable(), outside: z.array(z.string()), finished: z.array(z.string()), here: z.array(z.string()) });
/** How many sessions one look opens. The rest come with the next. */
const AT_ONCE = 12;
/** Looks for a team's new sessions, as the coach who is asking. */
export async function checkTeam(db: Db, team: string, pressed: boolean): Promise<{ arrived: number; more: boolean }> {
  const begun = await db.rpc('start_tracker_check', { p_team: team, p_pressed: pressed });
  if (begun.error) throw begun.error.message.includes('numbers_off') ? apiError(409, 'The club has switched tracker numbers off') : begun.error;
  const { due, club, startsOn, outside, finished, here } = Start.parse(begun.data);
  if (!due || !club || !startsOn) return { arrived: 0, more: false };
  const fresh = new Set<string>();
  let more = false;
  for (const outsideClub of outside) {
    // All of one team with one sign-in. It can begin again with a new token, and saving the same thing twice changes nothing.
    await withSignin(db, club, team, async (site, now) => {
      const athletes = await every((offset) => ask(site, now, queries.athletes, { club: outsideClub, limit: PAGE, offset }, z.object({ club: z.object({ athletes: z.array(Athlete) }).nullable() })).then(({ club: found }) => { if (!found) throw new NotTheirs(); return found.athletes; }), 300);
      const sessions = await every((offset) => ask(site, now, queries.sessions, { club: outsideClub, from: `${startsOn}T00:00:00Z`, to: new Date().toISOString(), limit: PAGE, offset }, z.object({ sessions: z.array(Header).nullable() })).then(({ sessions: found }) => found ?? []), 300);
      const people = await db.rpc('receive_tracker_people', { p_team: team, p_people: athletes.slice(0, 300) as unknown as Json });
      if (people.error) throw people.error;
      // A session nobody was added to has nothing to check, and one still being worked out comes next time.
      const wanted = sessions.filter((session) => !session.dataProcessing && session.sessionParticipationsCount > 0 && !finished.includes(session.id))
        .sort((a, b) => Number(here.includes(a.id)) - Number(here.includes(b.id)) || b.startTime.localeCompare(a.startTime));
      if (wanted.filter((session) => !here.includes(session.id)).length > AT_ONCE) more = true;
      for (const session of wanted.slice(0, AT_ONCE)) {
        const rows = await every((offset) => ask(site, now, queries.session, { id: session.id, limit: PAGE, offset }, z.object({ session: z.object({ sessionParticipations: z.array(Participation).nullable() }).nullable() })).then(({ session: found }) => found?.sessionParticipations ?? []), 90);
        const sent = await db.rpc('receive_tracker_session', { p_team: team, p_session: { ...headline(session), rows: rows.map(readRow) } as unknown as Json });
        if (sent.error) throw sent.error;
        if (!here.includes(session.id)) fresh.add(session.id);
      }
    });
  }
  return { arrived: fresh.size, more };
}
export const headline = (session: Header) => {
  const match = session.__typename === 'MatchSession';
  return { id: session.id, title: match ? (session.opponent?.trim() ? `v ${session.opponent.trim()}` : 'Match') : 'Training', match, startsAt: session.startTime, endsAt: session.endTime };
};

// ---- The detail of one checked session ----
const Measures = z.object({ distanceMAtKph: z.array(z.object({ startInclusive: z.number(), value: z.number() })), distanceMOverTime: z.array(z.object({ startTime: z.string(), value: z.number() })) });
const Detail = z.object({ id: z.string(), athlete: Athlete, matchMinutesPlayed: z.number().nullish(), training: Measures.nullish(), match: Measures.nullish() });
const Place = z.object({ latitude: z.number(), longitude: z.number() });
const Times = z.object({
  startTime: z.string(), endTime: z.string().nullable(),
  matchSessionPeriods: z.array(z.object({ startTime: z.string(), endTime: z.string(), contributeToTotals: z.boolean() })).nullish(),
  pitchCoordinateSet: z.object({ topLeft: Place, topRight: Place, bottomLeft: Place, bottomRight: Place }).nullish(),
});
const Begun = z.object({ club: z.string(), team: z.string(), outside: z.string(), match: z.boolean(), positions: z.boolean(), people: z.array(z.object({ athlete: z.string(), player: z.string(), position: z.boolean() })) });
const Export = z.object({ requestRawDataExport: z.object({ status: z.string(), downloadUrl: z.string().nullable() }) });

const round = (value: number) => Math.round(value * 10) / 10;
/** Metres walking, jogging, running, at high speed and sprinting, by PlayerData's usual bands in kilometres an hour. */
const FASTER = [7.2, 14.4, 19.8, 25.2];
export function bandsFrom(buckets: z.infer<typeof Measures>['distanceMAtKph']): number[] | null {
  const bands = [0, 0, 0, 0, 0];
  for (const { startInclusive, value } of buckets) bands[FASTER.filter((speed) => startInclusive >= speed - 0.001).length]! += Math.max(0, value);
  return bands.some((metres) => metres > 0) ? bands.map(round) : null;
}
export interface Spell { part: number; from: number; to: number }
/** Ten minutes at a time within each half. A short end joins the spell before it. */
export function spellsOf(halves: readonly { from: number; to: number }[]): Spell[] {
  const TEN = 600_000;
  return halves.flatMap(({ from, to }, at) => {
    const many = Math.max(1, Math.round((to - from) / TEN));
    return Array.from({ length: many }, (_, spell) => ({ part: at + 1, from: from + spell * TEN, to: spell === many - 1 ? to : from + (spell + 1) * TEN }));
  }).slice(0, 24);
}
/** Metres in each spell. Each reading is what was covered since the last one; a running total is taken apart first. */
export function paceFrom(readings: z.infer<typeof Measures>['distanceMOverTime'], spells: readonly Spell[]): number[] | null {
  if (readings.length === 0) return null;
  const sorted = readings.map(({ startTime, value }) => ({ at: Date.parse(startTime), value })).sort((a, b) => a.at - b.at);
  const climbs = sorted.length > 5 && sorted.every(({ value }, at) => at === 0 || value >= sorted[at - 1]!.value) && sorted.at(-1)!.value > 500;
  const pace = spells.map(() => 0);
  sorted.forEach(({ at, value }, index) => {
    const spell = spells.findIndex(({ from, to }) => at >= from && at < to);
    if (spell >= 0) pace[spell]! += Math.max(0, climbs ? value - (sorted[index - 1]?.value ?? 0) : value);
  });
  return pace.some((metres) => metres > 0) ? pace.map(round) : null;
}
/** PlayerData's file, a piece at a time, so that fourteen of them never sit in memory at once. */
async function* download(address: string): AsyncGenerator<string> {
  if (!address.startsWith('https://')) throw new Error('unsafe address');
  // No sign-in goes with this: the address is good for a quarter of an hour by itself.
  const answer = await fetch(address, { signal: AbortSignal.timeout(60_000) });
  if (!answer.ok || !answer.body) throw new Error(`positions answered ${answer.status}`);
  const reader = answer.body.getReader();
  const words = new TextDecoder();
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 80_000_000) { await reader.cancel(); throw new Error('positions too long'); }
    yield words.decode(value, { stream: true });
  }
  yield words.decode();
}
async function several<T, R>(all: readonly T[], at: number, work: (one: T) => Promise<R>): Promise<R[]> {
  const done: R[] = [];
  for (let from = 0; from < all.length; from += at) done.push(...(await Promise.all(all.slice(from, from + at).map(work))));
  return done;
}
/** After this long PlayerData stops waiting for a tracker that never uploaded, and so does Origin. */
const GIVE_UP = 26 * 3_600_000;

/** Brings in how a checked session was run, and its heat maps where they are allowed. Says how many players' positions PlayerData is still preparing. */
export async function bringDetail(db: Db, session: string, again: boolean): Promise<{ looked: boolean; waiting: number }> {
  const begun = await db.rpc('start_tracker_detail', { p_session: session, p_again: again });
  if (begun.error) throw begun.error;
  if (!begun.data) return { looked: false, waiting: 0 };
  const { club, team, outside, match, positions: wanted, people } = Begun.parse(begun.data);
  const save = async (detail: object) => {
    const { error } = await db.rpc('save_tracker_detail', { p_session: session, p_detail: detail as unknown as Json });
    if (error) throw error;
  };
  return withSignin(db, club, team, async (site, now) => {
    const DETAIL = 10;
    const [{ session: times }, entries] = await Promise.all([
      ask(site, now, queries.times, { id: outside }, z.object({ session: Times.nullable() })),
      every((offset) => ask(site, now, queries.detail, { id: outside, limit: DETAIL, offset }, z.object({ session: z.object({ sessionParticipations: z.array(Detail).nullable() }).nullable() })).then(({ session: found }) => found?.sessionParticipations ?? []), 90, DETAIL),
    ]);
    if (!times) { await save({ state: 'none', done: true }); return { looked: true, waiting: 0 }; }
    const played = (times.matchSessionPeriods ?? []).filter((period) => period.contributeToTotals).map((period) => ({ from: Date.parse(period.startTime), to: Date.parse(period.endTime) })).filter(({ from, to }) => to > from).sort((a, b) => a.from - b.from).slice(0, 6);
    const ends = times.endTime ? Date.parse(times.endTime) : Date.parse(times.startTime);
    const halves = played.length ? played : [{ from: Date.parse(times.startTime), to: ends }].filter(({ from, to }) => to > from);
    const spells = spellsOf(halves);
    const found = people.flatMap((person) => { const entry = entries.find((one) => one.athlete.id === person.athlete); return entry ? [{ ...person, entry }] : []; });
    const rows = found.map(({ player, entry }) => { const measures = entry.match ?? entry.training; return { player, minutes: entry.matchMinutesPlayed || null, bands: measures ? bandsFrom(measures.distanceMAtKph) : null, pace: measures ? paceFrom(measures.distanceMOverTime, spells) : null }; });
    const first = { people: rows, spells: spells.map(({ part, from, to }) => ({ part, minutes: round((to - from) / 60_000) })) };
    // Heat maps are of matches: training has no halves, and no one way to attack.
    const allowed = wanted && match && played.length > 0 ? found.filter((person) => person.position) : [];
    const ground = times.pitchCoordinateSet ? groundFrom(times.pitchCoordinateSet) : null;
    if (allowed.length === 0 || !ground) { await save({ ...first, state: allowed.length > 0 ? 'no_pitch' : 'none', done: true }); return { looked: true, waiting: 0 }; }
    const files = await several(allowed, 5, async ({ player, entry }) => ({ player, ...(await ask(site, now, positions, { id: entry.id }, Export)).requestRawDataExport }));
    const waiting = files.filter((file) => file.status === 'PROCESSING').length;
    if (waiting > 0 && Date.now() - ends < GIVE_UP) { await save({ ...first, state: 'waiting', done: false }); return { looked: true, waiting }; }
    const tracks: { player: string; track: Track }[] = [];
    await several(files.filter((file) => file.status === 'READY' && file.downloadUrl), 3, async ({ player, downloadUrl }) => {
      try {
        tracks.push({ player, track: await readTrack(site.base === DEMO ? demoFile(downloadUrl!) : download(downloadUrl!), ground, played) });
      } catch (error) {
        // One player's file never costs the others theirs. Which player is left out of the log.
        console.warn('[playerdata] positions left out', error instanceof Error ? error.message : 'unknown');
      }
    });
    const sums = sumUp(tracks, ground, played.length);
    await save({ ...first, ...sums, state: sums.ground.length > 0 ? 'here' : 'none', done: true });
    return { looked: true, waiting: 0 };
  });
}
