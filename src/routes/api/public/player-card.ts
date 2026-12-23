import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { CARD_DESIGNS, RATING_KEYS } from "@/lib/phone-rules";

export const Route = createFileRoute("/api/public/player-card")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "savePlayerCard",
        summary: "Changes a player's card: its look, its ratings or both; the team's staff and the player's own family",
        input: z.object({
          playerId: z.uuid(),
          design: z.enum(CARD_DESIGNS).optional(),
          // Only the ratings sent change; null clears one.
          ratings: z.array(z.object({ key: z.enum(RATING_KEYS), value: z.number().int().min(1).max(99).nullable() })).max(12).optional(),
        }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const [caller, player] = await Promise.all([
            loadCaller(supabase, userId),
            supabase.from("players").select("team_id, fun_stats").eq("id", input.playerId).maybeSingle(),
          ]);
          if (player.error) throw player.error;
          if (!player.data) throw apiError(404, "Player not found");
          if (!caller.players.some((linked) => linked.id === input.playerId)) requireTeamStaff(caller, player.data.team_id);
          if (!input.design && !input.ratings) return { saved: true };

          const stats = { ...((player.data.fun_stats && typeof player.data.fun_stats === "object" ? player.data.fun_stats : {}) as Record<string, Json>) };
          for (const { key, value } of input.ratings ?? []) {
            if (value === null) delete stats[key];
            else stats[key] = value;
          }
          const saved = await supabase
            .from("players")
            .update({ ...(input.design ? { card_design_id: input.design } : {}), ...(input.ratings ? { fun_stats: stats } : {}) })
            .eq("id", input.playerId)
            .select("id");
          if (saved.error && saved.error.code !== "42501") throw saved.error;
          if (saved.error || saved.data.length === 0) throw apiError(403, "You can't change this player's card");
          return { saved: true };
        },
      }),
    ),
  },
});
