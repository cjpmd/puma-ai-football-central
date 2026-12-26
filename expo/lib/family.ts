/** How a family's screen is put together, kept free of the phone so it can be tested. */
interface Reply {
  playerId: string | null;
  going: boolean | null;
}
interface Event {
  teamId: string;
  replies: Reply[];
}

/** Events about one child, or everything when nobody is chosen. */
export const about = <T extends Event>(events: T[], childId: string | null): T[] => (childId ? events.filter((event) => event.replies.some((reply) => reply.playerId === childId)) : events);

/** Events still missing a reply, and the rest. With a child chosen, only their own reply counts. */
export function split<T extends Event>(events: T[], childId: string | null): { owed: T[]; settled: T[]; missing: number } {
  const open = (event: T) => event.replies.filter((reply) => reply.going === null && (!childId || reply.playerId === childId)).length;
  return { owed: events.filter((event) => open(event) > 0), settled: events.filter((event) => open(event) === 0), missing: events.reduce((sum, event) => sum + open(event), 0) };
}

/** "2 replies needed", said about everything that is waiting. */
export function waitingWords(replies: number, academy: number): string {
  const said = [replies > 0 ? `${replies} ${replies === 1 ? "reply" : "replies"}` : null, academy > 0 ? `${academy} academy ${academy === 1 ? "thing" : "things"}` : null].filter(Boolean);
  return said.length ? `${said.join(" and ")} waiting` : "Nothing is waiting for you";
}
