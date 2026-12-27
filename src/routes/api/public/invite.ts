import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { INVITE_ROLES, inviteLink, invitePerson, inviteProblem } from "@/lib/invitations";

export const Route = createFileRoute("/api/public/invite")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "invitePerson",
        summary: "Invites someone by email to a team's staff, a player's family or a club. Answers with the link, to pass on by hand, and whether the email went. Asking again renews the invitation that is open",
        input: z.object({
          role: z.enum(INVITE_ROLES),
          name: z.string().trim().min(1).max(120),
          email: z.string().trim().min(3).max(254),
          teamId: z.uuid().optional(),
          playerId: z.uuid().optional(),
          clubId: z.uuid().optional(),
        }),
        output: z.object({ link: z.string(), sent: z.boolean() }),
        handler: async ({ input, supabase, request }) => {
          try {
            const made = await invitePerson(supabase, input);
            return { link: inviteLink(process.env["LOVABLE_SITE_URL"] ?? new URL(request.url).origin, made.code), sent: made.sent };
          } catch (error) {
            const code = (error as { code?: string }).code;
            if (code === "42501" || code === "22023") throw apiError(code === "42501" ? 403 : 400, inviteProblem(error).replace(/\.$/, ""));
            throw error;
          }
        },
      }),
    ),
  },
});
