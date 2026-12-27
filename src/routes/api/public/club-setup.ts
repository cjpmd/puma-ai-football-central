import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { clubAccess, clubPeople, clubTeams } from "@/lib/phone-club.server";
import { dayFromToday } from "@/lib/phone-data.server";
import { BOOKABLE_UNITS, CLUB_ROLE_CHOICES, OFFICIAL_ROLES, officialRoleWord, PLAYING_FORMATS } from "@/lib/phone-rules";
import { everyAnswer } from "@/lib/every-row";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Setup = z.object({
  clubId: z.uuid(),
  clubName: z.string(),
  // Whether the caller runs the club: its admins and chair, and a global admin.
  canEdit: z.boolean(),
  officials: z.array(z.object({ id: z.uuid(), name: z.string(), email: z.string().nullable(), role: z.string(), roleLabel: z.string(), you: z.boolean() })),
  yearGroups: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      birthYear: z.number().nullable(),
      // "5-a-side", "7-a-side", "9-a-side" or "11-a-side".
      playingFormat: z.string().nullable(),
      playerLimit: z.number().nullable(),
      description: z.string(),
      players: z.number(),
      teams: z.array(z.object({ id: z.uuid(), name: z.string() })),
    }),
  ),
  // The club's teams that sit in no year group.
  looseTeams: z.array(z.object({ id: z.uuid(), name: z.string() })),
  // bookableUnits is "hours", "sessions" or "days"; upcoming counts the bookings from today on.
  facilities: z.array(z.object({ id: z.uuid(), name: z.string(), description: z.string(), bookableUnits: z.string(), upcoming: z.number() })),
});

const Email = z.string().trim().toLowerCase().pipe(z.email().max(200));
const Change = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("yearGroup"),
    id: z.uuid().optional(),
    name: z.string().trim().min(1).max(60),
    birthYear: z.number().int().min(1950).max(2100).nullable(),
    playingFormat: z.enum(PLAYING_FORMATS).nullable(),
    playerLimit: z.number().int().min(1).max(500).nullable(),
    description: z.string().trim().max(300),
  }),
  z.object({ kind: z.literal("removeYearGroup"), id: z.uuid() }),
  z.object({ kind: z.literal("teamYearGroup"), teamId: z.uuid(), yearGroupId: z.uuid().nullable() }),
  z.object({ kind: z.literal("addOfficial"), email: Email, role: z.enum(OFFICIAL_ROLES) }),
  z.object({ kind: z.literal("officialRole"), id: z.uuid(), role: z.enum(OFFICIAL_ROLES) }),
  z.object({ kind: z.literal("removeOfficial"), id: z.uuid() }),
  z.object({ kind: z.literal("addMember"), email: Email, role: z.enum(CLUB_ROLE_CHOICES) }),
  z.object({ kind: z.literal("facility"), id: z.uuid().optional(), name: z.string().trim().min(1).max(80), description: z.string().trim().max(300), bookableUnits: z.enum(BOOKABLE_UNITS) }),
  z.object({ kind: z.literal("removeFacility"), id: z.uuid() }),
]);

