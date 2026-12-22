import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller } from "@/lib/phone-data.server";
import { PLAY_STYLE_CATEGORIES, playStyleValue } from "@/lib/phone-rules";

const str = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);

export const Route = createFileRoute("/api/public/play-styles")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listPlayStyles",
        summary: "The play styles a player can be given, by position group; canManage is true for a global admin, who adds, changes and removes them",
        output: z.object({
          canManage: z.boolean(),
          styles: z.array(
            z.object({
              id: z.uuid(),
              value: z.string(),
              label: z.string(),
              // "attacker", "midfielder", "defender" or "goalkeeper".
              category: z.string(),
              // The style's badge: a picture when it has one, otherwise an emoji.
              emoji: z.string().nullable(),
              imageUrl: z.string().nullable(),
            }),
          ),
        }),
        handler: async ({ supabase, userId }) => {
          const [caller, found] = await Promise.all([
            loadCaller(supabase, userId),
            supabase.from("play_styles").select("id, value, label, category, icon_type, icon_emoji, icon_image_url").eq("is_active", true).order("category").order("label"),
          ]);
          if (found.error) throw found.error;
          return {
            canManage: caller.isAdmin,
            styles: found.data.map((style) => {
              const image = style.icon_type === "image" ? str(style.icon_image_url) : null;
              return { id: style.id, value: style.value, label: style.label, category: style.category, emoji: image ? null : str(style.icon_emoji), imageUrl: image };
            }),
          };
        },
      }),
      apiPost({
        name: "savePlayStyle",
        summary: "Adds a play style or changes one; global admins only",
        input: z.object({
          // Present to change a style, absent to add one.
          id: z.uuid().optional(),
          label: z.string().trim().min(1).max(40),
          category: z.enum(PLAY_STYLE_CATEGORIES),
          // The badge is one of these two. Leaving both out on a change keeps the badge as it is.
          emoji: z.string().trim().min(1).max(16).optional(),
          // A PNG no larger than 256 pixels a side, as base64 without a prefix.
          imageBase64: z.string().max(700_000).optional(),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          if (!caller.isAdmin) throw apiError(403, "Only a global admin changes play styles");
          if (!input.id && !input.emoji && !input.imageBase64) throw apiError(400, "A play style needs an emoji or a picture");

          // The key players are stored against never changes once a style exists.
          let value: string;
          if (input.id) {
            const current = await supabase.from("play_styles").select("value").eq("id", input.id).maybeSingle();
            if (current.error) throw current.error;
            if (!current.data) throw apiError(404, "Play style not found");
            value = current.data.value;
          } else {
            value = playStyleValue(input.label);
            if (!value) throw apiError(400, "The name needs at least one letter or number");
            // A removed style keeps its key, so a new one with the same name brings it back rather than failing.
            const taken = await supabase.from("play_styles").select("id, is_active").eq("value", value).maybeSingle();
            if (taken.error) throw taken.error;
            if (taken.data?.is_active) throw apiError(400, "There is already a play style with that name");
            if (taken.data) input.id = taken.data.id;
          }

          const badge: { icon_type?: string; icon_emoji?: string; icon_image_url?: string } = {};
          if (input.imageBase64) {
            const bytes = Uint8Array.from(atob(input.imageBase64), (char) => char.charCodeAt(0));
            // A PNG starts 89 50 4E 47; anything else is refused before it reaches the public icon store.
            if (bytes.length < 8 || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) throw apiError(400, "The picture must be a PNG");
            if (bytes.length > 500_000) throw apiError(400, "The picture is too large");
            const path = `${value}.png`;
            const uploaded = await supabase.storage.from("play-style-icons").upload(path, bytes, { contentType: "image/png", upsert: true });
            if (uploaded.error) throw apiError(502, "The picture could not be stored");
            badge.icon_type = "image";
            badge.icon_image_url = `${supabase.storage.from("play-style-icons").getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
          } else if (input.emoji) {
            badge.icon_type = "emoji";
            badge.icon_emoji = input.emoji;
          }

          const fields = { label: input.label, category: input.category, ...badge, is_active: true, updated_by: userId, updated_at: new Date().toISOString() };
          const saved = input.id
            ? await supabase.from("play_styles").update(fields).eq("id", input.id).select("id").maybeSingle()
            : await supabase.from("play_styles").insert({ ...fields, value, created_by: userId }).select("id").maybeSingle();
          if (saved.error?.code === "42501") throw apiError(403, "Only a global admin changes play styles");
          if (saved.error) throw saved.error;
          if (!saved.data) throw apiError(403, "Only a global admin changes play styles");
          return { id: saved.data.id };
        },
      }),
      apiDelete({
        name: "removePlayStyle",
        summary: "Removes a play style from the list; players who carried it no longer show it. Global admins only",
        input: z.object({ id: z.uuid() }),
        output: z.object({ removed: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          if (!caller.isAdmin) throw apiError(403, "Only a global admin changes play styles");
          // Hidden rather than deleted, as on the website, so it can be brought back by adding it again.
          const removed = await supabase.from("play_styles").update({ is_active: false, updated_by: userId, updated_at: new Date().toISOString() }).eq("id", input.id).select("id").maybeSingle();
          if (removed.error) throw removed.error;
          if (!removed.data) throw apiError(404, "Play style not found");
          return { removed: true };
        },
      }),
    ),
  },
});
