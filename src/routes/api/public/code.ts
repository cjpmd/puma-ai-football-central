import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { findCode } from "@/lib/joining";

export const Route = createFileRoute("/api/public/code")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "findJoinCode",
        summary:
          "What any code opens, so the person can check it before joining: a team, or one player as their parent or as themselves",
        input: z.object({ code: z.string().trim().min(4).max(24) }),
        output: z.object({
          kind: z.enum(["team", "parent", "player"]),
          teamId: z.uuid(),
          teamName: z.string(),
          clubName: z.string().nullable(),
          // The player the code belongs to, in the form their team chose; null for a team's code.
          playerName: z.string().nullable(),
          expired: z.boolean(),
        }),
        handler: async ({ input, supabase }) => {
          const found = await findCode(supabase, input.code);
          if (!found) throw apiError(404, "No team or player has that code");
          return found;
        },
      }),
    ),
  },
});
