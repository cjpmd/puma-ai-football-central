import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { squadsDb } from "@/lib/academy/db/squads";
import { peopleWith, roleWords } from "@/lib/academy/staff";
import { QualificationLine } from "@/lib/api-schemas/phone";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { STAFF_ROLE_CHOICES, staffRoleWord, ukToday } from "@/lib/phone-rules";
import { loadTeamQualifications, qualificationLines, QUALIFICATIONS_NOTE } from "@/lib/qualifications";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Staff = z.object({
  teamId: z.uuid(),
  // The team's manager or assistant manager, an admin of its club, or a global admin: they approve, change and remove staff.
  canManage: z.boolean(),
  staff: z.array(
    z.object({
      // Present when the person has an account; a listed name without one has only a staff record.
      userId: z.uuid().nullable(),
      staffId: z.uuid().nullable(),
      name: z.string(),
      email: z.string().nullable(),
      role: z.string(),
      roleLabel: z.string(),
      hasAccount: z.boolean(),
      you: z.boolean(),
      // What they have added about themselves, in words.
      qualifications: z.array(QualificationLine).default([]),
    }),
  ),
  // People who work with the team through its academy, such as a physio. The academy's own settings change them.
  academyStaff: z.array(z.object({ id: z.uuid(), name: z.string(), roleLabel: z.string(), you: z.boolean(), qualifications: z.array(QualificationLine) })).default([]),
  qualificationsNote: z.string().default(""),
  // People who signed up with the team's code as staff and wait for a yes.
  requests: z.array(z.object({ id: z.uuid(), userId: z.uuid(), name: z.string(), email: z.string(), requestedAt: z.string() })),
});

// The roles under which the website lists someone as staff of a team.
const USER_TEAM_STAFF = ["team_manager", "team_assistant_manager", "team_coach", "manager", "coach", "staff", "helper", "team_helper"];

async function readStaff(supabase: Db, userId: string, teamId: string): Promise<z.input<typeof Staff>> {
  requireTeamStaff(await loadCaller(supabase, userId), teamId);
  const [listed, members, links, requests, canManage, working, added] = await Promise.all([
    supabase.from("team_staff").select("id, user_id, name, email, role").eq("team_id", teamId).order("name"),
    supabase.rpc("get_consolidated_team_staff", { p_team_id: teamId }),
    supabase.from("user_staff").select("user_id, staff_id"),
    supabase.from("staff_requests").select("id, user_id, name, email, requested_at, status").eq("team_id", teamId).eq("status", "pending").order("requested_at"),
    supabase.rpc("can_manage_team_staff", { p_team_id: teamId }),
    squadsDb(supabase).loadTeamPeople([teamId]),
    loadTeamQualifications(supabase, [teamId]),
  ]);
  if (listed.error) throw listed.error;
  if (members.error) throw members.error;
  if (requests.error) throw requests.error;

  const linkOf = new Map((links.data ?? []).map((link) => [link.staff_id, link.user_id]));
  const people = new Map<string, z.input<typeof Staff>["staff"][number]>();
  for (const row of listed.data) {
    const account = row.user_id ?? linkOf.get(row.id) ?? null;
    people.set(account ?? `staff:${row.id}`, {
      userId: account,
      staffId: row.id,
      name: row.name,
      email: row.email?.trim() || null,
      role: row.role,
      roleLabel: staffRoleWord(row.role),
      hasAccount: account !== null,
      you: account === userId,
    });
  }
  // People who are staff through their team membership alone have no staff record yet; their membership names their role.
  for (const row of members.data ?? []) {
    if (row.source_type !== "user_teams" || !row.user_id || !USER_TEAM_STAFF.includes(row.role)) continue;
    const existing = people.get(row.user_id);
    if (existing) people.set(row.user_id, { ...existing, role: row.role, roleLabel: staffRoleWord(row.role) });
    else
      people.set(row.user_id, { userId: row.user_id, staffId: null, name: row.name, email: row.email?.trim() || null, role: row.role, roleLabel: staffRoleWord(row.role), hasAccount: true, you: row.user_id === userId });
  }

  const today = ukToday();
  const lines = (id: string | null) => qualificationLines((id && added.get(id)) || [], today);
  const listedIds = new Set([...people.values()].flatMap((person) => [person.userId, person.staffId]));
  return {
    teamId,
    canManage: canManage.data === true,
    staff: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)).map((person) => ({ ...person, qualifications: lines(person.userId) })),
    academyStaff: peopleWith(working, teamId)
      .filter((person) => !listedIds.has(person.id))
      .map((person) => ({ id: person.id, name: person.name, roleLabel: roleWords(person.roles), you: person.id === userId, qualifications: lines(person.id) })),
    qualificationsNote: added.size > 0 ? QUALIFICATIONS_NOTE : "",
    requests: requests.data.map((row) => ({ id: row.id, userId: row.user_id, name: row.name, email: row.email, requestedAt: row.requested_at })),
  };
}

