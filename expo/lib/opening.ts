import type { ShirtDesign } from "./shirt";

/** The three ways the app greets someone, in the order they take turns. */
export const OPENINGS = ["kickoff", "lights", "corner"] as const;
export type Opening = (typeof OPENINGS)[number];

/** Away this long, and the app greets someone when they come back: about once a day for someone who uses it daily. */
export const AWAY = 8 * 60 * 60 * 1000;

/** Whether the app has been left alone long enough. A clock that has gone backwards says nothing, so it stays quiet. */
export function beenAway(usedAt: number | null, now: number): boolean {
  return usedAt === null || now - usedAt >= AWAY;
}

/** The shirt hung under the lights: a team's own kit with someone's name on it. */
export interface HungShirt {
  design: ShirtDesign;
  name: string;
  number: number | null;
}

interface Who {
  name: string;
  /** A kit is missing where a team hasn't designed one, and in what an older build of the app saved. */
  teams: readonly { id: string; isStaff: boolean; kit?: ShirtDesign | null }[];
  players: readonly { id: string; name: string; squadNumber: number; teamId: string }[];
}
interface Match {
  teamId: string;
  isMatch: boolean;
  date: string;
  replies: readonly { playerId: string | null; going: boolean | null }[];
}

/** What goes on the shoulders: one word, as on a real shirt. An email address is not a name. */
export const shirtName = (name: string): string => (name.includes("@") ? "" : (name.trim().split(/\s+/)[0] ?? "").toUpperCase());

/** Whose shirt, and whether they play today. Someone who has said they can't make it isn't playing. */
export function shirtToHang(me: Who | null, matches: readonly Match[], today: string, turn: number, teamId: string | null): { shirt: HungShirt | null; playing: boolean } {
  if (!me) return { shirt: null, playing: false };
  const kitOf = (id: string) => me.teams.find((team) => team.id === id)?.kit ?? null;
  const todays = matches.filter((match) => match.isMatch && match.date === today);

  const players = me.players.flatMap((player) => {
    // One called up plays in the other squad's shirt, where the phone has it.
    const match = todays.find((one) => one.replies.some((reply) => reply.playerId === player.id && reply.going !== false));
    const design = (match && kitOf(match.teamId)) ?? kitOf(player.teamId);
    return design ? [{ playing: match !== undefined, shirt: { design, name: shirtName(player.name), number: player.squadNumber > 0 ? player.squadNumber : null } }] : [];
  });
  const staff = me.teams.flatMap((team) => {
    const playing = todays.some((match) => match.teamId === team.id && match.replies.every((reply) => reply.playerId !== null || reply.going !== false));
    return team.isStaff && team.kit && (playing || team.id === teamId) ? [{ playing, shirt: { design: team.kit, name: shirtName(me.name), number: null } }] : [];
  });

  const all = [...players, ...staff];
  const now = all.filter((one) => one.playing);
  // On a quiet day the children take turns, and a team's staff see their own only when they have no child in one.
  const from = now.length > 0 ? now : players.length > 0 ? players : staff;
  return { shirt: from[turn % Math.max(1, from.length)]?.shirt ?? null, playing: now.length > 0 };
}

/** Whose turn it is. Match day is for the shirt; without a kit to show, the other two take turns. */
export function nextOpening(last: Opening | null, shirt: HungShirt | null, playing: boolean): Opening {
  if (playing && shirt) return "lights";
  const next = last === null ? "kickoff" : OPENINGS[(OPENINGS.indexOf(last) + 1) % OPENINGS.length]!;
  return next === "lights" && !shirt ? "corner" : next;
}
