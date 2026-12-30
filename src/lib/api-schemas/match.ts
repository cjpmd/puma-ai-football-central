// Game Day and the match report, as the phone app sends and receives them. Installed builds depend on these shapes: add fields, never rename or remove.
import { z } from "zod/v4";

import { LineupLook } from "./phone";

const MatchPlayer = z.object({
  id: z.uuid(),
  name: z.string(),
  squadNumber: z.number(),
  position: z.string(),
  // Percentages of the pitch, 0,0 top left, the team's own goal at the bottom; the middle for someone on the bench.
  x: z.number().default(50),
  y: z.number().default(50),
  goalkeeper: z.boolean().default(false),
});

export const Match = z.object({
  eventId: z.uuid(),
  opponent: z.string(),
  date: z.string(),
  timer: z.object({ startedAt: z.string().nullable(), pausedElapsedSeconds: z.number(), running: z.boolean() }),
  serverTime: z.string(),
  // The shirts and the name on the boards the pitch is drawn with.
  look: LineupLook,
  teams: z.array(
    z.object({
      number: z.number(),
      label: z.string(),
      // Null until a score is recorded.
      scored: z.number().nullable(),
      conceded: z.number().nullable(),
      playerOfMatchId: z.uuid().nullable(),
      periods: z.array(
        z.object({
          number: z.number(),
          formation: z.string().nullable(),
          minutes: z.number().nullable(),
          captainId: z.string().nullable().default(null),
          starters: z.array(MatchPlayer),
          substitutes: z.array(MatchPlayer),
        }),
      ),
    }),
  ),
  squad: z.array(z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number() })),
  events: z.array(
    z.object({
      id: z.uuid(),
      // "goal", "assist", "save", "yellow_card", "red_card", "substitution", or a kind added later.
      type: z.string(),
      playerId: z.uuid(),
      playerName: z.string(),
      // For a substitution: who came on for the player above.
      playerOnId: z.string().nullable(),
      playerOnName: z.string().nullable(),
      minute: z.number().nullable(),
      period: z.number().nullable(),
      note: z.string().nullable(),
    }),
  ),
  coachNotes: z.string(),
  staffNotes: z.string(),
});