const refusal = (error: { code?: string; message?: string } | null) => {
  if (!error) return null;
  if (error.code === "42501" || error.code === "23514") return apiError(403, error.message ?? "You can't change this team's staff");
  return null;
};

export const Route = createFileRoute("/api/public/staff")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listTeamStaff",
        summary: "A team's staff and the people waiting to join it as staff; the team's staff only",
        input: z.object({ teamId: z.uuid() }),
        output: Staff,
        handler: ({ input, supabase, userId }) => readStaff(supabase, userId, input.teamId),
      }),
      apiPost({
        name: "changeTeamStaff",
        summary: "One change to a team's staff: approve or turn down a request, change someone's role, remove someone, or list a person who has no account yet",
        input: z.object({
          teamId: z.uuid(),
          change: z.discriminatedUnion("kind", [
            // Approves a request, or changes the role of someone already in the team.
            z.object({ kind: z.literal("setRole"), userId: z.uuid(), role: z.enum(STAFF_ROLE_CHOICES) }),
            z.object({ kind: z.literal("decline"), requestId: z.uuid() }),
            z.object({ kind: z.literal("remove"), userId: z.uuid() }),
            z.object({
              kind: z.literal("list"),
              name: z.string().trim().min(1).max(120),
              email: z.email().max(200),
              phone: z.string().trim().max(40).optional(),
              role: z.enum(STAFF_ROLE_CHOICES),
            }),
            z.object({ kind: z.literal("unlist"), staffId: z.uuid() }),
          ]),
        }),
        output: Staff,
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          const change = input.change;
          if (change.kind === "setRole") {
            const done = await supabase.rpc("set_team_staff_member", { p_team_id: input.teamId, p_user_id: change.userId, p_role: change.role });
            const refused = refusal(done.error);
            if (refused) throw refused;
            if (done.error) throw done.error;
          } else if (change.kind === "remove") {
            const done = await supabase.rpc("remove_team_staff_member", { p_team_id: input.teamId, p_user_id: change.userId });
            const refused = refusal(done.error);
            if (refused) throw refused;
            if (done.error) throw done.error;
          } else if (change.kind === "decline") {
            const done = await supabase
              .from("staff_requests")
              .update({ status: "rejected", reviewed_at: new Date().toISOString(), reviewed_by: userId })
              .eq("id", change.requestId)
              .eq("team_id", input.teamId)
              .select("id");
            if (done.error) throw done.error;
            if (done.data.length === 0) throw apiError(403, "Only the team's manager can turn down a request");
          } else if (change.kind === "list") {
            // A name on the staff list for someone with no account yet; they are linked when they sign up with this email.
            const done = await supabase.from("team_staff").insert({
              team_id: input.teamId,
              name: change.name,
              email: change.email.toLowerCase(),
              phone: change.phone || null,
              role: change.role.replace(/^team_/, ""),
            });
            if (done.error?.code === "42501") throw apiError(403, "Only the team's manager and coaches can add to the staff list");
            if (done.error) throw done.error;
          } else {
            const row = await supabase.from("team_staff").select("id, user_id").eq("id", change.staffId).eq("team_id", input.teamId).maybeSingle();
            if (row.error) throw row.error;
            if (!row.data) throw apiError(404, "That person is no longer on the list");
            if (row.data.user_id) throw apiError(400, "This person has an account; remove them from the staff instead");
            const done = await supabase.from("team_staff").delete().eq("id", change.staffId).select("id");
            if (done.error) throw done.error;
            if (done.data.length === 0) throw apiError(403, "Only the team's manager and coaches can change the staff list");
          }
          return readStaff(supabase, userId, input.teamId);
        },
      }),
    ),
  },
});
