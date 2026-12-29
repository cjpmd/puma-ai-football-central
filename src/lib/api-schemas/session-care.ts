// A training session's warm-up and heading practice. The website and the phone both show it.
import { z } from "zod/v4";

import { warmUps } from "@/lib/session-care";

export const SessionCare = z.object({
  canEdit: z.boolean(),
  // Headers planned for each player; null when there is no heading practice.
  headers: z.number().nullable(),
  warmUp: z.enum(warmUps).nullable(),
  warmUpDone: z.boolean(),
  // What the team's own warm-up is, in the coach's words; the team reads it too.
  warmUpPlan: z.string().default(""),
  // The words from the last session that had its own warm-up, to use again. Staff only.
  lastWarmUpPlan: z.string().nullable().default(null),
  age: z.number().nullable(),
  // The association's limit for this age in words; null when the squad's age can't be told.
  limitWords: z.string().nullable(),
  // Whose limit it is. An installed app that doesn't know this says the Scottish FA.
  limitFrom: z.string().default("Scottish FA"),
  noHeading: z.boolean(),
  suggested: z.number().nullable(),
  day: z.string(),
  // This squad's other days with heading practice, and its matches, within a month.
  others: z.array(z.string()),
  matches: z.array(z.string()),
  // What goes against the limit as saved.
  advice: z.array(z.string()),
  every: z.enum(["week", "month"]),
  // Players who have heading practice with another of their teams in the same week or month.
  already: z.array(z.string()),
  warmUpWords: z.string(),
  // Of the squad's last ten sessions or fewer, how many had a warm-up ticked.
  warmUps: z.object({ done: z.number(), of: z.number() }),
});
export type SessionCare = z.infer<typeof SessionCare>;
