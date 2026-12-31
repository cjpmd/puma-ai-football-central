import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';

import type { Database } from '@/integrations/supabase/types';

type Db = SupabaseClient<Database>;

/** One trip, as the database lets the person asking see it. The website and the phone operations both read this shape. */
const text = z.string().nullable();
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const itemKinds = ['travel', 'match', 'training', 'meal', 'stay', 'free', 'other'] as const;

export const TripDetails = z.object({
  treatmentOk: z.boolean().nullable(),
  contactOneName: text,
  contactOnePhone: text,
  contactTwoName: text,
  contactTwoPhone: text,
  medical: text,
  dietary: text,
  passportUntil: text,
});
export const TripItem = z.object({ id: z.string(), day: z.string(), startsAt: z.string(), endsAt: text, kind: z.enum(itemKinds), title: z.string(), place: text, detail: text });
export const TripPerson = z.object({
  playerId: z.string(),
  name: z.string(),
  squadNumber: z.number(),
  room: text,
  // Null until a parent replies.
  going: z.boolean().nullable(),
  repliedBy: text,
  repliedAt: text,
  // For trips abroad: whether the passport lasts past the last day. Null when no date was given.
  passportOk: z.boolean().nullable(),
  // Only for the staff who look after players, and only until they are cleared after the trip.
  details: TripDetails.nullable(),
});
export const TripCount = z.object({ id: z.string(), label: z.string(), at: z.string(), by: z.string(), present: z.number(), expected: z.number(), missing: z.array(z.string()) });
export const Trip = z.object({
  id: z.string(),
  teamId: z.string(),
  teamName: z.string(),
  name: z.string(),
  destination: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  abroad: z.boolean(),
  replyBy: text,
  stayName: text,
  stayAddress: text,
  stayPhone: text,
  officerName: text,
  officerPhone: text,
  homeContactName: text,
  homeContactPhone: text,
  kitList: text,
  info: text,
  status: z.enum(['draft', 'shared', 'cancelled']),
  runs: z.boolean(),
  cares: z.boolean(),
  items: z.array(TripItem),
  staff: z.array(z.object({ id: z.string(), name: z.string(), job: text, firstAider: z.boolean(), phone: text })),
  // The caller's own children, or the caller as a player.
  own: z.array(z.object({ playerId: z.string(), name: z.string(), room: text, going: z.boolean().nullable(), mayAnswer: z.boolean(), clearedAt: text, reply: TripDetails.nullable() })),
  // Null for families: they never see who else is going.
  people: z.array(TripPerson).nullable(),
  counts: z.array(TripCount).nullable(),
});
export type Trip = z.infer<typeof Trip>;
export type TripItem = z.infer<typeof TripItem>;
export type TripPerson = z.infer<typeof TripPerson>;
export type TripDetails = z.infer<typeof TripDetails>;

const short = (max: number) => z.string().trim().max(max).nullable();
export const TripPlan = z.object({
  name: z.string().trim().min(1).max(120),
  destination: z.string().trim().min(1).max(200),
  startsOn: day,
  endsOn: day,
  abroad: z.boolean(),
  replyBy: day.nullable(),
  stayName: short(200),
  stayAddress: short(400),
  stayPhone: short(40),
  officerName: short(120),
  officerPhone: short(40),
  homeContactName: short(120),
  homeContactPhone: short(40),
  kitList: short(3000),
  info: short(5000),
});
export type TripPlan = z.infer<typeof TripPlan>;

/** Everything staff can change on a trip that exists. */
export const TripChange = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('plan'), plan: TripPlan }),
  z.object({
    kind: z.literal('item'),
    // Null adds one.
    id: z.uuid().nullable(),
    item: z.object({ day, startsAt: clock, endsAt: clock.nullable(), kind: z.enum(itemKinds), title: z.string().trim().min(1).max(160), place: short(300), detail: short(1000) }),
  }),
  z.object({ kind: z.literal('removeItem'), id: z.uuid() }),
  z.object({ kind: z.literal('staff'), id: z.uuid().nullable(), staff: z.object({ name: z.string().trim().min(1).max(120), job: short(120), phone: short(40), firstAider: z.boolean() }) }),
  z.object({ kind: z.literal('removeStaff'), id: z.uuid() }),
  // The whole list. Taking a player off deletes their reply.
  z.object({ kind: z.literal('players'), playerIds: z.array(z.uuid()).max(200) }),
  z.object({ kind: z.literal('room'), playerId: z.uuid(), room: short(60) }),
  z.object({ kind: z.literal('status'), status: z.enum(['shared', 'cancelled']) }),
]);
export type TripChange = z.infer<typeof TripChange>;

