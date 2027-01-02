import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';

import type { Database, Json } from '@/integrations/supabase/types';
import { nations, type Nation } from '@/lib/nations';
import { suppliers, type Measure, type Supplier } from '@/lib/tracker-file';

type Db = SupabaseClient<Database>;

const state = z.enum(['yes', 'no', 'waiting']);
export type PermissionState = z.infer<typeof state>;
export const permissionKinds = ['filming', 'tracker', 'position', 'outside', 'photos'] as const;
export type PermissionKind = (typeof permissionKinds)[number];

const nation = z.enum(nations).nullable();
const Video = z.object({ id: z.string(), kind: z.enum(['match', 'clip']), title: z.string(), url: z.string(), startsAt: z.number().nullable() });
const Numbers = z.object({ minutes: z.number().nullish(), distance: z.number().nullish(), highSpeed: z.number().nullish(), sprintDistance: z.number().nullish(), sprints: z.number().nullish(), topSpeed: z.number().nullish() });
export type Numbers = z.infer<typeof Numbers>;

const Sharing = z.object({ who: z.enum(['manager', 'coaches']), distance: z.boolean(), sprints: z.boolean(), speed: z.boolean(), clips: z.boolean(), fullMatches: z.boolean(), underEights: z.boolean(), positions: z.boolean().default(false) });
export type Sharing = z.infer<typeof Sharing>;
export const TeamMedia = z.object({
  videoOn: z.boolean(),
  numbersOn: z.boolean(),
  fullMatchesOk: z.boolean(),
  positionsOn: z.boolean().default(false),
  adds: z.boolean(),
  shares: z.boolean(),
  manages: z.boolean(),
  sharing: Sharing,
  players: z.array(z.object({ id: z.string(), name: z.string(), number: z.number().nullable(), filming: state, tracker: state, outside: state, mayTrack: z.boolean(), position: state.default('waiting') })),
  videos: z.array(Video.extend({ eventId: z.string().nullable(), told: z.boolean(), families: z.boolean(), needsCheck: z.boolean(), keepUntil: z.string(), addedBy: z.string() })),
  sessions: z.array(z.object({ id: z.string(), day: z.string(), label: z.string(), match: z.boolean().nullish(), event: z.string().nullish(), supplier: z.enum(suppliers), importedBy: z.string(), sharedAt: z.string().nullable(), rows: z.array(Numbers.extend({ player: z.string(), keeper: z.boolean().default(false) })) })),
  names: z.array(z.object({ supplier: z.string(), name: z.string(), player: z.string() })),
  events: z.array(z.object({ id: z.string(), title: z.string(), day: z.string(), match: z.boolean() })),
  opened: z.array(z.object({ name: z.string(), day: z.string() })).nullable(),
});
export type TeamMedia = z.infer<typeof TeamMedia>;
export type MatchVideo = TeamMedia['videos'][number];

export const FamilyMedia = z.array(z.object({
  player: z.string(),
  name: z.string(),
  team: z.string(),
  nation,
  self: z.boolean(),
  adult: z.boolean(),
  videoOn: z.boolean(),
  numbersOn: z.boolean(),
  permissions: z.array(z.object({ kind: z.enum(permissionKinds), state, mine: z.boolean().nullable(), at: z.string().nullable() })),
  videos: z.array(Video),
  numbers: z.array(Numbers.extend({ id: z.string(), day: z.string(), label: z.string(), match: z.boolean().nullish(), supplier: z.enum(suppliers) })),
}));
export type ChildMedia = z.infer<typeof FamilyMedia>[number];

export const ClubMedia = z.object({ nation, videoOn: z.boolean(), numbersOn: z.boolean(), fullMatchesOk: z.boolean(), positionsOn: z.boolean().default(false), signedOn: z.string().nullable(), signedBy: z.string().nullable() });
export type ClubMedia = z.infer<typeof ClubMedia>;

