import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { isStaffRole } from "@/lib/phone-rules";

export const Route = createFileRoute("/api/public/academies")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMyAcademies",
        summary: "The academies the caller works in: those they hold a role in, those whose squads they coach, and for an admin every academy",
        output: z.object({ academies: z.array(z.object({ id: z.string(), name: z.string(), logoUrl: z.string().nullable().default(null), canChangeLogo: z.boolean().default(false) })) }),
        handler: async ({ supabase, userId }) => {
          const today = new Date().toISOString().slice(0, 10);
          const [profile, roles, teams] = await Promise.all([
            supabase.from("profiles").select("roles").eq("id", userId).maybeSingle(),
            supabase.from("user_academies").select("role, ends_on, academies!inner(id, name, logo_url, clubs!academies_club_id_fkey(logo_url))").eq("user_id", userId),
            supabase.from("user_teams").select("team_id, role").eq("user_id", userId),
          ]);
          const failed = profile.error ?? roles.error ?? teams.error;
          if (failed) throw failed;
          const coached = teams.data!.filter((team) => isStaffRole(team.role)).map((team) => team.team_id);
          const [squads, every] = await Promise.all([
            coached.length ? supabase.from("academy_squads").select("academies!inner(id, name, logo_url, clubs!academies_club_id_fkey(logo_url))").in("team_id", coached) : null,
            (profile.data?.roles ?? []).includes("global_admin") ? supabase.from("academies").select("id, name, logo_url, clubs!academies_club_id_fkey(logo_url)").limit(200) : null,
          ]);
          if (squads?.error) throw squads.error;
          if (every?.error) throw every.error;
          const held = roles.data!.filter((role) => !role.ends_on || role.ends_on >= today);
          // The same people the database lets change an academy.
          const runs = new Set(held.filter((role) => ["academy_admin", "head_of_academy"].includes(role.role)).map((role) => role.academies.id));
          const found = [...held.map((role) => role.academies), ...(squads?.data ?? []).map((squad) => squad.academies), ...(every?.data ?? [])];
          return {
            academies: [...new Map(found.map((academy) => [academy.id, academy])).values()]
              // An academy without a logo of its own wears its club's.
              .map((academy) => ({ id: academy.id, name: academy.name, logoUrl: academy.logo_url ?? academy.clubs?.logo_url ?? null, canChangeLogo: every !== null || runs.has(academy.id) }))
              .sort((a, b) => a.name.localeCompare(b.name)),
          };
        },
      }),
      apiPost({
        name: "setAcademyLogo",
        summary: "An academy's own logo, or none, so that it shows its club's again; its head and administrators only",
        input: z.object({ academyId: z.uuid(), photoBase64: z.string().min(100).max(1_500_000).nullable() }),
        output: z.object({ logoUrl: z.string().nullable() }),
        handler: async ({ input, supabase }) => {
          let logo: string | null = null;
          if (input.photoBase64) {
            // A PNG always starts this way; it keeps what is clear round a crest clear.
            const png = input.photoBase64.startsWith("iVBOR");
            const path = `academies/${input.academyId}-${Date.now()}.${png ? "png" : "jpg"}`;
            const stored = await supabase.storage.from("logos").upload(path, Uint8Array.from(atob(input.photoBase64), (letter) => letter.charCodeAt(0)), { contentType: png ? "image/png" : "image/jpeg", upsert: false });
            if (stored.error) throw stored.error;
            logo = supabase.storage.from("logos").getPublicUrl(path).data.publicUrl;
          }
          const saved = await supabase.from("academies").update({ logo_url: logo }).eq("id", input.academyId).select("clubs!academies_club_id_fkey(logo_url)");
          if (saved.error) throw saved.error;
          if (saved.data.length === 0) throw apiError(403, "Only the head of the academy and its administrators can change its logo");
          return { logoUrl: logo ?? saved.data[0]?.clubs?.logo_url ?? null };
        },
      }),
    ),
  },
});