async function readSetup(supabase: Db, userId: string, clubId: string): Promise<z.input<typeof Setup>> {
  const access = await clubAccess(supabase, userId, clubId);
  const [teams, people, groups, facilities] = await Promise.all([
    clubTeams(supabase, clubId),
    clubPeople(supabase, clubId),
    supabase.from("year_groups").select("id, name, age_year, playing_format, soft_player_limit, description").eq("club_id", clubId).order("name"),
    supabase.from("facilities").select("id, name, description, bookable_units").eq("club_id", clubId).order("name"),
  ]);
  if (groups.error) throw groups.error;
  if (facilities.error) throw facilities.error;
  const teamIds = teams.map((team) => team.id);
  const facilityIds = facilities.data.map((facility) => facility.id);
  const [players, bookings] = await Promise.all([
    teamIds.length > 0 ? everyAnswer((from, to) => supabase.from("players").select("team_id, status").in("team_id", teamIds).order("id").range(from, to)) : Promise.resolve({ data: [] }),
    facilityIds.length > 0 ? everyAnswer((from, to) => supabase.from("facility_availability").select("facility_id").in("facility_id", facilityIds).gte("date", dayFromToday(0)).order("id").range(from, to)) : Promise.resolve({ data: [] }),
  ]);
  const active = (players.data ?? []).filter((player) => player.status !== "left");
  const groupIds = new Set(groups.data.map((group) => group.id));
  return {
    clubId,
    clubName: access.name,
    canEdit: access.canManage,
    officials: people
      .filter((person) => person.kind === "official")
      .map((person) => ({
        id: person.id,
        name: person.name?.trim() || person.email || "Official",
        email: access.canManage ? person.email : null,
        role: person.role,
        roleLabel: officialRoleWord(person.role),
        you: person.user_id === userId,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    yearGroups: groups.data.map((group) => {
      const own = teams.filter((team) => team.year_group_id === group.id);
      return {
        id: group.id,
        name: group.name,
        birthYear: group.age_year,
        playingFormat: group.playing_format,
        playerLimit: group.soft_player_limit,
        description: group.description ?? "",
        players: active.filter((player) => own.some((team) => team.id === player.team_id)).length,
        teams: own.map((team) => ({ id: team.id, name: team.name })),
      };
    }),
    looseTeams: teams.filter((team) => !team.year_group_id || !groupIds.has(team.year_group_id)).map((team) => ({ id: team.id, name: team.name })),
    facilities: facilities.data.map((facility) => ({
      id: facility.id,
      name: facility.name,
      description: facility.description ?? "",
      bookableUnits: facility.bookable_units,
      upcoming: (bookings.data ?? []).filter((booking) => booking.facility_id === facility.id).length,
    })),
  };
}

export const Route = createFileRoute("/api/public/club-setup")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getClubSetup",
        summary: "A club's officials, its year groups with their teams, and its facilities, for the club's members",
        input: z.object({ clubId: z.uuid() }),
        output: Setup,
        handler: ({ input, supabase, userId }) => readSetup(supabase, userId, input.clubId),
      }),
      apiPost({
        name: "changeClubSetup",
        summary: "Makes one change to a club (a year group, a team's year group, an official, a member added by email, a facility); the club's admins and chair, or a global admin",
        input: z.object({ clubId: z.uuid(), change: Change }),
        output: Setup,
        handler: async ({ input, supabase, userId }) => {
          const { clubId, change } = input;
          const access = await clubAccess(supabase, userId, clubId);
          const refused = apiError(403, "Only the club's admins and chair can change this");
          if (!access.canManage) throw refused;
          // Rows another club owns are never touched: every write names this club as well as the row.
          const check = (result: { error: { code?: string } | null; data: unknown[] | null }, duplicate: string) => {
            if (result.error?.code === "42501") throw refused;
            if (result.error?.code === "23505") throw apiError(400, duplicate);
            if (result.error) throw result.error;
            if (!result.data || result.data.length === 0) throw apiError(404, "That is no longer there");
          };
          const addByEmail = async (email: string, role: string, official: boolean) => {
            const added = await supabase.rpc("add_club_person_by_email", { p_club_id: clubId, p_email: email, p_role: role, p_official: official });
            if (added.error?.code === "42501") throw refused;
            if (added.error) throw added.error;
            if (added.data === "no_account") throw apiError(400, "Nobody has an Origin Sports account with that email yet. Ask them to create one, then add them here");
            if (added.data === "already") throw apiError(400, "That person already has that role in the club");
          };

          if (change.kind === "yearGroup") {
            const row = { name: change.name, age_year: change.birthYear, playing_format: change.playingFormat, soft_player_limit: change.playerLimit, description: change.description || null };
            const named = "The club already has a year group with that name";
            if (change.id) check(await supabase.from("year_groups").update(row).eq("id", change.id).eq("club_id", clubId).select("id"), named);
            else check(await supabase.from("year_groups").insert({ club_id: clubId, ...row }).select("id"), named);
          } else if (change.kind === "removeYearGroup") {
            const teams = await clubTeams(supabase, clubId);
            const inGroup = teams.filter((team) => team.year_group_id === change.id).map((team) => team.id);
            // Its teams stay in the club, in no year group.
            if (inGroup.length > 0) await supabase.from("teams").update({ year_group_id: null }).in("id", inGroup);
            check(await supabase.from("year_groups").delete().eq("id", change.id).eq("club_id", clubId).select("id"), "");
          } else if (change.kind === "teamYearGroup") {
            const teams = await clubTeams(supabase, clubId);
            if (!teams.some((team) => team.id === change.teamId)) throw apiError(404, "That team is not in this club");
            if (change.yearGroupId) {
              const group = await supabase.from("year_groups").select("id").eq("id", change.yearGroupId).eq("club_id", clubId).maybeSingle();
              if (!group.data) throw apiError(404, "That year group is no longer there");
            }
            check(await supabase.from("teams").update({ year_group_id: change.yearGroupId }).eq("id", change.teamId).select("id"), "");
          } else if (change.kind === "addOfficial") {
            await addByEmail(change.email, change.role, true);
          } else if (change.kind === "officialRole") {
            check(
              await supabase.from("club_officials").update({ role: change.role, updated_at: new Date().toISOString() }).eq("id", change.id).eq("club_id", clubId).select("id"),
              "That person already has that role in the club",
            );
          } else if (change.kind === "removeOfficial") {
            check(await supabase.from("club_officials").delete().eq("id", change.id).eq("club_id", clubId).select("id"), "");
          } else if (change.kind === "addMember") {
            await addByEmail(change.email, change.role, false);
          } else if (change.kind === "facility") {
            const row = { name: change.name, description: change.description || null, bookable_units: change.bookableUnits };
            if (change.id) check(await supabase.from("facilities").update({ ...row, updated_at: new Date().toISOString() }).eq("id", change.id).eq("club_id", clubId).select("id"), "");
            else check(await supabase.from("facilities").insert({ club_id: clubId, ...row }).select("id"), "");
          } else {
            const facility = await supabase.from("facilities").select("id").eq("id", change.id).eq("club_id", clubId).maybeSingle();
            if (!facility.data) throw apiError(404, "That is no longer there");
            // A facility goes with its bookings.
            await supabase.from("facility_availability").delete().eq("facility_id", change.id);
            check(await supabase.from("facilities").delete().eq("id", change.id).eq("club_id", clubId).select("id"), "");
          }
          return readSetup(supabase, userId, clubId);
        },
      }),
    ),
  },
});
