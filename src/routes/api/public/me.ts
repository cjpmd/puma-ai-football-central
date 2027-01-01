import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { KitDesign } from "@/lib/api-schemas/phone";
import { apiGet, apiHandlers } from "@/lib/api-route";
import { loadCaller } from "@/lib/phone-data.server";
import { designedKit, isStaffRole, teamRoleLabel } from "@/lib/phone-rules";

const Me = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  teams: z.array(
    z.object({ id: z.uuid(), name: z.string(), logoUrl: z.string().nullable(), role: z.string(), isStaff: z.boolean(), kit: KitDesign.nullable().default(null) }),
  ),
  players: z.array(z.object({ id: z.uuid(), name: z.string(), squadNumber: z.number(), teamId: z.uuid(), photoUrl: z.string().nullable() })),
  // Whether they work for any team, club or academy, so may list their own qualifications.
  worksHere: z.boolean().default(false),
  // Teams whose staff have not answered the person's request to join them yet.
  waitingFor: z.array(z.object({ id: z.uuid(), name: z.string() })),
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        summary: "The signed-in person, their teams and the players linked to their account",
        output: Me,
        handler: async ({ supabase, userId }) => {
          const [caller, profile, requests, works] = await Promise.all([
            loadCaller(supabase, userId),
            supabase.from("profiles").select("name, email, avatar_url").eq("id", userId).maybeSingle(),
            supabase.from("staff_requests").select("team_id").eq("user_id", userId).eq("status", "pending").limit(20),
            supabase.rpc("works_as_staff"),
          ]);
          if (profile.error) throw profile.error;
          if (requests.error) throw requests.error;
          const asked = requests.data.map((request) => request.team_id);

          // Admins with access to every team see them all; everyone else sees the teams they belong to.
          const query = supabase.from("teams").select("id, name, logo_url, kit_designs").order("name").limit(200);
          const [teams, waiting] = await Promise.all([
            // Being linked to a player opens their team too: some parents have the link and no membership.
            caller.isAdmin ? query : query.in("id", [...new Set([...caller.teamRoles.keys(), ...caller.players.map((player) => player.teamId)])]),
            asked.length > 0 ? supabase.from("teams").select("id, name").in("id", asked).order("name") : { data: [], error: null },
          ]);
          if (teams.error) throw teams.error;
          if (waiting.error) throw waiting.error;

          return {
            id: userId,
            name: profile.data?.name?.trim() || profile.data?.email || "Origin Sports member",
            email: profile.data?.email ?? null,
            avatarUrl: profile.data?.avatar_url ?? null,
            teams: teams.data.map((team) => {
              const linked = caller.players.filter((player) => player.teamId === team.id).map((player) => (player.relationship === "self" ? "team_player" : "team_parent"));
              const roles = caller.teamRoles.get(team.id) ?? linked;
              return {
                id: team.id,
                name: team.name,
                logoUrl: team.logo_url,
                role: roles.length > 0 ? teamRoleLabel(roles) : "Admin",
                isStaff: caller.isAdmin || roles.some(isStaffRole),
                // What the app opens with on match day, so it is kept on the phone.
                kit: designedKit(team.kit_designs),
              };
            }),
            players: caller.players.map(({ id, name, squadNumber, teamId, photoUrl }) => ({ id, name, squadNumber, teamId, photoUrl })),
            // Signing in must never fail over this.
            worksHere: works.data === true,
            waitingFor: waiting.data,
          };
        },
      }),
    ),
  },
});
