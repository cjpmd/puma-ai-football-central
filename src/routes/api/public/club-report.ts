import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { clubAccess, clubTeams } from "@/lib/phone-club.server";
import { playerNames } from "@/lib/phone-data.server";
import { clubAgeGroups } from "@/lib/phone-rules";
import { everyAnswer } from "@/lib/every-row";

const Report = z.object({
  clubName: z.string(),
  summary: z.object({
    teams: z.number(),
    players: z.number(),
    ageGroups: z.array(z.object({ ageGroup: z.string(), teams: z.number(), players: z.number() })),
  }),
  // Kit handed out across the club's teams, newest first within a team. coaching is true for kit given to staff.
  kit: z.object({
    handedOut: z.number(),
    teams: z.array(
      z.object({
        teamId: z.uuid(),
        teamName: z.string(),
        issues: z.array(z.object({ id: z.uuid(), itemName: z.string(), size: z.string().nullable(), quantity: z.number(), date: z.string(), coaching: z.boolean(), people: z.array(z.string()) })),
      }),
    ),
  }),
  equipment: z.object({
    items: z.number(),
    teams: z.array(z.object({ teamId: z.uuid(), teamName: z.string(), items: z.array(z.object({ id: z.uuid(), name: z.string(), quantity: z.number(), condition: z.string() })) })),
  }),
});

export const Route = createFileRoute("/api/public/club-report")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getClubReport",
        summary: "A club's summary by age group and its kit and equipment across every team; the club's admins and chair, or a global admin",
        input: z.object({ clubId: z.uuid() }),
        output: Report,
        handler: async ({ input, supabase, userId }) => {
          const access = await clubAccess(supabase, userId, input.clubId);
          const teams = await clubTeams(supabase, input.clubId);
          const teamIds = teams.map((team) => team.id);
          const none = Promise.resolve({ data: [] as never[], error: null });
          // Kit and equipment are the staff's records: a member sees the counts only.
          const [players, issues, equipment, staff, shown] = await Promise.all([
            teamIds.length > 0 ? everyAnswer((from, to) => supabase.from("players").select("id, name, team_id, status").in("team_id", teamIds).order("id").range(from, to)) : none,
            teamIds.length > 0 && access.canManage
              ? everyAnswer((from, to) => supabase.from("team_kit_issues").select("id, team_id, kit_item_name, kit_size, quantity, date_issued, kit_type, player_ids, staff_ids").in("team_id", teamIds).order("date_issued", { ascending: false }).order("id").range(from, to))
              : none,
            teamIds.length > 0 && access.canManage ? everyAnswer((from, to) => supabase.from("team_equipment").select("id, team_id, name, quantity, condition").in("team_id", teamIds).order("name").order("id").range(from, to)) : none,
            teamIds.length > 0 && access.canManage ? everyAnswer((from, to) => supabase.from("team_staff").select("id, name").in("team_id", teamIds).order("id").range(from, to)) : none,
            playerNames(supabase, access.canManage ? teamIds : []),
          ]);
          if (players.error) throw players.error;
          const active = (players.data ?? []).filter((player) => player.status !== "left");
          const names = new Map<string, string>([...(players.data ?? []).map((row) => [row.id, shown(row)] as const), ...(staff.data ?? []).map((row) => [row.id, row.name] as const)]);
          const ids = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
          const kitRows = (issues.data ?? []).map((row) => {
            const people = [...ids(row.player_ids), ...ids(row.staff_ids)];
            return {
              teamId: row.team_id,
              handed: row.quantity * Math.max(people.length, 1),
              issue: {
                id: row.id,
                itemName: row.kit_item_name,
                size: row.kit_size,
                quantity: row.quantity,
                date: row.date_issued,
                coaching: row.kit_type === "coaching" || ids(row.staff_ids).length > 0,
                people: people.map((id) => names.get(id) ?? "Someone who has left"),
              },
            };
          });
          return {
            clubName: access.name,
            summary: {
              teams: teams.length,
              players: active.length,
              ageGroups: clubAgeGroups(
                teams.map((team) => ({ id: team.id, ageGroup: team.age_group })),
                active.map((player) => player.team_id),
              ),
            },
            kit: {
              handedOut: kitRows.reduce((sum, row) => sum + row.handed, 0),
              teams: teams
                .map((team) => ({ teamId: team.id, teamName: team.name, issues: kitRows.filter((row) => row.teamId === team.id).map((row) => row.issue) }))
                .filter((team) => team.issues.length > 0),
            },
            equipment: {
              items: (equipment.data ?? []).reduce((sum, row) => sum + row.quantity, 0),
              teams: teams
                .map((team) => ({
                  teamId: team.id,
                  teamName: team.name,
                  items: (equipment.data ?? []).filter((row) => row.team_id === team.id).map((row) => ({ id: row.id, name: row.name, quantity: row.quantity, condition: row.condition })),
                }))
                .filter((team) => team.items.length > 0),
            },
          };
        },
      }),
    ),
  },
});
