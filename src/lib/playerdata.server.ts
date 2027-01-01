import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';

import type { Database, Json } from '@/integrations/supabase/types';
import { apiError } from '@/lib/api-route';
import type { RowProblem } from '@/lib/playerdata';
import { demoAnswer, isDemoClub } from '@/lib/playerdata-demo';

/**
 * Talks to PlayerData for a club, with a sign-in one of its own staff gave. https://playerdata.github.io/playerdatapy/
 * Reading only: PlayerData has no read-only sign-in, so nothing here may ever ask it to change anything (a test checks).
 * It asks for totals, names and times, and never for location, heart rate, birth dates or addresses.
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
export const queries = {
  clubs: 'query OriginClubs { currentPerson { staffRecords { archivedAt club { id name archived athletesCount } } } }',
  athletes: 'query OriginAthletes($club: ID!, $limit: Int!, $offset: Int!) { club(id: $club) { athletes(limit: $limit, offset: $offset) { id name } } }',
  sessions: 'query OriginSessions($club: ID!, $from: ISO8601DateTime!, $to: ISO8601DateTime!, $limit: Int!, $offset: Int!) { sessions(filter: { clubIdEq: $club, startTimeGteq: $from, endTimeLteq: $to }, limit: $limit, offset: $offset) { __typename id startTime endTime dataProcessing sessionParticipationsCount ... on MatchSession { opponent } } }',
  session: `query OriginSession($id: ID!, $limit: Int!, $offset: Int!) { session(id: $id) { id sessionParticipations(limit: $limit, offset: $offset) { id athlete { id name } warnings diagnosticWarnings { errorType }
    ... on TrainingSessionParticipation { training: athleteMetricSet { totalDistanceM highSpeedRunDistanceM totalSprintDistanceM sprintEvents maxSpeedKph } }
    ... on MatchSessionParticipation { match: metricSet { totalDistanceM highSpeedRunDistanceM totalSprintDistanceM sprintEvents maxSpeedKph } } } } }`,
} as const;

const Athlete = z.object({ id: z.string(), name: z.string() });
const Metrics = z.object({ totalDistanceM: z.number().nullable(), highSpeedRunDistanceM: z.number().nullable(), totalSprintDistanceM: z.number().nullable(), sprintEvents: z.number().nullable(), maxSpeedKph: z.number().nullable() });
const Participation = z.object({ athlete: Athlete, warnings: z.array(z.string()), diagnosticWarnings: z.array(z.object({ errorType: z.string() })), training: Metrics.nullish(), match: Metrics.nullish() });
const Header = z.object({ __typename: z.string(), id: z.string(), startTime: z.string(), endTime: z.string().nullable(), dataProcessing: z.boolean(), sessionParticipationsCount: z.number(), opponent: z.string().nullish() });
type Header = z.infer<typeof Header>;

async function every<T>(read: (offset: number) => Promise<T[]>, most: number): Promise<T[]> {
  const all: T[] = [];
  while (all.length < most) {
    const next = await read(all.length);
    all.push(...next);
    if (next.length < PAGE) break;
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