const PROBLEMS: Record<string, string> = {
  not_allowed: "You don't have access to do that.",
  adult_answers: 'This player is an adult, so only they can answer.',
  ask_the_child: 'Ask your child first, then tick the box.',
  signed_later: "The assessment can't be signed on a day to come.",
  club_media_signed: 'Record who signed the data protection assessment, and when, before switching this on.',
  video_off: 'The club has not switched video on yet.',
  numbers_off: 'The club has not switched tracker numbers on yet.',
  tell_other_team: 'Tell the other team first, then tick the box.',
  match_videos_url: 'Paste a full link that starts with https://',
  no_filming: "This player isn't to be filmed, so a clip can't be added.",
  wrong_day: 'Choose a day in the last year, no later than today.',
  no_rows: 'Match at least one player.',
  no_permission: "One of these players doesn't have permission to wear a tracker. Leave them out.",
  already_imported: 'That session is already in. Remove it first, or give this one another name.',
  club_must_agree: 'Tick the box to say the club agrees first.',
  two_people: 'Choose somebody to sign in, and a different person as backup.',
  not_club_staff: 'Choose somebody who works for the club.',
  not_connected: "The club isn't connected to PlayerData.",
  player_twice: 'One player is chosen twice.',
  tracker_numbers: "A number in the file can't be right. Check the columns and their units.",
};
/** The words staff and families see. `problemText` passes on anything that starts with "said: ". */
export function mediaProblem(error: { message: string }): Error {
  const known = Object.entries(PROBLEMS).find(([code]) => error.message.includes(code));
  return known ? new Error(`said: ${known[1]}`) : new Error(error.message);
}
/** These database functions take nothing for some values, which the generated types leave out. */
const orNothing = <T>(value: T | null): T => value as T;
function must<T>(answer: { data: T; error: { message: string } | null }): T {
  if (answer.error) throw answer.error.message.includes('not_allowed') ? new Error('not_allowed') : mediaProblem(answer.error);
  return answer.data;
}

export const loadMediaTeams = async (db: Db): Promise<{ id: string; name: string; club: string }[]> =>
  must(await db.rpc('media_teams'))!.map((team) => ({ id: team.team_id, name: team.team_name, club: (team.club_name as string | null) ?? '' }));
export const loadTeamMedia = async (db: Db, team: string): Promise<TeamMedia> => TeamMedia.parse(must(await db.rpc('open_team_media', { p_team: team })));
export const loadFamilyMedia = async (db: Db): Promise<ChildMedia[]> => FamilyMedia.parse(must(await db.rpc('my_family_media')));
export const loadClubMedia = async (db: Db, club: string): Promise<ClubMedia> => ClubMedia.parse(must(await db.rpc('open_club_media', { p_club: club })));

export async function saveClubMedia(db: Db, club: string, next: ClubMedia & { nation: Nation }): Promise<void> {
  must(await db.rpc('save_club_media', { p_club: club, p_nation: next.nation, p_video: next.videoOn, p_numbers: next.numbersOn, p_full_matches: next.fullMatchesOk, p_signed_on: orNothing(next.signedOn || null), p_signed_by: orNothing(next.signedBy), p_positions: next.positionsOn }));
}
export async function saveSharing(db: Db, team: string, next: Sharing): Promise<void> {
  must(await db.rpc('save_team_sharing', { p_team: team, p_who: next.who, p_distance: next.distance, p_sprints: next.sprints, p_speed: next.speed, p_clips: next.clips, p_full_matches: next.fullMatches, p_under_eights: next.underEights, p_positions: next.positions }));
}
export async function answerPermission(db: Db, player: string, kind: PermissionKind, agrees: boolean, childAsked: boolean): Promise<void> {
  must(await db.rpc('answer_permission', { p_player: player, p_kind: kind, p_agrees: agrees, p_child_asked: childAsked }));
}
export type VideoDraft = Pick<MatchVideo, 'eventId' | 'kind' | 'title' | 'url' | 'startsAt' | 'told' | 'families'>;
export async function saveVideo(db: Db, team: string, id: string | null, next: VideoDraft): Promise<void> {
  must(await db.rpc('save_match_video', { p_team: team, p_id: orNothing(id), p_event: orNothing(next.eventId), p_kind: next.kind, p_title: next.title, p_url: next.url.trim(), p_starts_at: orNothing(next.startsAt), p_told: next.told, p_families: next.families }));
}
export const keepVideo = async (db: Db, id: string): Promise<void> => void must(await db.rpc('keep_match_video', { p_id: id }));
export const removeVideo = async (db: Db, id: string): Promise<void> => void must(await db.rpc('remove_match_video', { p_id: id }));
export interface TrackerImport { event: string | null; day: string; label: string; supplier: Supplier; rows: ({ name: string; player: string } & Partial<Record<Measure, number>>)[] }
export async function importTracker(db: Db, team: string, file: TrackerImport): Promise<void> {
  must(await db.rpc('import_tracker', { p_team: team, p_event: orNothing(file.event), p_day: file.day, p_label: file.label, p_supplier: file.supplier, p_rows: file.rows as unknown as Json }));
}
export const shareSession = async (db: Db, id: string, share: boolean): Promise<void> => void must(await db.rpc('share_tracker', { p_session: id, p_share: share }));
export const removeSession = async (db: Db, id: string): Promise<void> => void must(await db.rpc('remove_tracker', { p_session: id }));

/** Minutes and seconds from "12:30", "1:02:03" or "750". Undefined when it can't be read, null when it is empty. */
export function readStart(text: string): number | null | undefined {
  const value = text.trim();
  if (!value) return null;
  if (!/^\d+(:[0-5]?\d){0,2}$/.test(value)) return undefined;
  return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}
