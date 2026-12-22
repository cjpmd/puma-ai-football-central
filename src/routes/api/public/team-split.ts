import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";

export const Route = createFileRoute("/api/public/team-split")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "splitTeam",
        summary:
          "Splits a team in two: makes a new team with the same set-up and staff and moves the chosen players to it; the team's manager, its club's admins or a global admin",
        input: z.object({ teamId: z.uuid(), name: z.string().trim().min(1).max(80), playerIds: z.array(z.uuid()).min(1).max(200) }),
        output: z.object({ teamId: z.uuid(), name: z.string(), moved: z.number() }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          requireTeamStaff(caller, input.teamId);
          const wanted = [...new Set(input.playerIds)];
          const [players, squad] = await Promise.all([
            supabase.from("players").select("id").eq("team_id", input.teamId).in("id", wanted),
            supabase.from("players").select("id", { count: "exact", head: true }).eq("team_id", input.teamId).eq("status", "active"),
          ]);
          if (players.error) throw players.error;
          if (players.data.length !== wanted.length) throw apiError(400, "Only this team's players can move to the new team");
          if ((squad.count ?? 0) > 0 && wanted.length >= (squad.count ?? 0)) throw apiError(400, "Leave at least one player in this team");
          const made = await supabase.rpc("split_team", { p_source_team_id: input.teamId, p_new_team_name: input.name, p_player_ids_for_new_team: wanted });
          if (made.error?.code === "42501") throw apiError(403, "Only the team's manager, its club's admins or a global admin can split it");
          if (made.error) throw made.error;
          return { teamId: made.data, name: input.name, moved: wanted.length };
        },
      }),
    ),
  },
});
