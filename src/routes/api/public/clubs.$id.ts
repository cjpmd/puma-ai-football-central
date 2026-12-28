import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { clubPeople } from "@/lib/phone-club.server";
import { nationOf, nations } from "@/lib/nations";
import { loadCaller } from "@/lib/phone-data.server";
import { canManageClub, CLUB_ROLE_CHOICES, clubRoleWord } from "@/lib/phone-rules";
import { everyAnswer } from "@/lib/every-row";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Club = z.object({
  id: z.uuid(),
  name: z.string(),
  level: z.string(),
  // The number a team types in its settings on the website to join this club.
  serialNumber: z.string().nullable(),
  referenceNumber: z.string().nullable(),
  // The plan the club is on, as a word: "free", "basic" and so on.
  plan: z.string(),
  canManage: z.boolean(),
  // Null until the club has said.
  nation: z.enum(nations).nullable().default(null),
  totals: z.object({ teams: z.number(), players: z.number(), staff: z.number() }),
  teams: z.array(z.object({ id: z.uuid(), name: z.string(), ageGroup: z.string().nullable(), players: z.number(), staff: z.number() })),
  members: z.array(z.object({ id: z.uuid(), name: z.string(), email: z.string().nullable(), role: z.string(), roleLabel: z.string(), you: z.boolean() })),
  academies: z.array(z.object({ id: z.uuid(), name: z.string(), category: z.number().nullable(), performanceAppUrl: z.string().nullable() })),
  yearGroups: z.array(z.object({ id: z.uuid(), name: z.string() })),
});

async function readClub(supabase: Db, userId: string, clubId: string): Promise<z.input<typeof Club>> {
  const caller = await loadCaller(supabase, userId);
  const [club, mine] = await Promise.all([
    supabase.from("clubs").select("id, name, user_group_tier, serial_number, reference_number, subscription_type, nation").eq("id", clubId).maybeSingle(),
    supabase.from("user_clubs").select("role").eq("user_id", userId).eq("club_id", clubId),
  ]);
  if (club.error) throw club.error;
  if (mine.error) throw mine.error;
  if (!club.data) throw apiError(404, "Club not found");
  const roles = mine.data.map((row) => row.role);
  if (roles.length === 0 && !caller.isAdmin) throw apiError(403, "You are not part of this club");
  const canManage = canManageClub({ globalAdmin: caller.isAdmin, clubRoles: roles });

  const [direct, linked, members, academies, yearGroups] = await Promise.all([
    supabase.from("teams").select("id, name, age_group").eq("club_id", clubId).order("name").limit(500),
    supabase.from("club_teams").select("team_id, teams(id, name, age_group)").eq("club_id", clubId).limit(500),
    supabase.from("user_clubs").select("id, user_id, role").eq("club_id", clubId).limit(500),
    supabase.from("academies").select("id, name, eppp_category, performance_app_url").eq("club_id", clubId).order("name"),
    supabase.from("year_groups").select("id, name").eq("club_id", clubId).order("name"),
  ]);
  if (direct.error) throw direct.error;
  if (members.error) throw members.error;

  const teams = new Map(direct.data.map((team) => [team.id, team]));
  for (const row of linked.data ?? []) if (row.teams) teams.set(row.teams.id, row.teams);
  const teamIds = [...teams.keys()];
  const [players, staff, profiles, people] = await Promise.all([
    teamIds.length > 0 ? everyAnswer((from, to) => supabase.from("players").select("team_id, status").in("team_id", teamIds).order("id").range(from, to)) : Promise.resolve({ data: [], error: null }),
    teamIds.length > 0 ? everyAnswer((from, to) => supabase.from("team_staff").select("team_id").in("team_id", teamIds).order("id").range(from, to)) : Promise.resolve({ data: [], error: null }),
    members.data.length > 0 ? supabase.from("profiles").select("id, name, email").in("id", members.data.map((row) => row.user_id)) : Promise.resolve({ data: [], error: null }),
    clubPeople(supabase, clubId),
  ]);
  const active = (players.data ?? []).filter((player) => player.status !== "left");
  const list = [...teams.values()]
    .map((team) => ({
      id: team.id,
      name: team.name,
      ageGroup: team.age_group?.trim() || null,
      players: active.filter((player) => player.team_id === team.id).length,
      staff: (staff.data ?? []).filter((row) => row.team_id === team.id).length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    id: club.data.id,
    name: club.data.name,
    level: club.data.user_group_tier,
    serialNumber: canManage ? club.data.serial_number : null,
    referenceNumber: club.data.reference_number,
    plan: club.data.subscription_type ?? "free",
    canManage,
    nation: nationOf(club.data.nation),
    totals: { teams: list.length, players: active.length, staff: (staff.data ?? []).length },
    teams: list,
    members: members.data
      .map((row) => {
        // Names come from the club's own list of people; a profile the caller can read directly is the fallback.
        const profile = people.find((entry) => entry.kind === "member" && entry.user_id === row.user_id) ?? (profiles.data ?? []).find((entry) => entry.id === row.user_id);
        return {
          id: row.id,
          name: profile?.name?.trim() || profile?.email || "Member",
          email: canManage ? (profile?.email ?? null) : null,
          role: row.role,
          roleLabel: clubRoleWord(row.role),
          you: row.user_id === userId,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    academies: (academies.data ?? []).map((academy) => ({ id: academy.id, name: academy.name, category: academy.eppp_category, performanceAppUrl: academy.performance_app_url })),
    yearGroups: (yearGroups.data ?? []).map((group) => ({ id: group.id, name: group.name })),
  };
}

export const Route = createFileRoute("/api/public/clubs/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getClub",
        summary: "A club for its members: its teams with player and staff counts, the people who run it, its academies and year groups",
        input: z.object({ id: z.uuid() }),
        output: Club,
        handler: ({ input, supabase, userId }) => readClub(supabase, userId, input.id),
      }),
      apiPost({
        name: "changeClubMember",
        summary: "Changes a club member's role or removes them from the club; the club's admins and chair, or a global admin",
        input: z.object({
          id: z.uuid(),
          change: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("setRole"), memberId: z.uuid(), role: z.enum(CLUB_ROLE_CHOICES) }),
            z.object({ kind: z.literal("remove"), memberId: z.uuid() }),
          ]),
        }),
        output: Club,
        handler: async ({ input, supabase, userId }) => {
          const club = await readClub(supabase, userId, input.id);
          if (!club.canManage) throw apiError(403, "Only the club's admins and chair can change its members");
          const member = club.members.find((entry) => entry.id === input.change.memberId);
          if (!member) throw apiError(404, "That person is no longer in the club");
          // A club keeps someone who can run it: the last admin or chair is neither demoted nor removed.
          const runners = club.members.filter((entry) => entry.role === "club_admin" || entry.role === "club_chair");
          const losesRunner = (member.role === "club_admin" || member.role === "club_chair") && (input.change.kind === "remove" || (input.change.role !== "club_admin" && input.change.role !== "club_chair"));
          if (losesRunner && runners.length <= 1) throw apiError(400, "A club keeps at least one admin or chair");

          const done =
            input.change.kind === "setRole"
              ? await supabase.from("user_clubs").update({ role: input.change.role }).eq("id", input.change.memberId).eq("club_id", input.id).select("id")
              : await supabase.from("user_clubs").delete().eq("id", input.change.memberId).eq("club_id", input.id).select("id");
          if (done.error) throw done.error;
          if (done.data.length === 0) throw apiError(403, "Only the club's admins can change its members");
          return readClub(supabase, userId, input.id);
        },
      }),
    ),
  },
});
