import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { loadCaller } from "@/lib/phone-data.server";
import { isStaffRole, teamRoleLabel } from "@/lib/phone-rules";

const Me = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  teams: z.array(
    z.object({ id: z.uuid(), name: z.string(), logoUrl: z.string().nullable(), role: z.string(), isStaff: z.boolean() }),
  ),
  players: z.array(z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), teamId: z.uuid() })),
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        summary: "The signed-in person, their teams and the players linked to their account",
        output: Me,
        handler: async ({ supabase, userId }) => {
          const [caller, profile] = await Promise.all([
            loadCaller(supabase, userId),
            supabase.from("profiles").select("name, email, avatar_url").eq("id", userId).maybeSingle(),
          ]);
          if (profile.error) throw profile.error;

          // Admins with access to every team see them all; everyone else sees the teams they belong to.
          const query = supabase.from("teams").select("id, name, logo_url").order("name").limit(200);
          const teams = await (caller.isAdmin ? query : query.in("id", [...caller.teamRoles.keys()]));
          if (teams.error) throw teams.error;

          return {
            id: userId,
            name: profile.data?.name?.trim() || profile.data?.email || "Origin Sports member",
            email: profile.data?.email ?? null,
            avatarUrl: profile.data?.avatar_url ?? null,
            teams: teams.data.map((team) => {
              const roles = caller.teamRoles.get(team.id) ?? [];
              return {
                id: team.id,
                name: team.name,
                logoUrl: team.logo_url,
                role: roles.length > 0 ? teamRoleLabel(roles) : "Admin",
                isStaff: caller.isAdmin || roles.some(isStaffRole),
              };
            }),
            players: caller.players.map(({ id, name, squadNumber, teamId }) => ({ id, name, squadNumber, teamId })),
          };
        },
      }),
    ),
  },
});