export const startText = (seconds: number): string => {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`;
};

/**
 * Where a player usually lands: the middle half of their other sessions with the same supplier, once there are five.
 * It is only ever their own, and nothing is called good or bad.
 */
export function usualRange(value: number, others: readonly number[]): { from: number; to: number; words: 'about usual' | 'more than usual' | 'less than usual' } | null {
  if (others.length < 5) return null;
  const sorted = [...others].sort((a, b) => a - b);
  const at = (share: number) => { const spot = share * (sorted.length - 1); const low = Math.floor(spot); return sorted[low]! + (sorted[Math.min(low + 1, sorted.length - 1)]! - sorted[low]!) * (spot - low); };
  const [from, to] = [at(0.25), at(0.75)];
  return { from, to, words: value > to ? 'more than usual' : value < from ? 'less than usual' : 'about usual' };
}
export const kilometres = (metres: number): string => (metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`);

/** What each permission means, said the same way on the website and the phone. */
export const permissionWords: Record<PermissionKind, { title: string; detail: string; no: string }> = {
  filming: {
    title: 'Being filmed for coaching',
    detail: 'Matches and training may be filmed so coaches can help players learn. The film stays with the club and the families it chooses to share it with.',
    no: 'Coaches will see "don\'t film" and nothing else. Team videos your child could be in are hidden from families until staff have checked them.',
  },
  tracker: {
    title: 'Wearing a tracker',
    detail: "A small tracker in a vest or on a boot measures things like distance and sprints. Origin keeps the summary. Where your child was on the pitch isn't kept unless you say yes to heat maps too. It doesn't pick teams or predict injuries.",
    no: 'The numbers already held are deleted, and no more are added.',
  },
  position: {
    title: 'Heat maps',
    detail: "Shows which parts of the pitch your child played in, worked out from their tracker during a match. Origin keeps how long they spent in each part, never the route they took, and nothing from off the pitch. Coaches see it for the squad. You see your child's, if the team shares it.",
    no: 'The heat maps already held are deleted, and no more are made.',
  },
  outside: {
    title: 'Clips used outside the club',
    detail: 'On its website, on social media or sent to another club. Yes here only means the club may ask you each time.',
    no: 'The club will not ask.',
  },
  // Asked only on the joining form.
  photos: {
    title: 'Photos used by the club',
    detail: "Photos from matches, training and club days, on the club's website, on social media or in a programme.",
    no: 'Staff will see "no photos". Ask the club about any already published.',
  },
};

/** The numbers a family is shown, in order. */
export const familyMeasures: { measure: Measure; label: string; text: (value: number) => string }[] = [
  { measure: 'distance', label: 'Distance', text: kilometres },
  { measure: 'sprints', label: 'Sprints', text: String },
  { measure: 'sprintDistance', label: 'Sprint distance', text: kilometres },
  { measure: 'highSpeed', label: 'High-speed distance', text: kilometres },
  { measure: 'topSpeed', label: 'Top speed', text: (value) => `${value.toFixed(1)} km/h` },
];
/** Whether two sessions can be put side by side: one make of tracker, a match with a match, and long enough to mean something. */
export const SHORT = 30;
type Comparable = Pick<ChildMedia['numbers'][number], 'supplier' | 'match' | 'minutes'>;
export const comparable = (a: Comparable, b: Comparable): boolean => a.supplier === b.supplier && (a.match ?? null) === (b.match ?? null) && [a, b].every(({ minutes }) => typeof minutes !== 'number' || minutes >= SHORT);
/** One of a player's numbers beside their own other sessions with the same supplier. */
export const usualFor = (session: ChildMedia['numbers'][number], measure: Measure, all: ChildMedia['numbers']) => {
  const value = session[measure];
  return typeof value === 'number' ? usualRange(value, all.filter((other) => other.id !== session.id && comparable(other, session)).map((other) => other[measure]).filter((other): other is number => typeof other === 'number')) : null;
};
export const NUMBERS_NOTE = 'These show how much was done, not how well. A quiet number can come from the position played, the match or a shorter session. Trackers can be a little out.';
export const VIDEO_NOTE = "You may need to join the club's team on Veo or Hudl to watch. Other people's children are in these: please don't post or send them on.";
/** The permissions worth asking about: those the club uses, and any already answered. */
export const askedOf = (child: ChildMedia) => child.permissions.filter(({ kind, mine, state: now }) => (kind === 'tracker' || kind === 'position' ? child.numbersOn : child.videoOn) || mine !== null || now !== 'waiting');
/** Whether this person still has an answer to give. An adult's parent has none. */
export const owesAnswer = (child: ChildMedia): boolean => (child.self || !child.adult) && askedOf(child).some(({ mine }) => mine === null);
