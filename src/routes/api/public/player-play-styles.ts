import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { FIFA_PLAY_STYLES } from "@/data/fifaPlayStyles";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { MAX_PLAY_STYLES, playerPlayStyles } from "@/lib/phone-rules";

export const Route = createFileRoute("/api/public/player-play-styles")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setPlayerPlayStyles",
        summary: "Sets the play styles a player carries, three at most; the team's staff and the player's own family",
        input: z.object({ playerId: z.uuid(), values: z.array(z.string().max(80)).max(MAX_PLAY_STYLES) }),
        output: z.object({ values: z.array(z.string()) }),
        handler: async ({ input, supabase, userId }) => {
          const [caller, player, styles] = await Promise.all([
            loadCaller(supabase, userId),
            supabase.from("players").select("team_id").eq("id", input.playerId).maybeSingle(),
            supabase.from("play_styles").select("value").eq("is_active", true),
          ]);
          if (player.error) throw player.error;
          if (styles.error) throw styles.error;
          if (!player.data) throw apiError(404, "Player not found");
          // The player's own family sets up their card with them, as on the website.
          if (!caller.players.some((linked) => linked.id === input.playerId)) requireTeamStaff(caller, player.data.team_id);
          const values = playerPlayStyles(input.values, [...styles.data.map((style) => style.value), ...FIFA_PLAY_STYLES.map((style) => style.value)]);
          // Stored as the website stores it: the list as JSON text.
          const saved = await supabase.from("players").update({ play_style: JSON.stringify(values) }).eq("id", input.playerId).select("id").maybeSingle();
          if (saved.error?.code === "42501") throw apiError(403, "Only the team's staff can do this");
          if (saved.error) throw saved.error;
          if (!saved.data) throw apiError(403, "Only the team's staff can do this");
          return { values };
        },
      }),
    ),
  },
});
