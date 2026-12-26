import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { isStaffRole } from "@/lib/phone-rules";

export const Route = createFileRoute("/api/public/academies")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMyAcademies",
        summary: "The academies the caller works in: those they hold a role in, those whose squads they coach, and for an admin every academy",
        output: z.object({ academies: z.array(z.object({ id: z.string(), name: z.string() })) }),
        handler: async ({ supabase, userId }) => {
          const today = new Date().toISOString().slice(0, 10);
          const [profile, roles, teams] = await Promise.all([
            supabase.from("profiles").select("roles").eq("id", userId).maybeSingle(),
            supabase.from("user_academies").select("ends_on, academies!inner(id, name)").eq("user_id", userId),
            supabase.from("user_teams").select("team_id, role").eq("user_id", userId),
          ]);
          const failed = profile.error ?? roles.error ?? teams.error;
          if (failed) throw failed;
          const coached = teams.data!.filter((team) => isStaffRole(team.role)).map((team) => team.team_id);
          const [squads, every] = await Promise.all([
            coached.length ? supabase.from("academy_squads").select("academies!inner(id, name)").in("team_id", coached) : null,
            (profile.data?.roles ?? []).includes("global_admin") ? supabase.from("academies").select("id, name").limit(200) : null,
          ]);
          if (squads?.error) throw squads.error;
          if (every?.error) throw every.error;
          const found = [...roles.data!.filter((role) => !role.ends_on || role.ends_on >= today).map((role) => role.academies), ...(squads?.data ?? []).map((squad) => squad.academies), ...(every?.data ?? [])];
          return { academies: [...new Map(found.map((academy) => [academy.id, academy])).values()].sort((a, b) => a.name.localeCompare(b.name)) };
        },
      }),
    ),
  },
});
