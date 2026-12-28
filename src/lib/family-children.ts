/** Which of a family's player records are one child, and when one child is wanted in two places. Pure, so the rules are tested. */
export interface FamilyRecord {
  id: string;
  name: string;
  teamId: string;
  photoUrl: string | null;
}
export interface Joined {
  playerId: string;
  childId: string;
  shares: boolean;
  mayChange: boolean;
}
export interface FamilyChild {
  id: string;
  name: string;
  photoUrl: string | null;
  /** One for each team they play for. */
  playerIds: string[];
  shares: boolean;
  mayChange: boolean;
}

/** One entry a child, in the order their first record comes. Someone in one team is a child with one record. */
export function childrenOf(records: FamilyRecord[], joined: Joined[]): FamilyChild[] {
  const children = new Map<string, FamilyChild>();
  for (const record of records) {
    const link = joined.find((entry) => entry.playerId === record.id);
    const key = link?.childId ?? record.id;
    const known = children.get(key);
    if (known) {
      known.playerIds.push(record.id);
      known.photoUrl ??= record.photoUrl;
      known.mayChange &&= link?.mayChange ?? false;
      // Teams show names their own way. The fuller one says most.
      if (record.name.length > known.name.length) known.name = record.name;
    } else children.set(key, { id: key, name: record.name, photoUrl: record.photoUrl, playerIds: [record.id], shares: link?.shares ?? false, mayChange: link?.mayChange ?? false });
  }
  return [...children.values()];
}

interface Timed {
  id: string;
  /** Two squads can want one child, who is called up to the second. */
  teamId?: string;
  title: string;
  isMatch: boolean;
  date: string;
  startTime: string | null;
  endTime: string | null;
  replies: { playerId: string | null; going: boolean | null }[];
}
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** From the start to the end. With no end given, a match is taken as two hours and anything else as an hour and a half. */
function span(event: Timed): [number, number] | null {
  if (!event.startTime) return null;
  const from = minutes(event.startTime);
  const to = event.endTime ? minutes(event.endTime) : 0;
  return [from, to > from ? to : from + (event.isMatch ? 120 : 90)];
}

export interface Clash {
  eventId: string;
  childId: string;
  /** The other event, and when it starts. */
  otherId: string;
  other: string;
  at: string;
}
/** Two events of different teams that overlap for one child. An event they can't make is no longer in the way. */
export function clashesFor(children: FamilyChild[], events: Timed[]): Clash[] {
  const found: Clash[] = [];
  for (const child of children) {
    const theirs = events.filter((event) => event.replies.some((reply) => reply.playerId !== null && child.playerIds.includes(reply.playerId) && reply.going !== false));
    if (child.playerIds.length < 2 && new Set(theirs.map((event) => event.teamId)).size < 2) continue;
    for (const event of theirs) {
      const here = span(event);
      for (const other of theirs) {
        const there = span(other);
        if (other.id === event.id || other.date !== event.date || !here || !there || here[0] >= there[1] || there[0] >= here[1]) continue;
        found.push({ eventId: event.id, childId: child.id, otherId: other.id, other: other.isMatch ? `v ${other.title}` : other.title, at: other.startTime! });
      }
    }
  }
  return found;
}
