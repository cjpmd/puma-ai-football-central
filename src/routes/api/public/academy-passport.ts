import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { clipLink } from "@/lib/academy/growing";
import { feet, Passport } from "@/lib/academy/passport";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/academy-passport")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDevelopmentPassport",
        summary: "A player's development passport, for them, their family and their academy coaches: matches by season, goals, tests, steps, reviews, shared notes and clips, the player's own words and the closing summary. It stays after they leave",
        input: z.object({ playerId: z.uuid() }),
        output: z.object({ passport: Passport }),
        handler: async ({ input, supabase }) => {
          const found = await supabase.rpc("player_passport", { p_player: input.playerId });
          if (found.error?.code === "42501") throw apiError(403, "This is only shared with the player, their family and their coaches");
          if (found.error) throw found.error;
          const passport = Passport.parse(found.data);
          // The phone opens the link as it is, so it already starts at the right moment.
          return { passport: { ...passport, clips: passport.clips.map((clip) => ({ ...clip, url: clipLink(clip.url, clip.startsAt) })) } };
        },
      }),
      apiPost({
        name: "savePassportWords",
        summary: "The player's own part of their development passport, written by them or their family. Empty words take it away",
        input: z.object({ playerId: z.uuid(), about: z.string().trim().max(1000), foot: z.enum(feet).nullable(), likesToPlay: z.string().trim().max(120) }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input, supabase }) => {
          const saved = await supabase.rpc("save_passport_words", { p_player: input.playerId, p_about: input.about, p_foot: input.foot ?? "", p_likes: input.likesToPlay });
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { saved: true };
        },
      }),
    ),
  },
});
