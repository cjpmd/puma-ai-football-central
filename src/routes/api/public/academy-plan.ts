import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const Plan = z.object({
  academyId: z.string(),
  academyName: z.string(),
  teamName: z.string(),
  concernsOpen: z.boolean(),
  isParent: z.boolean(),
  goals: z.array(z.object({ id: z.string(), title: z.string(), corner: z.string(), status: z.string() })),
  notes: z.array(z.object({ id: z.string(), body: z.string(), author: z.string(), at: z.string() })),
  // Training changed for now, and the last day it applies.
  change: z.object({ what: z.string(), until: z.string() }).nullable(),
  nextReview: z
    .object({ id: z.string(), dueOn: z.string(), time: z.string().nullable(), place: z.string().nullable(), withParent: z.boolean(), coming: z.boolean(), myWords: z.string().nullable() })
    .nullable(),
  reviews: z.array(z.object({ id: z.string(), on: z.string(), agreed: z.string(), coach: z.string(), parentSigned: z.boolean() })),
});

export const Route = createFileRoute("/api/public/academy-plan")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAcademyPlan",
        summary: "A player's academy plan for the player and their family: goals, notes shared with them, changed training, and reviews. Null when the player isn't in an academy squad",
        input: z.object({ playerId: z.uuid() }),
        output: z.object({ plan: Plan.nullable() }),
        handler: async ({ input, supabase }) => {
          // The database answers only the player and people linked to them.
          const found = await supabase.rpc("academy_family_plan", { p_player: input.playerId });
          if (found.error?.code === "42501") throw apiError(403, "This plan is only shared with the player and their family");
          if (found.error) throw found.error;
          return { plan: found.data === null ? null : Plan.parse(found.data) };
        },
      }),
      apiPost({
        name: "changeAcademyPlan",
        summary: "What the player or a parent can do on an academy plan: send words before a review, say a parent is coming, sign a review, or log how hard a session was",
        input: z.object({
          playerId: z.uuid(),
          change: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("words"), reviewId: z.uuid(), body: z.string().trim().min(1).max(2000) }),
            z.object({ kind: z.literal("coming"), reviewId: z.uuid(), coming: z.boolean() }),
            z.object({ kind: z.literal("sign"), reviewId: z.uuid() }),
            z.object({ kind: z.literal("session"), day, effort: z.number().int().min(1).max(10), minutes: z.number().int().min(1).max(300) }),
          ]),
        }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const change = input.change;
          const saved =
            change.kind === "words"
              ? await supabase.rpc("save_review_voice", { p_review: change.reviewId, p_body: change.body })
              : change.kind === "coming"
                ? await supabase.rpc("answer_review_invite", { p_review: change.reviewId, p_coming: change.coming })
                : change.kind === "sign"
                  ? await supabase.rpc("sign_review_as_parent", { p_review: change.reviewId })
                  : await supabase.from("training_load").insert({ player_id: input.playerId, session_date: change.day, rpe: change.effort, duration_minutes: change.minutes, load_au: change.effort * change.minutes });
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { saved: true };
        },
      }),
    ),
  },
});
