import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';

import type { Database, Json } from '@/integrations/supabase/types';
import { mediaProblem, type TeamMedia } from '@/lib/media';
import { suggestPlayer } from '@/lib/tracker-file';

/** A club's own PlayerData account. What PlayerData itself is asked goes through `playerdata.server.ts`; everything here is Origin's side. */
type Db = SupabaseClient<Database>;

/** The club of invented players on the live site. Its PlayerData is made up too: see `playerdata-demo.ts`. */
export const DEMO_CLUB = 'de300000-0000-4000-8000-000000000001';
/** Whether a club, team or player belongs to the demo: all of their ids begin alike. */
export const isDemo = (id: string): boolean => id.startsWith('de300000-0000-4000-8000-');
export const DEMO_NOTE = "This is the demo club. Its PlayerData account is made up, and so is every number.";

const Signin = z.object({ person: z.string(), name: z.string(), place: z.enum(['first', 'backup']), mine: z.boolean(), signedInAt: z.string().nullable(), expiresAt: z.string(), state: z.enum(['asked', 'expired', 'working', 'stopped', 'left']) });
export const Connection = z.object({
  club: z.string(),
  runs: z.boolean(),
  signs: z.boolean(),
  me: z.string(),
  numbersOn: z.boolean(),
  signed: z.object({ by: z.string().nullable(), on: z.string() }).nullable(),
  connection: z.object({ since: z.string(), startsOn: z.string(), agreedBy: z.string(), checkedAt: z.string().nullable() }).nullable(),
  signins: z.array(Signin),
  links: z.array(z.object({ id: z.string(), name: z.string(), team: z.string() })),
  teams: z.array(z.object({ id: z.string(), name: z.string(), seasonStart: z.string().nullable(), matched: z.number(), toMatch: z.number() })),
  staff: z.array(z.object({ id: z.string(), name: z.string() })),
  log: z.array(z.object({ what: z.enum(['connected', 'asked', 'signed_in', 'stopped', 'linked', 'ended_kept', 'ended_deleted']), by: z.string(), at: z.string() })),
});
export type Connection = z.infer<typeof Connection>;
export type Signin = Connection['signins'][number];

export const rowProblems = ['permission', 'nothing', 'off', 'not_worn', 'battery', 'uploading', 'odd'] as const;
export type RowProblem = (typeof rowProblems)[number];
const Row = z.object({ player: z.string(), problem: z.enum(rowProblems).nullable(), distance: z.number().nullable(), highSpeed: z.number().nullable(), sprintDistance: z.number().nullable(), sprints: z.number().nullable(), topSpeed: z.number().nullable() });
export const Inbox = z.object({
  linked: z.boolean(),
  working: z.boolean(),
  checkedAt: z.string().nullable(),
  people: z.array(z.object({ id: z.string(), name: z.string(), player: z.string().nullable(), checked: z.boolean() })),
  sessions: z.array(z.object({ id: z.string(), title: z.string(), match: z.boolean(), startsAt: z.string(), endsAt: z.string().nullable(), day: z.string(), unmatched: z.number(), rows: z.array(Row) })),
});
export type Inbox = z.infer<typeof Inbox>;
export type WaitingSession = Inbox['sessions'][number];

/** These database functions take nothing for some values, which the generated types leave out. */
const orNothing = <T>(value: T | null): T => value as T;
function must<T>(answer: { data: T; error: { message: string } | null }): T {
  if (answer.error) throw answer.error.message.includes('not_allowed') ? new Error('not_allowed') : mediaProblem(answer.error);
  return answer.data;
}
export const loadConnection = async (db: Db, club: string): Promise<Connection> => Connection.parse(must(await db.rpc('open_tracker_connection', { p_club: club })));
export const loadMySignins = async (db: Db): Promise<{ id: string; name: string; waiting: boolean }[]> => must(await db.rpc('my_tracker_signins'))!.map((row) => ({ id: row.club_id, name: row.club_name, waiting: row.waiting }));
export const askSignins = async (db: Db, club: string, first: string, backup: string): Promise<void> => void must(await db.rpc('ask_tracker_signins', { p_club: club, p_agrees: true, p_first: first, p_backup: orNothing(backup || null) }));
export const saveLinks = async (db: Db, club: string, startsOn: string, links: Connection['links']): Promise<void> => void must(await db.rpc('save_tracker_links', { p_club: club, p_starts_on: startsOn, p_links: links as unknown as Json }));
export const endConnection = async (db: Db, club: string, remove: boolean): Promise<void> => void must(await db.rpc('end_tracker_connection', { p_club: club, p_delete: remove }));
export const loadInbox = async (db: Db, team: string): Promise<Inbox> => Inbox.parse(must(await db.rpc('open_tracker_inbox', { p_team: team })));
export const savePeople = async (db: Db, team: string, people: { id: string; player: string | null }[]): Promise<void> => void must(await db.rpc('save_tracker_people', { p_team: team, p_people: people as unknown as Json }));
export const keepWaiting = async (db: Db, id: string, event: string | null, label: string): Promise<string> => must(await db.rpc('keep_tracker_session', { p_session: id, p_event: orNothing(event), p_label: label })) ?? '';
export const leaveWaiting = async (db: Db, id: string): Promise<void> => void must(await db.rpc('leave_tracker_session', { p_session: id }));