export const TripReply = z.object({ playerId: z.uuid(), going: z.boolean(), details: TripDetails.nullable() });
export type TripReply = z.infer<typeof TripReply>;

function must<T>(answer: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (answer.error) throw answer.error;
  return answer.data as NonNullable<T>;
}
/** An update the rules quietly dropped comes back with no row. */
function changed(answer: { data: unknown[] | null; error: { message: string } | null }): void {
  if (must(answer).length === 0) throw new Error('not_allowed');
}

/** Each trip with the person's own players on it, whether or not they also run the team. */
export async function loadTrips(supabase: Db) {
  const [trips, players] = await Promise.all([supabase.rpc('list_trips'), supabase.rpc('my_trip_players')]);
  const own = must(players);
  return must(trips).map((trip) => ({ ...trip, own: own.filter((player) => player.trip_id === trip.id) }));
}
export type TripRow = Awaited<ReturnType<typeof loadTrips>>[number];

type Listed = Pick<TripRow, 'team_id' | 'starts_on' | 'ends_on' | 'status' | 'runs' | 'own'>;
/** The person's own players who still need a reply, on a trip that is shared and not over. */
export const owedOn = (trip: Listed, today: string) =>
  trip.status === 'shared' && trip.ends_on >= today ? trip.own.filter((player) => player.going === null && player.may_answer) : [];
export const onDay = (trip: Listed, day: string) => trip.starts_on <= day && trip.ends_on >= day;
/**
 * The trips a calendar shows, soonest first: nothing called off, and a draft only to those planning it. teams is what the calendar
 * is about, or null for everything. known is every team the person has: a child called up to another side has their trip on every calendar.
 */
export const inCalendar = <T extends Listed>(trips: T[], teams: string[] | null, known: string[] = []): T[] =>
  trips
    .filter((trip) => trip.status !== 'cancelled' && (trip.status !== 'draft' || trip.runs))
    .filter((trip) => !teams || teams.includes(trip.team_id) || (trip.own.length > 0 && !known.includes(trip.team_id)))
    .sort((a, b) => a.starts_on.localeCompare(b.starts_on));
/** Teams the person can plan for. The club's name tells two sides called the same apart. */
export async function loadTripTeams(supabase: Db): Promise<{ id: string; name: string; club: string }[]> {
  return must(await supabase.rpc('trip_teams')).map((team) => ({ id: team.team_id, name: team.team_name, club: (team.club_name as string | null) ?? '' }));
}
/** Who can be chosen for a trip: the team's own players, and anyone called up to it from another squad of the academy. */
export async function loadTripSquad(supabase: Db, teamId: string, tripId: string): Promise<{ playerId: string; name: string }[]> {
  return must(await supabase.rpc('trip_squad', { p_team: teamId, p_trip: tripId })).map((player) => ({ playerId: player.player_id, name: player.player_name }));
}

export async function loadTrip(supabase: Db, id: string): Promise<Trip> {
  return Trip.parse(must(await supabase.rpc('open_trip', { p_trip: id })));
}

const planRow = (plan: TripPlan) => ({
  name: plan.name,
  destination: plan.destination,
  starts_on: plan.startsOn,
  ends_on: plan.endsOn,
  abroad: plan.abroad,
  reply_by: plan.replyBy,
  stay_name: plan.stayName || null,
  stay_address: plan.stayAddress || null,
  stay_phone: plan.stayPhone || null,
  officer_name: plan.officerName || null,
  officer_phone: plan.officerPhone || null,
  home_contact_name: plan.homeContactName || null,
  home_contact_phone: plan.homeContactPhone || null,
  kit_list: plan.kitList || null,
  info: plan.info || null,
});

