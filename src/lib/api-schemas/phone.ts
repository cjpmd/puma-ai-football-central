// What the phone app sends and receives. Installed builds depend on these shapes: add fields, never rename or remove.
import { z } from "zod/v4";

export const Reply = z.object({
  // "staff" for the caller's own reply as staff, "player:<player id>" for a linked player's.
  key: z.string(),
  playerId: z.uuid().nullable(),
  // The linked player's first name; empty for the caller's own reply.
  name: z.string(),
  // true going, false not going, null no reply yet.
  going: z.boolean().nullable(),
});

export const ScoreLine = z.object({
  label: z.string().nullable(),
  scored: z.number(),
  conceded: z.number(),
});

export const Fixture = z.object({
  id: z.uuid(),
  teamId: z.uuid(),
  isMatch: z.boolean(),
  // "Fixture", "Friendly", "Training": the kind of event in words.
  typeLabel: z.string(),
  // What to call it: the opponent for a match, otherwise the event's title.
  title: z.string(),
  opponent: z.string().nullable(),
  // Local wall-clock values as the club entered them: "2026-05-05" and "18:00".
  date: z.string(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  meetTime: z.string().nullable(),
  home: z.boolean().nullable(),
  place: z.string().nullable(),
  kit: z.string().nullable(),
  notes: z.string().nullable(),
  replies: z.array(Reply),
  // Empty when there is no score yet or the team hides scores from the caller.
  scores: z.array(ScoreLine),
});

export const SquadReplies = z.object({ going: z.number(), out: z.number(), waiting: z.number() });

const LineupPlayer = z.object({ name: z.string(), squadNumber: z.number().nullable() });

// One team's selection for one period of an event, as the staff set it on the pitch.
export const LineupPeriod = z.object({
  number: z.number(),
  formation: z.string().nullable(),
  minutes: z.number().nullable(),
  captain: z.string().nullable(),
  // x and y are percentages of the pitch, 0,0 top left, the team's own goal at the bottom.
  starters: z.array(LineupPlayer.extend({ position: z.string(), x: z.number(), y: z.number(), captain: z.boolean() })),
  substitutes: z.array(LineupPlayer),
});

export const Lineup = z.object({ label: z.string(), periods: z.array(LineupPeriod) });

// One squad member's reply to an event, for the team's staff.
export const SquadAnswer = z.object({ name: z.string(), squadNumber: z.number(), going: z.boolean().nullable() });
