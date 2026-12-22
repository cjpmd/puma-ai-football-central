import { apiError, type apiGet } from "@/lib/api-route";
import { loadCaller } from "@/lib/phone-data.server";
import { canManageClub } from "@/lib/phone-rules";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

/** The caller's place in a club; stops someone who is not part of it. */
export async function clubAccess(supabase: Db, userId: string, clubId: string) {
  const [caller, club, mine] = await Promise.all([
    loadCaller(supabase, userId),
    supabase.from("clubs").select("id, name").eq("id", clubId).maybeSingle(),
    supabase.from("user_clubs").select("role").eq("user_id", userId).eq("club_id", clubId),
  ]);
  if (club.error) throw club.error;
  if (mine.error) throw mine.error;
  if (!club.data) throw apiError(404, "Club not found");
  const roles = mine.data.map((row) => row.role);
  if (roles.length === 0 && !caller.isAdmin) throw apiError(403, "You are not part of this club");
  const canManage = canManageClub({ globalAdmin: caller.isAdmin, clubRoles: roles });
  return { caller, name: club.data.name, roles, canManage, canBook: canManage || roles.includes("club_secretary") };
}

/** Every team of a club: those that name it and those on its own list of teams. */
export async function clubTeams(supabase: Db, clubId: string) {
  const [direct, linked] = await Promise.all([
    supabase.from("teams").select("id, name, age_group, year_group_id").eq("club_id", clubId).limit(500),
    supabase.from("club_teams").select("team_id, teams(id, name, age_group, year_group_id)").eq("club_id", clubId).limit(500),
  ]);
  if (direct.error) throw direct.error;
  const teams = new Map(direct.data.map((team) => [team.id, team]));
  for (const row of linked.data ?? []) if (row.teams) teams.set(row.teams.id, row.teams);
  return [...teams.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A club's members and officials by name, read through the database function that knows who may see emails. */
export async function clubPeople(supabase: Db, clubId: string) {
  const people = await supabase.rpc("get_club_people", { p_club_id: clubId });
  return people.error ? [] : (people.data ?? []);
}