export async function createTrip(supabase: Db, teamId: string, plan: TripPlan): Promise<string> {
  return must(await supabase.from('team_trips').insert({ team_id: teamId, ...planRow(plan) }).select('id').single()).id;
}

export async function changeTrip(supabase: Db, tripId: string, change: TripChange): Promise<void> {
  switch (change.kind) {
    case 'plan':
      return changed(await supabase.from('team_trips').update(planRow(change.plan)).eq('id', tripId).select('id'));
    case 'status':
      return changed(await supabase.from('team_trips').update({ status: change.status }).eq('id', tripId).select('id'));
    case 'item': {
      const { day: on, startsAt, endsAt, kind, title, place, detail } = change.item;
      const row = { day: on, starts_at: startsAt, ends_at: endsAt, kind, title, place: place || null, detail: detail || null };
      return changed(
        change.id
          ? await supabase.from('team_trip_items').update(row).eq('id', change.id).eq('trip_id', tripId).select('id')
          : await supabase.from('team_trip_items').insert({ trip_id: tripId, ...row }).select('id'),
      );
    }
    case 'removeItem':
      return changed(await supabase.from('team_trip_items').delete().eq('id', change.id).eq('trip_id', tripId).select('id'));
    case 'staff': {
      const row = { name: change.staff.name, job: change.staff.job || null, phone: change.staff.phone || null, first_aider: change.staff.firstAider };
      return changed(
        change.id
          ? await supabase.from('team_trip_staff').update(row).eq('id', change.id).eq('trip_id', tripId).select('id')
          : await supabase.from('team_trip_staff').insert({ trip_id: tripId, ...row }).select('id'),
      );
    }
    case 'removeStaff':
      return changed(await supabase.from('team_trip_staff').delete().eq('id', change.id).eq('trip_id', tripId).select('id'));
    case 'players': {
      const now = must(await supabase.from('team_trip_players').select('player_id').eq('trip_id', tripId)).map((row) => row.player_id);
      const add = change.playerIds.filter((id) => !now.includes(id));
      const drop = now.filter((id) => !change.playerIds.includes(id));
      if (add.length) changed(await supabase.from('team_trip_players').insert(add.map((player_id) => ({ trip_id: tripId, player_id }))).select('player_id'));
      if (drop.length) changed(await supabase.from('team_trip_players').delete().eq('trip_id', tripId).in('player_id', drop).select('player_id'));
      return;
    }
    case 'room':
      return changed(await supabase.from('team_trip_players').update({ room: change.room || null }).eq('trip_id', tripId).eq('player_id', change.playerId).select('player_id'));
  }
}

export async function answerTrip(supabase: Db, tripId: string, { playerId, going, details }: TripReply): Promise<void> {
  const answer = await supabase.rpc('answer_trip', {
    p_trip: tripId,
    p_player: playerId,
    p_going: going,
    ...(going && details
      ? {
          ...(details.treatmentOk !== null ? { p_treatment_ok: details.treatmentOk } : {}),
          p_contact_one_name: details.contactOneName ?? '',
          p_contact_one_phone: details.contactOnePhone ?? '',
          p_contact_two_name: details.contactTwoName ?? '',
          p_contact_two_phone: details.contactTwoPhone ?? '',
          p_medical: details.medical ?? '',
          p_dietary: details.dietary ?? '',
          ...(details.passportUntil ? { p_passport_until: details.passportUntil } : {}),
        }
      : {}),
  });
  if (answer.error) throw answer.error;
}

export async function countHeads(supabase: Db, tripId: string, label: string, present: string[]): Promise<void> {
  must(await supabase.rpc('count_heads', { p_trip: tripId, p_label: label, p_present: present }));
}

export type TripAlert = 'shared' | 'changed' | 'cancelled' | 'reminder';
/** Alerts the trip's families. Returns how many phones and browsers took it, or null when it couldn't be sent. */
export async function alertFamilies(supabase: Db, tripId: string, tripAlert: TripAlert): Promise<number | null> {
  try {
    const sent = await supabase.functions.invoke('send-push-notification', { body: { tripId, tripAlert } });
    const count = (sent.data as { sent?: unknown } | null)?.sent;
    return sent.error || typeof count !== 'number' ? null : count;
  } catch {
    return null;
  }
}
export function alertWords(sent: number | null): string {
  if (sent === null) return "The alert didn't go. Tell families another way.";
  if (sent === 0) return 'No family has alerts switched on, so tell them another way.';
  return `Alert sent to ${sent} ${sent === 1 ? 'device' : 'devices'}.`;
}

