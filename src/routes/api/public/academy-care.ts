import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { FamilyCare, talkTo } from "@/lib/academy/care";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const answer = z.number().int().min(1).max(5);

export const Route = createFileRoute("/api/public/academy-care")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAcademyCare",
        summary: "For an academy player and their family: recovery plans the physio shared, approved food guides, daily check-ins and clips on goals. Null when the player isn't in an academy squad",
        input: z.object({ playerId: z.uuid() }),
        output: z.object({ care: FamilyCare.nullable() }),
        handler: async ({ input, supabase }) => {
          const found = await supabase.rpc("academy_family_care", { p_player: input.playerId });
          if (found.error?.code === "42501") throw apiError(403, "This is only shared with the player and their family");
          if (found.error) throw found.error;
          return { care: found.data === null ? null : FamilyCare.parse(found.data) };
        },
      }),
      apiPost({
        name: "changeAcademyCare",
        summary: "What a player or parent sends back: how a day of recovery went, a daily check-in, or a parent's agreement to check-ins. Taking the agreement away deletes past check-ins",
        input: z.object({
          playerId: z.uuid(),
          change: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("recovery"), injuryId: z.uuid(), day, done: z.enum(["all", "some", "none"]), pain: z.number().int().min(0).max(10), note: z.string().trim().max(500) }),
            z.object({ kind: z.literal("checkin"), day, sleep: answer, energy: answer, body: answer, mood: answer, talkTo: z.enum(talkTo).nullable() }),
            z.object({ kind: z.literal("agree"), agree: z.boolean() }),
          ]),
        }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input: { playerId, change }, supabase }) => {
          const saved =
            change.kind === "recovery"
              ? await supabase.rpc("log_recovery_day", { p_injury: change.injuryId, p_day: change.day, p_done: change.done, p_pain: change.pain, p_note: change.note })
              : change.kind === "checkin"
                ? await supabase.rpc("save_checkin", { p_player: playerId, p_day: change.day, p_sleep: change.sleep, p_energy: change.energy, p_body: change.body, p_mood: change.mood, ...(change.talkTo ? { p_talk_to: change.talkTo } : {}) })
                : await supabase.rpc("agree_to_checkins", { p_player: playerId, p_agree: change.agree });
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { saved: true };
        },
      }),
    ),
  },
});
