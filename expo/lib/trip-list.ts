/** Which trips stand among events, and which need this person's reply. Kept free of the phone so it can be tested. */
export interface TripLine {
  id: string;
  teamId: string;
  teamName: string;
  name: string;
  destination: string;
  startsOn: string;
  endsOn: string;
  status: string;
  runs: boolean;
  waiting: number;
  replyBy: string | null;
  own: { playerId: string; name: string; going: boolean | null; mayAnswer: boolean }[];
}

/** A list saved on the phone by an earlier version has no players in it. */
const ownOf = (trip: TripLine) => (trip.own as TripLine["own"] | undefined) ?? [];
const theirs = (chosen: readonly string[] | null, playerId: string) => !chosen || chosen.includes(playerId);

/** The person's own players who still need a reply, on a trip that is shared and not over. */
export const owedOn = (trip: TripLine, today: string, chosen: readonly string[] | null = null) =>
  trip.status === "shared" && trip.endsOn >= today ? ownOf(trip).filter((player) => player.going === null && player.mayAnswer && theirs(chosen, player.playerId)) : [];

/** Trips coming up that the family's own players are on, soonest first. */
export const familyTrips = (trips: readonly TripLine[], today: string, chosen: readonly string[] | null) =>
  bySoonest(trips.filter((trip) => trip.status === "shared" && trip.endsOn >= today && ownOf(trip).some((player) => theirs(chosen, player.playerId))));

/**
 * The trips one team's calendar shows, soonest first: nothing called off, and a draft only to those planning it. known is every team
 * the person has: a child called up to another side has their trip on every calendar.
 */
export const teamTrips = (trips: readonly TripLine[], teamId: string | null, known: readonly string[]) =>
  bySoonest(trips.filter((trip) => trip.status !== "cancelled" && (trip.status !== "draft" || trip.runs) && (trip.teamId === teamId || (ownOf(trip).length > 0 && !known.includes(trip.teamId)))));

const bySoonest = (trips: TripLine[]) => [...trips].sort((a, b) => a.startsOn.localeCompare(b.startsOn));

/** "Jude is going", "3 still to reply", or null when there is nothing to say. */
export function standing(trip: TripLine, today: string): string | null {
  if (trip.status === "draft") return "Not shared with families yet";
  const own = ownOf(trip)
    .filter((player) => player.going !== null)
    .map((player) => `${player.name} is ${player.going ? "going" : "not going"}`);
  const team = trip.runs && trip.waiting > 0 && trip.endsOn >= today ? `${trip.waiting} still to reply` : null;
  return [...own, team].filter(Boolean).join(" · ") || null;
}

/** Events and trips in one list by day. One already under way stands under today. */
export function together<E extends { date: string }>(events: readonly E[], trips: readonly TripLine[], today: string): ({ event: E; trip: null } | { event: null; trip: TripLine })[] {
  const lines = [
    ...trips.map((trip) => ({ day: trip.startsOn < today ? today : trip.startsOn, line: { event: null, trip } })),
    ...events.map((event) => ({ day: event.date, line: { event, trip: null } })),
  ];
  return lines.sort((a, b) => a.day.localeCompare(b.day)).map(({ line }) => line);
}
