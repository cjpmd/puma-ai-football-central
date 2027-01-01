import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { Answer } from "@/lib/playerdata";
import { canConnect, checkTeam, finishSignIn, outsideClubs, signInAddress } from "@/lib/playerdata.server";

export const Route = createFileRoute("/api/public/playerdata")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "askPlayerData",
        summary: "A club's PlayerData account: whether the site can connect that club's, signing in, the teams there, and looking for a team's new sessions",
        // One plain object, because the phone's generated client can't describe a choice of shapes.
        input: z.object({
          action: z.enum(["ready", "signIn", "finish", "clubs", "check"]),
          club: z.uuid().optional(),
          team: z.uuid().optional(),
          code: z.string().min(1).max(2000).optional(),
          state: z.string().min(1).max(4000).optional(),
          pressed: z.boolean().default(false),
        }),
        output: Answer,
        handler: async ({ input, supabase, userId, request }) => {
          const site = (process.env["LOVABLE_SITE_URL"] ?? new URL(request.url).origin).replace(/\/+$/, "");
          const { action, club, team, code, state, pressed } = input;
          if (action === "ready" && club) return { ready: canConnect(club) };
          if (action === "signIn" && club) return { address: await signInAddress(supabase, userId, club, site) };
          if (action === "finish" && code && state) return { club: await finishSignIn(supabase, userId, code, state, site) };
          if (action === "clubs" && club) return { clubs: await outsideClubs(supabase, club) };
          if (action === "check" && team) return checkTeam(supabase, team, pressed);
          throw apiError(400, "Something is missing. Try again");
        },
      }),
    ),
  },
});