export const kindWord: Record<TripItem['kind'], string> = { travel: 'Travel', match: 'Match', training: 'Training', meal: 'Meal', stay: 'Hotel', free: 'Free time', other: 'Other' };
export const clockTime = (time: string): string => time.slice(0, 5);

export const blankPlan = (day: string): TripPlan => ({
  name: '', destination: '', startsOn: day, endsOn: day, abroad: false, replyBy: null, stayName: null, stayAddress: null, stayPhone: null,
  officerName: null, officerPhone: null, homeContactName: null, homeContactPhone: null, kitList: null, info: null,
});
export const planOf = (trip: Trip): TripPlan => ({
  name: trip.name, destination: trip.destination, startsOn: trip.startsOn, endsOn: trip.endsOn, abroad: trip.abroad, replyBy: trip.replyBy,
  stayName: trip.stayName, stayAddress: trip.stayAddress, stayPhone: trip.stayPhone, officerName: trip.officerName, officerPhone: trip.officerPhone,
  homeContactName: trip.homeContactName, homeContactPhone: trip.homeContactPhone, kitList: trip.kitList, info: trip.info,
});
export const blankDetails: TripDetails = { treatmentOk: null, contactOneName: null, contactOnePhone: null, contactTwoName: null, contactTwoPhone: null, medical: null, dietary: null, passportUntil: null };

/** The trip's days in order, each with what is planned. */
export function tripDays(trip: Pick<Trip, 'startsOn' | 'endsOn' | 'items'>): { day: string; items: TripItem[] }[] {
  const days: { day: string; items: TripItem[] }[] = [];
  const at = new Date(`${trip.startsOn}T12:00:00Z`);
  for (let i = 0; i <= 31; i += 1) {
    const on = at.toISOString().slice(0, 10);
    if (on > trip.endsOn) break;
    days.push({ day: on, items: trip.items.filter((item) => item.day === on) });
    at.setUTCDate(at.getUTCDate() + 1);
  }
  return days;
}

/** What must be there before families can see it. The database insists on the two contacts as well. */
export const readyToShare = (trip: Trip): boolean => !!(trip.officerName && trip.officerPhone && trip.homeContactName && trip.homeContactPhone && trip.people?.length);

/** What still needs doing before a trip is safe to go, most important first. */
export function tripGaps(trip: Trip): string[] {
  const gaps: string[] = [];
  const people = trip.people ?? [];
  const going = people.filter((person) => person.going === true);
  if (!trip.officerName || !trip.officerPhone) gaps.push('Name the wellbeing officer for this trip, with a phone number');
  if (!trip.homeContactName || !trip.homeContactPhone) gaps.push('Name someone at home to call, with a phone number');
  if (people.length === 0) gaps.push('Choose the players');
  if (trip.staff.length < 2) gaps.push('Add at least two members of staff');
  if (trip.staff.length > 0 && !trip.staff.some((person) => person.firstAider)) gaps.push('Nobody is marked as a first aider');
  const empty = tripDays(trip).filter((entry) => entry.items.length === 0).length;
  if (empty > 0) gaps.push(empty === 1 ? 'One day has nothing planned' : `${empty} days have nothing planned`);
  if (trip.endsOn > trip.startsOn) {
    if (!trip.stayName || !trip.stayPhone) gaps.push('Add where you are staying, with a phone number');
    const roomless = going.filter((person) => !person.room).length;
    if (roomless > 0) gaps.push(`${roomless} going without a room`);
  }
  const waiting = people.filter((person) => person.going === null).length;
  if (trip.status === 'shared' && waiting > 0) gaps.push(`${waiting} ${waiting === 1 ? 'family has' : 'families have'} not replied`);
  if (trip.abroad) {
    const bad = going.filter((person) => person.passportOk !== true).length;
    if (bad > 0) gaps.push(`${bad} going with no passport date, or one that runs out before you're home`);
  }
  return gaps;
}
