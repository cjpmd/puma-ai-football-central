import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { startTeam, TEAM_FORMATS } from "@/lib/joining";

export const Route = createFileRoute("/api/public/teams")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "createTeam",
        summary:
          "Starts a team with the caller as its manager, and gives it a join code to hand out",
        input: z.object({
          name: z.string().trim().min(1).max(100),
          ageGroup: z.string().trim().min(1).max(20),
          format: z.enum(TEAM_FORMATS),
        }),
        output: z.object({
          teamId: z.uuid(),
          // Null when no code could be made; staff can make one in the team's settings.
          joinCode: z.string().nullable(),
        }),
        handler: async ({ input, supabase }) => {
          try {
            return await startTeam(supabase, input);
          } catch (error) {
            if ((error as { code?: string }).code === "42501")
              throw apiError(403, "Your account can't start a team");
            throw error;
          }
        },
      }),
    ),
  },
});
