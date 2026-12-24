import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { clipLink, FamilyGrowing, familyKinds, helpedWords } from "@/lib/academy/growing";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const Route = createFileRoute("/api/public/academy-growing")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAcademyGrowing",
        summary: "For an academy player and their family: time on the ball, exams, extra sessions, clip questions, fitness tests, steps and the current mind skill. Null when the player isn't in an academy squad",
        input: z.object({ playerId: z.uuid() }),
        output: z.object({ growing: FamilyGrowing.nullable() }),
        handler: async ({ input, supabase }) => {
          const found = await supabase.rpc("academy_family_growing", { p_player: input.playerId });
          if (found.error?.code === "42501") throw apiError(403, "This is only shared with the player and their family");
          if (found.error) throw found.error;
          if (found.data === null) return { growing: null };
          const growing = FamilyGrowing.parse(found.data);
          // The phone opens the link as it is, so it already starts at the right moment.
          return { growing: { ...growing, clips: growing.clips.map((clip) => ({ ...clip, url: clipLink(clip.url, clip.startsAt) })) } };
        },
      }),
      apiPost({
        name: "changeAcademyGrowing",
        summary: "What a player or parent adds: practice outside the club, exam dates, an answer about a clip, or how a mind skill went. They can take their own practice and exams away again",
        input: z.object({
          playerId: z.uuid(),
          change: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("practice"), day, where: z.enum(familyKinds), minutes: z.number().int().min(1).max(300), what: z.string().trim().max(120) }),
            z.object({ kind: z.literal("removePractice"), id: z.uuid() }),
            z.object({ kind: z.literal("exam"), what: z.string().trim().min(1).max(120), from: day, to: day }),
            z.object({ kind: z.literal("removeExam"), id: z.uuid() }),
            z.object({ kind: z.literal("answer"), clipId: z.uuid(), answer: z.string().trim().min(1).max(1000) }),
            z.object({ kind: z.literal("mind"), focusId: z.uuid(), day, helped: z.enum(helpedWords) }),
          ]),
        }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input: { playerId, change }, supabase }) => {
          const run = () => {
            switch (change.kind) {
              case "practice":
                return supabase.rpc("save_practice", { p_player: playerId, p_day: change.day, p_kind: change.where, p_minutes: change.minutes, p_what: change.what });
              case "removePractice":
                return supabase.rpc("remove_practice", { p_practice: change.id });
              case "exam":
                return supabase.rpc("save_exam", { p_player: playerId, p_what: change.what, p_from: change.from, p_to: change.to });
              case "removeExam":
                return supabase.rpc("remove_exam", { p_exam: change.id });
              case "answer":
                return supabase.rpc("answer_clip", { p_clip: change.clipId, p_answer: change.answer });
              case "mind":
                return supabase.rpc("log_mind_try", { p_focus: change.focusId, p_day: change.day, p_helped: change.helped });
            }
          };
          const saved = await run();
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { saved: true };
        },
      }),
    ),
  },
});
