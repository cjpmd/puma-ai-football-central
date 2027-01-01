import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { joiningDb } from "@/lib/academy/db/joining";
import { leftOf } from "@/lib/academy/joining";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { findCode, JoinError, joinWithCode } from "@/lib/joining";

const Code = z.string().trim().min(4).max(24);

const REFUSED = {
  code_unknown: () => apiError(404, "No team or player has that code"),
  code_expired: () => apiError(400, "That code has expired"),
  other_team: () => apiError(400, "That player is in a different team"),
  already_staff: () => apiError(409, "You are already on this team's staff"),
} as const;

export const Route = createFileRoute("/api/public/join")({
  server: {
    handlers: apiHandlers(
      // Phones built before one box took every code ask for the team alone.
      apiGet({
        name: "findTeamByCode",
        summary:
          "The team a join code belongs to, so the person can check it before joining",
        input: z.object({ code: z.string().trim().min(4).max(20) }),
        output: z.object({
          teamId: z.uuid(),
          teamName: z.string(),
          clubName: z.string().nullable(),
          expired: z.boolean(),
        }),
        handler: async ({ input, supabase }) => {
          const found = await findCode(supabase, input.code);
          if (found?.kind !== "team")
            throw apiError(404, "No team uses that code");
          return {
            teamId: found.teamId,
            teamName: found.teamName,
            clubName: found.clubName,
            expired: found.expired,
          };
        },
      }),
      apiPost({
        name: "joinTeam",
        summary:
          "Joins a team: a parent or player with that player's code, staff with the team's code and its staff's approval",
        input: z.object({
          // The team's code: needed to join its staff. With a player's code it only checks that both are the same team's.
          teamCode: Code.optional(),
          as: z.enum(["parent", "player", "staff"]),
          // The player's own code, or their parent code: needed to join as a player or a parent.
          playerCode: Code.optional(),
        }),
        output: z.object({
          teamId: z.uuid(),
          teamName: z.string(),
          // True when the team's staff still have to approve the request.
          pending: z.boolean(),
          playerName: z.string().nullable(),
          // The player whose academy joining form is waiting for this person, if there is one.
          joiningPlayer: z.uuid().nullable(),
        }),
        handler: async ({ input, supabase }) => {
          const code = input.as === "staff" ? input.teamCode : input.playerCode;
          if (!code)
            throw apiError(
              400,
              input.as === "staff"
                ? "Enter the team's code"
                : "Enter the player's code",
            );
          try {
            const { playerId, ...joined } = await joinWithCode(
              supabase,
              input.as,
              code,
              input.teamCode,
            );
            // They have joined whatever happens here, and Home offers the form.
            const waiting =
              playerId && !joined.pending
                ? await joiningDb(supabase)
                    .loadMyJoining()
                    .catch(() => [])
                : [];
            return {
              ...joined,
              joiningPlayer:
                waiting.find(
                  (joiner) =>
                    joiner.player === playerId && leftOf(joiner).length > 0,
                )?.player ?? null,
            };
          } catch (error) {
            if (error instanceof JoinError) throw REFUSED[error.problem]();
            throw error;
          }
        },
      }),
    ),
  },
});
