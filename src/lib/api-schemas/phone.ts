// What the phone app sends and receives. Installed builds depend on these shapes: add fields, never rename or remove.
import { z } from "zod/v4";

import { KIT_COLLARS, KIT_PATTERNS } from "@/lib/phone-rules";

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
  // Everything the staff wrote for families: the website's description and its notes, one after the other.
  notes: z.string().nullable(),
  replies: z.array(Reply),
  // Empty when there is no score yet or the team hides scores from the caller.
  scores: z.array(ScoreLine),
  // The squad's name when a child of the caller's is called up to it from their own.
  squad: z.string().nullable().default(null),
});

// A social or fundraising event: what it costs, where to pay, and how the money is going. Origin never takes the money.
export const Gathering = z.object({
  cost: z.string().trim().min(1).max(80).nullable(),
  link: z.string().max(500).regex(/^https:\/\/\S+$/).nullable(),
  raisingFor: z.string().trim().min(1).max(120).nullable(),
  target: z.number().positive().max(9_999_999).nullable(),
  raised: z.number().min(0).max(9_999_999).nullable(),
});

export const SquadReplies = z.object({ going: z.number(), out: z.number(), waiting: z.number() });

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

// One of a team's kits: the colour of each part, the shirt's pattern and its cut.
export const KitDesign = z.object({
  shirtColor: Hex,
  sleeveColor: Hex,
  stripeColor: Hex,
  shortsColor: Hex,
  socksColor: Hex,
  collarColor: Hex,
  pattern: z.enum(KIT_PATTERNS),
  numberColor: Hex,
  collarStyle: z.enum(KIT_COLLARS),
  longSleeves: z.boolean(),
});

// When to meet and when it starts. One line without a label for everyone, or a line for each team when they play at different times.
export const TeamTime = z.object({ label: z.string().nullable(), meetTime: z.string().nullable(), startTime: z.string().nullable() });

// What a line-up is drawn with: whose it is, how many play, and the shirts for the event.
export const LineupLook = z.object({ teamName: z.string(), gameFormat: z.string().nullable(), kit: KitDesign, keeperKit: KitDesign });

// The name is already in the form the team chose for line-ups (first name, surname, full name or initials).
const LineupPlayer = z.object({ name: z.string(), squadNumber: z.number().nullable(), goalkeeper: z.boolean().default(false) });

// One team's selection for one period of an event, as the staff set it on the pitch.
export const LineupPeriod = z.object({
  number: z.number(),
  formation: z.string().nullable(),
  minutes: z.number().nullable(),
  captain: z.string().nullable(),
  // x and y are percentages of the pitch, 0,0 top left, the team's own goal at the bottom.
  starters: z.array(LineupPlayer.extend({ position: z.string(), x: z.number(), y: z.number(), captain: z.boolean(), replaced: z.string().nullable().default(null) })),
  substitutes: z.array(LineupPlayer),
});

export const Lineup = z.object({ label: z.string(), periods: z.array(LineupPeriod) });

// One squad member's reply to an event, for the team's staff.
export const SquadAnswer = z.object({ name: z.string(), squadNumber: z.number(), going: z.boolean().nullable() });

// Something a member of staff says they have trained in, in the words to show.
export const QualificationLine = z.object({ id: z.uuid(), title: z.string(), detail: z.string(), when: z.string(), state: z.enum(["ok", "soon", "over"]) });
