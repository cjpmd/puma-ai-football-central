import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { doAct, menu, showScreen } from "@/lib/academy/phone/index.server";
import { openPhone } from "@/lib/academy/phone/kit";
import { Answers, Done, Screen } from "@/lib/academy/phone/screen";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** The phone's own day, which can be one either side of the server's. */
function near(today: string): string {
  if (Math.abs(Date.parse(today) - Date.now()) > 2 * 86_400_000) throw apiError(400, "Check the date on your phone.");
  return today;
}

export const Route = createFileRoute("/api/public/academy-app")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAcademyScreen",
        summary: "One academy screen for staff, described for the phone to draw: its lists, forms and buttons. With no screen named, the academy home: what needs this person today and the areas they can open. `id` opens one player, review, injury, prospect, leaver or coach",
        input: z.object({ academyId: z.uuid(), today: day, screen: z.string().max(40).default("overview"), id: z.string().max(60).nullable().default(null), squad: z.string().max(60).default("") }),
        output: z.object({ academyName: z.string(), menu: z.array(z.object({ label: z.string(), areas: z.array(z.object({ area: z.string(), label: z.string() })) })), screen: Screen }),
        handler: async ({ input, supabase, userId }) => {
          const phone = await openPhone(supabase, userId, input.academyId, near(input.today), input.squad);
          if (!Object.values(phone.access).some(Boolean)) throw apiError(403, "You don't have a role in this academy.");
          return { academyName: phone.academy.name, menu: input.screen === "overview" ? menu(phone) : [], screen: await showScreen(phone, input.screen, input.id) };
        },
      }),
      apiPost({
        name: "doAcademyAction",
        summary: "Does something an academy screen offered, with its fixed values and the form's answers. Answers with a message, and sometimes words to read, words for a field, a table to share, or where to go next",
        input: z.object({ academyId: z.uuid(), today: day, action: z.string().max(60), answers: Answers }),
        output: Done,
        handler: async ({ input, supabase, userId }) => doAct(await openPhone(supabase, userId, input.academyId, near(input.today), ""), input.action, input.answers),
      }),
    ),
  },
});
