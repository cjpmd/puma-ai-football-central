import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";

const STORE = "player_photos";

export const Route = createFileRoute("/api/public/player-photo")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "savePlayerPhoto",
        summary: "Changes a player's photo or takes it away; the team's staff and the player's own family",
        input: z.object({
          playerId: z.uuid(),
          // A JPEG no larger than 1024 pixels on its longer side, as base64 without a prefix. Null takes the photo away.
          photoBase64: z.string().max(4_000_000).nullable(),
        }),
        output: z.object({ photoUrl: z.string().nullable() }),
        handler: async ({ input, supabase, userId }) => {
          const [caller, player] = await Promise.all([loadCaller(supabase, userId), supabase.from("players").select("team_id, photo_url").eq("id", input.playerId).maybeSingle()]);
          if (player.error) throw player.error;
          if (!player.data) throw apiError(404, "Player not found");
          if (!caller.players.some((linked) => linked.id === input.playerId)) requireTeamStaff(caller, player.data.team_id);

          const photos = supabase.storage.from(STORE);
          let path: string | null = null;
          let photoUrl: string | null = null;
          if (input.photoBase64) {
            const bytes = Uint8Array.from(atob(input.photoBase64), (char) => char.charCodeAt(0));
            // A JPEG starts FF D8 FF; anything else is refused before it reaches the photo store.
            if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw apiError(400, "The photo must be a JPEG");
            if (bytes.length > 2_500_000) throw apiError(400, "The photo is too large");
            // The address can't be guessed, because anyone who has it can see the photo.
            path = `${input.playerId}-${crypto.randomUUID()}.jpg`;
            const uploaded = await photos.upload(path, bytes, { contentType: "image/jpeg", upsert: false });
            if (uploaded.error) throw apiError(502, "The photo could not be stored");
            photoUrl = photos.getPublicUrl(path).data.publicUrl;
          }
          const saved = await supabase.from("players").update({ photo_url: photoUrl }).eq("id", input.playerId).select("id");
          if (saved.error || saved.data.length === 0) {
            if (path) await photos.remove([path]);
            if (saved.error && saved.error.code !== "42501") throw saved.error;
            throw apiError(403, "You can't change this player's photo");
          }
          // The store lets only whoever added a photo remove it, so one from somebody else stays there, unlinked.
          const before = player.data.photo_url?.split(`/${STORE}/`)[1]?.split("?")[0];
          if (before) await photos.remove([decodeURIComponent(before)]).catch(() => undefined);
          return { photoUrl };
        },
      }),
    ),
  },
});
