import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { Answers, Done, Screen } from "@/lib/academy/phone/screen";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { mediaActs, mediaScreen, mediaWaiting } from "@/lib/media-phone";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** A refusal in words the person can act on. Anything unexpected is logged and answered plainly. */
function inWords(error: unknown): unknown {
  if (error && typeof error === "object" && "status" in error) return error;
  const words = problemText(error);
  if (words.startsWith("That wasn't saved")) return error;
  return apiError(words === problemText(new Error("not_allowed")) ? 403 : 400, words);
}

export const Route = createFileRoute("/api/public/media")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMediaScreen",
        summary: "One screen of Video and numbers, described for the phone to draw: a family's permission, video and tracker numbers, a team's, or a club's settings. `waiting` counts the questions the caller hasn't answered, and `show` says whether to offer the way in. With only `home` asked for as a check, `screen` is left out by setting `check`",
        input: z.object({ today: day, screen: z.string().max(40).default("home"), id: z.string().max(80).nullable().default(null), check: z.boolean().default(false) }),
        output: z.object({ show: z.boolean(), waiting: z.number(), screen: Screen.nullable() }),
        handler: async ({ input, supabase, userId }) => {
          const asking = { supabase, userId, today: input.today };
          if (input.check) return { ...(await mediaWaiting(asking)), screen: null };
          try {
            return { show: true, waiting: 0, screen: await mediaScreen(asking, input.screen, input.id) };
          } catch (error) {
            throw inWords(error);
          }
        },
      }),
      apiPost({
        name: "doMediaAction",
        summary: "Does something a Video and numbers screen offered, with its fixed values and the form's answers",
        input: z.object({ today: day, action: z.string().max(60), answers: Answers }),
        output: Done,
        handler: async ({ input, supabase, userId }) => {
          const found = Object.hasOwn(mediaActs, input.action) ? mediaActs[input.action] : undefined;
          if (!found) throw apiError(404, "This version of the app can't do that. Update it and try again.");
          const parsed = found.takes.safeParse(input.answers);
          if (!parsed.success) throw apiError(400, "Something is missing or too long. Check the form.");
          try {
            return { show: null, fill: null, go: null, table: null, ...(await found.run({ supabase, userId, today: input.today }, parsed.data)) };
          } catch (error) {
            throw inWords(error);
          }
        },
      }),
    ),
  },
});
