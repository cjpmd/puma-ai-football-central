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
