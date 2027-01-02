import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { Answers, Done, Screen } from "@/lib/academy/phone/screen";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { doMedia, showMedia } from "@/lib/media-phone.server";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** The phone's own day, which can be one either side of the server's. */
function near(today: string): string {
  if (Math.abs(Date.parse(today) - Date.now()) > 2 * 86_400_000) throw apiError(400, "Check the date on your phone.");
  return today;
}

export const Route = createFileRoute("/api/public/media")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMediaScreen",
        summary: "One Video and numbers screen, described for the phone to draw. `home` is the way in, or the only child or team the caller has.",
        input: z.object({ today: day, screen: z.string().max(40).default("home"), id: z.string().max(160).nullable().default(null) }),
        output: z.object({ screen: Screen }),
        handler: async ({ input, supabase, userId }) => ({ screen: await showMedia({ supabase, userId, today: near(input.today) }, input.screen, input.id) }),
      }),
      apiPost({
        name: "doMediaAction",
        summary: "Does something a Video and numbers screen offered, with its fixed values and the form's answers",
        input: z.object({ today: day, action: z.string().max(60), answers: Answers }),
        output: Done,
        handler: async ({ input, supabase, userId }) => doMedia({ supabase, userId, today: near(input.today) }, input.action, input.answers),
      }),
    ),
  },
});
