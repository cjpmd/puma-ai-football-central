import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { SessionCare } from "@/lib/api-schemas/session-care";
import { dayFromToday, isTeamStaff, loadCaller, playerNames, requireEventAccess, requireTeamStaff } from "@/lib/phone-data.server";
import { associationLabel, nationOf } from "@/lib/nations";
import { headingAdvice, headingLimit, samePeriod, squadAge, warmUpFor, warmUps } from "@/lib/session-care";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];
const shift = (day: string, by: number) => new Date(Date.parse(day) + by * 86_400_000).toISOString().slice(0, 10);

async function read(supabase: Db, userId: string, eventId: string): Promise<z.input<typeof SessionCare>> {
  const event = await supabase.from("events").select("id, team_id, date, teams!events_team_id_fkey(age_group, club_id)").eq("id", eventId).maybeSingle();
  if (event.error) throw event.error;
  if (!event.data) throw apiError(404, "Event not found");
  const { team_id: teamId, date } = event.data;
  const caller = await loadCaller(supabase, userId);
  requireEventAccess(caller, { id: eventId, team_id: teamId });
  const canEdit = caller.isAdmin || isTeamStaff(caller, teamId);
  const [mine, near, past, elsewhere, written] = await Promise.all([
    supabase.from("session_care").select("headers_each, warm_up, warm_up_done, warm_up_plan").eq("event_id", eventId).maybeSingle(),
    canEdit ? supabase.from("events").select("id, date, event_type, session_care(headers_each)").eq("team_id", teamId).neq("id", eventId).gte("date", shift(date, -31)).lte("date", shift(date, 31)).limit(200) : null,
    canEdit ? supabase.from("events").select("id, session_care(warm_up_done)").eq("team_id", teamId).eq("event_type", "training").lte("date", date < dayFromToday(0) ? date : dayFromToday(0)).order("date", { ascending: false }).limit(10) : null,
    canEdit ? supabase.rpc("heading_elsewhere", { p_event: eventId }) : null,
    canEdit
      ? supabase.from("events").select("id, session_care!inner(warm_up_plan)").eq("team_id", teamId).neq("id", eventId).lte("date", date).not("session_care.warm_up_plan", "is", null).order("date", { ascending: false }).order("id").limit(1)
      : null,
  ]);
  const failed = mine.error ?? near?.error ?? past?.error ?? elsewhere?.error ?? written?.error;
  if (failed) throw failed;
  const clubId = event.data.teams?.club_id;
  const club = clubId ? await supabase.from("clubs").select("nation").eq("id", clubId).maybeSingle() : null;
  if (club?.error) throw club.error;
  const nation = nationOf(club?.data?.nation);
  const age = squadAge(event.data.teams?.age_group, date, nation);
  const limit = age === null ? null : headingLimit(age, nation);
  const every = limit?.every ?? "week";
  // An event has one row of care, which the database client may hand over on its own or in a list.
  const care = <T,>(row: T | T[] | null): T | null => (Array.isArray(row) ? (row[0] ?? null) : row);
  const others = (near?.data ?? []).filter((other) => care(other.session_care)?.headers_each).map((other) => other.date);
  const matches = (near?.data ?? []).filter((other) => ["match", "fixture", "friendly"].includes(other.event_type)).map((other) => other.date);
  const already = [...new Set((elsewhere?.data ?? []).filter((row) => samePeriod(every, date, row.day)).map((row) => row.player_id))];
  let alreadyNames: string[] = [];
  if (already.length > 0) {
    const [named, players] = await Promise.all([playerNames(supabase, [teamId]), supabase.from("players").select("id, name, team_id").in("id", already)]);
    if (players.error) throw players.error;
    alreadyNames = players.data.map(named).sort((a, b) => a.localeCompare(b));
  }
  const headers = mine.data?.headers_each ?? null;
  return {
    canEdit,
    headers,
    warmUp: (mine.data?.warm_up ?? null) as (typeof warmUps)[number] | null,
    warmUpDone: mine.data?.warm_up_done ?? false,
    warmUpPlan: mine.data?.warm_up === "own" ? (mine.data.warm_up_plan ?? "") : "",
    lastWarmUpPlan: care(written?.data?.[0]?.session_care ?? null)?.warm_up_plan ?? null,
    age,
    limitWords: limit ? `${limit.words}${nation ? "" : " Your club hasn't said which nation it plays in, so these are Scotland's."}` : null,
    limitFrom: associationLabel[nation ?? "scotland"],
    noHeading: limit?.none ?? false,
    suggested: limit?.headers ?? null,
    day: date,
    others,
    matches,
    advice: canEdit ? headingAdvice({ age, day: date, headers, others, matches, nation }) : [],
    every,
    already: alreadyNames,
    warmUpWords: warmUpFor(age),
    warmUps: { done: (past?.data ?? []).filter((row) => care(row.session_care)?.warm_up_done).length, of: past?.data?.length ?? 0 },
  };
}

export const Route = createFileRoute("/api/public/session-care")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSessionCare",
        summary: "The care taken in a training session: its warm-up and any heading practice. Staff also get their association's limit for the squad's age, what goes against it, and which players have headed with another team",
        input: z.object({ eventId: z.uuid() }),
        output: SessionCare,
        handler: ({ input, supabase, userId }) => read(supabase, userId, input.eventId),
      }),
      apiPost({
        name: "saveSessionCare",
        summary: "Saves a session's warm-up and heading practice; the team's staff only. Going over a limit is said and never refused",
        input: z.object({ eventId: z.uuid(), headers: z.number().int().min(1).max(99).nullable(), warmUp: z.enum(warmUps).nullable(), warmUpDone: z.boolean(), /* Left out by an app that doesn't know it: the words stay as they are. */ warmUpPlan: z.string().trim().max(1000).optional() }),
        output: SessionCare,
        handler: async ({ input, supabase, userId }) => {
          const event = await supabase.from("events").select("team_id").eq("id", input.eventId).maybeSingle();
          if (event.error) throw event.error;
          if (!event.data) throw apiError(404, "Event not found");
          requireTeamStaff(await loadCaller(supabase, userId), event.data.team_id);
          const saved = await supabase.from("session_care").upsert({ event_id: input.eventId, headers_each: input.headers, warm_up: input.warmUp, warm_up_done: input.warmUp !== null && input.warmUpDone, ...(input.warmUpPlan === undefined ? {} : { warm_up_plan: input.warmUpPlan || null }) });
          if (saved.error) throw saved.error;
          return read(supabase, userId, input.eventId);
        },
      }),
    ),
  },
});
