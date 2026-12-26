// Every player linked to one account, together. The website and the phone both show it.
import { z } from "zod/v4";

import { familyKinds } from "@/lib/academy/family";

import { Fixture } from "./phone";

const Player = z.object({
  id: z.uuid(),
  name: z.string(),
  teamId: z.uuid(),
  photoUrl: z.string().nullable(),
  // Null when their squad isn't in an academy.
  academy: z.string().nullable(),
  // Their academy couldn't be read just now, which is not the same as having none.
  academyFailed: z.boolean(),
  items: z.array(z.object({ kind: z.enum(familyKinds), title: z.string(), detail: z.string(), about: z.string().nullable(), waiting: z.boolean() })),
});

export const Family = z.object({
  teams: z.array(z.object({ id: z.uuid(), name: z.string() })),
  players: z.array(Player),
  upcoming: z.array(Fixture),
  recent: z.array(Fixture),
});
export type Family = z.infer<typeof Family>;
