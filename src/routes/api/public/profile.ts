import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { playerNames } from "@/lib/phone-data.server";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Profile = z.object({
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  // The caller's coaching kit in each team they are staff of: the items the team issues, and the size chosen for each.
  kits: z.array(
    z.object({
      staffId: z.uuid(),
      teamName: z.string(),
      items: z.array(z.object({ name: z.string(), sizes: z.array(z.string()), size: z.string().nullable() })),
    }),
  ),
  // The players linked to the caller's account.
  links: z.array(z.object({ playerId: z.uuid(), name: z.string(), teamName: z.string(), relationship: z.string() })),
});

async function readProfile(supabase: Db, userId: string): Promise<z.input<typeof Profile>> {
  const [profile, staffLinks, ownStaff, playerLinks] = await Promise.all([
    supabase.from("profiles").select("name, email, phone, avatar_url").eq("id", userId).maybeSingle(),
    supabase.from("user_staff").select("staff_id").eq("user_id", userId),
    supabase.from("team_staff").select("id").eq("user_id", userId),
    supabase.from("user_players").select("player_id, relationship").eq("user_id", userId),
  ]);
  for (const result of [profile, staffLinks, ownStaff, playerLinks]) if (result.error) throw result.error;

  const staffIds = [...new Set([...(staffLinks.data ?? []).map((link) => link.staff_id), ...(ownStaff.data ?? []).map((row) => row.id)])];
  const staff = staffIds.length > 0 ? await supabase.from("team_staff").select("id, team_id, kit_sizes, teams(name)").in("id", staffIds) : { data: [], error: null };
  if (staff.error) throw staff.error;
  const teamIds = [...new Set(staff.data.map((row) => row.team_id))];
  const items =
    teamIds.length > 0
      ? await supabase.from("team_kit_items").select("team_id, name, available_sizes, kit_type").in("team_id", teamIds).in("kit_type", ["coaching", "both"]).order("name")
      : { data: [], error: null };
  if (items.error) throw items.error;

  const playerIds = (playerLinks.data ?? []).map((link) => link.player_id);
  const players = playerIds.length > 0 ? await supabase.from("players").select("id, name, team_id, teams(name)").in("id", playerIds) : { data: [], error: null };
  if (players.error) throw players.error;
  const shown = await playerNames(supabase, [...new Set(players.data.map((player) => player.team_id))]);

  return {
    name: profile.data?.name?.trim() ?? "",
    email: profile.data?.email ?? null,
    phone: profile.data?.phone?.trim() || null,
    avatarUrl: profile.data?.avatar_url ?? null,
    kits: staff.data.map((row) => {
      const sizes = (row.kit_sizes && typeof row.kit_sizes === "object" ? row.kit_sizes : {}) as Record<string, unknown>;
      return {
        staffId: row.id,
        teamName: row.teams?.name ?? "Team",
        items: items.data
          .filter((item) => item.team_id === row.team_id)
          .map((item) => ({
            name: item.name,
            sizes: Array.isArray(item.available_sizes) ? item.available_sizes.map(String) : [],
            size: typeof sizes[item.name] === "string" && sizes[item.name] !== "" ? (sizes[item.name] as string) : null,
          })),
      };
    }),
    links: players.data.map((player) => ({
      playerId: player.id,
      name: shown(player),
      teamName: player.teams?.name ?? "Team",
      relationship: (playerLinks.data ?? []).find((link) => link.player_id === player.id)?.relationship ?? "parent",
    })),
  };
}

export const Route = createFileRoute("/api/public/profile")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getProfile",
        summary: "The signed-in person's own details, coaching kit sizes and linked players",
        output: Profile,
        handler: ({ supabase, userId }) => readProfile(supabase, userId),
      }),
      apiPost({
        name: "saveProfile",
        summary: "Changes the signed-in person's name, phone number, photo or coaching kit sizes",
        input: z.object({
          name: z.string().trim().min(1).max(120).optional(),
          phone: z.string().trim().max(40).optional(),
          // A JPEG no larger than 1024 pixels on its longer side, as base64 without a prefix.
          photoBase64: z.string().max(4_000_000).optional(),
          kit: z.object({ staffId: z.uuid(), sizes: z.record(z.string().max(80), z.string().max(20)) }).optional(),
        }),
        output: Profile,
        handler: async ({ input, supabase, userId }) => {
          const patch: { name?: string; phone?: string | null; avatar_url?: string; updated_at: string } = { updated_at: new Date().toISOString() };
          if (input.name !== undefined) patch.name = input.name;
          if (input.phone !== undefined) patch.phone = input.phone || null;
          if (input.photoBase64) {
            const bytes = Uint8Array.from(atob(input.photoBase64), (char) => char.charCodeAt(0));
            // A JPEG starts FF D8 FF; anything else is refused before it reaches the public photo store.
            if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw apiError(400, "The photo must be a JPEG");
            if (bytes.length > 2_500_000) throw apiError(400, "The photo is too large");
            const path = `${userId}/avatar_${Date.now()}.jpg`;
            const uploaded = await supabase.storage.from("avatars").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
            if (uploaded.error) throw apiError(502, "The photo could not be stored");
            patch.avatar_url = `${supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl}?t=${Date.now()}`;
          }
          if (patch.name !== undefined || patch.phone !== undefined || patch.avatar_url !== undefined) {
            const saved = await supabase.from("profiles").update(patch).eq("id", userId).select("id");
            if (saved.error) throw saved.error;
            if (saved.data.length === 0) throw apiError(404, "Profile not found");
          }
          if (input.kit) {
            // Only a staff record that is the caller's own: linked to their account, or carrying their id.
            const [linked, own] = await Promise.all([
              supabase.from("user_staff").select("staff_id").eq("user_id", userId).eq("staff_id", input.kit.staffId).maybeSingle(),
              supabase.from("team_staff").select("id").eq("id", input.kit.staffId).eq("user_id", userId).maybeSingle(),
            ]);
            if (!linked.data && !own.data) throw apiError(403, "That is not your staff record");
            const sizes = Object.fromEntries(Object.entries(input.kit.sizes).filter(([, size]) => size !== ""));
            const saved = await supabase.from("team_staff").update({ kit_sizes: sizes }).eq("id", input.kit.staffId).select("id");
            if (saved.error) throw saved.error;
            if (saved.data.length === 0) throw apiError(403, "Your kit sizes are kept by the team's manager; ask them to change them");
          }
          return readProfile(supabase, userId);
        },
      }),
      apiDelete({
        name: "unlinkPlayer",
        summary: "Removes the link between the signed-in account and a player; the player's record stays with the team",
        input: z.object({ playerId: z.uuid() }),
        output: Profile,
        handler: async ({ input, supabase, userId }) => {
          const removed = await supabase.from("user_players").delete().eq("user_id", userId).eq("player_id", input.playerId).select("id");
          if (removed.error) throw removed.error;
          if (removed.data.length === 0) throw apiError(404, "That player is not linked to your account");
          return readProfile(supabase, userId);
        },
      }),
    ),
  },
});