/** What only the server can do, because it holds the key to PlayerData. Throws words that can be shown as they are. */
export const Answer = z.object({
  ready: z.boolean().optional(),
  address: z.string().optional(),
  club: z.string().optional(),
  clubs: z.array(z.object({ id: z.string(), name: z.string(), players: z.number() })).optional(),
  arrived: z.number().optional(),
  more: z.boolean().optional(),
});
export type Ask = { action: 'ready'; club: string } | { action: 'signIn'; club: string } | { action: 'finish'; code: string; state: string } | { action: 'clubs'; club: string } | { action: 'check'; team: string; pressed: boolean };
export async function askPlayerData(db: Db, ask: Ask): Promise<z.infer<typeof Answer>> {
  const { data } = await db.auth.getSession();
  const answer = await fetch('/api/public/playerdata', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` }, body: JSON.stringify(ask) });
  const body: unknown = await answer.json().catch(() => null);
  const read = Answer.safeParse(body);
  if (answer.ok && read.success) return read.data;
  const said = (body as { error?: unknown } | null)?.error;
  throw new Error(`said: ${(answer.status < 500 && typeof said === 'string' ? said : "PlayerData couldn't be reached. Try again in a few minutes").replace(/\.$/, '')}.`);
}

/** What is wrong with one player's vest, said the same way everywhere. `name` is the player as staff know them. */
export const problemWords: Record<RowProblem, (name: string) => string> = {
  permission: (name) => `${name} has no permission for a tracker, so none of their numbers are kept`,
  nothing: (name) => `${name}'s vest recorded nothing`,
  off: (name) => `${name}'s tracker was switched off`,
  not_worn: (name) => `PlayerData says ${name}'s tracker wasn't worn`,
  battery: (name) => `${name}'s tracker ran out of battery`,
  uploading: (name) => `${name}'s tracker hasn't uploaded yet`,
  odd: (name) => `${name}'s numbers can't be right, so they're left out`,
};
export const logWords: Record<Connection['log'][number]['what'], (by: string) => string> = {
  connected: (by) => `${by} agreed for the club and chose who signs in`,
  asked: (by) => `${by} asked for a sign-in again, or changed who signs in`,
  signed_in: (by) => `${by} signed in to PlayerData`,
  stopped: (by) => `${by}'s sign-in stopped working`,
  linked: (by) => `${by} chose which teams to link`,
  ended_kept: (by) => `${by} disconnected PlayerData and kept the numbers`,
  ended_deleted: (by) => `${by} disconnected PlayerData and deleted its numbers`,
};
export const signinWords: Record<Signin['state'], string> = { asked: 'Waiting for them to sign in', expired: 'Not signed in within 7 days', working: 'Signed in', stopped: 'Stopped working', left: 'No longer works for the club' };

/** Each of PlayerData's names with staff's match, or a first guess. A guess is only ever the one player with that whole name, and a player is never offered twice. */
export function firstMatches(people: Inbox['people'], players: TeamMedia['players']): { id: string; name: string; player: string; why: 'matched' | 'same' | 'shared' | 'nobody' }[] {
  const taken = new Set(people.flatMap((person) => (person.checked && person.player ? [person.player] : [])));
  const guesses = people.map((person) => (person.checked ? null : suggestPlayer(person.name, players.filter((player) => !taken.has(player.id)), [])));
  return people.map((person, at) => {
    if (person.checked) return { id: person.id, name: person.name, player: person.player ?? 'out', why: 'matched' };
    const guess = guesses[at];
    if (!guess) return { id: person.id, name: person.name, player: '', why: 'nobody' };
    // Two of PlayerData's athletes with one name: staff say which is which.
    return guesses.filter((other) => other?.id === guess.id).length > 1 ? { id: person.id, name: person.name, player: '', why: 'shared' } : { id: person.id, name: person.name, player: guess.id, why: 'same' };
  });
}
/** The only thing on the calendar that day, or the only match if it was a match. Otherwise staff choose. */
export function eventFor(session: Pick<WaitingSession, 'day' | 'match'>, events: TeamMedia['events']): string {
  const same = events.filter((event) => event.day === session.day && event.match === session.match);
  return same.length === 1 ? same[0]!.id : '';
}
