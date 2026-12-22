// Game Day and the match report, as the phone app sends and receives them. Installed builds depend on these shapes: add fields, never rename or remove.
import { z } from "zod/v4";

const MatchPlayer = z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), position: z.string() });

export const Match = z.object({
  eventId: z.uuid(),
  opponent: z.string(),
  date: z.string(),
  timer: z.object({ startedAt: z.string().nullable(), pausedElapsedSeconds: z.number(), running: z.boolean() }),
  serverTime: z.string(),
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
