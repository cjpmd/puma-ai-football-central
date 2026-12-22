import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { isTeamStaff, loadCaller, requireTeamAccess, requireTeamStaff } from "@/lib/phone-data.server";
import { sessionPlanProblem } from "@/lib/phone-rules";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Plan = z.object({
  eventId: z.uuid(),
  title: z.string(),
  date: z.string(),
  // The team's staff may change the plan; everyone in the team may read it.
  canEdit: z.boolean(),
  objectives: z.string(),
  // "low", "medium" or "high"; null when not set.
  intensity: z.string().nullable(),
  totalMinutes: z.number(),
  drills: z.array(z.object({ drillId: z.uuid().nullable(), name: z.string(), minutes: z.number(), notes: z.string() })),
});

async function loadPlan(supabase: Db, userId: string, eventId: string, staffOnly: boolean) {
  const event = await supabase.from("events").select("id, team_id, title, date").eq("id", eventId).maybeSingle();
  if (event.error) throw event.error;
  if (!event.data) throw apiError(404, "Event not found");
  const caller = await loadCaller(supabase, userId);
  if (staffOnly) requireTeamStaff(caller, event.data.team_id);
  else requireTeamAccess(caller, event.data.team_id);
  const session = await supabase.from("training_sessions").select("id, session_objectives, session_intensity").eq("event_id", eventId).order("created_at").limit(1).maybeSingle();
  if (session.error) throw session.error;
  return { event: event.data, session: session.data, canEdit: caller.isAdmin || isTeamStaff(caller, event.data.team_id) };
}

async function readPlan(supabase: Db, userId: string, eventId: string): Promise<z.input<typeof Plan>> {
  const { event, session, canEdit } = await loadPlan(supabase, userId, eventId, false);
  const rows = session
    ? await supabase
        .from("training_session_drills")
        .select("drill_id, custom_drill_name, duration_minutes, notes, sequence_order, drills(name)")
        .eq("training_session_id", session.id)
        .order("sequence_order")
    : { data: [], error: null };
  if (rows.error) throw rows.error;
  const drills = rows.data.map((row) => ({
    drillId: row.drill_id,
    name: row.drills?.name ?? row.custom_drill_name?.trim() ?? "Drill",
    minutes: row.duration_minutes,
    notes: row.notes ?? "",
  }));
  return {
    eventId,
    title: event.title,
    date: event.date,
    canEdit,
    objectives: session?.session_objectives ?? "",
    intensity: session?.session_intensity ?? null,
    totalMinutes: drills.reduce((sum, drill) => sum + drill.minutes, 0),
    drills,
  };
}

export const Route = createFileRoute("/api/public/session-plan")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getSessionPlan",
        summary: "The plan for a training session: what it is for, how hard, and its drills in order",
        input: z.object({ eventId: z.uuid() }),
        output: Plan,
        handler: ({ input, supabase, userId }) => readPlan(supabase, userId, input.eventId),
      }),
      apiPost({
        name: "saveSessionPlan",
        summary: "Saves the plan for a training session; the team's staff only",
        input: z.object({
          eventId: z.uuid(),
          objectives: z.string().trim().max(4000),
          intensity: z.enum(["low", "medium", "high"]).nullable(),
          drills: z
            .array(z.object({ drillId: z.uuid().nullable(), name: z.string().trim().max(200), minutes: z.number().int().min(1).max(180), notes: z.string().trim().max(2000) }))
            .max(40),
        }),
        output: Plan,
        handler: async ({ input, supabase, userId }) => {
          const { event, session } = await loadPlan(supabase, userId, input.eventId, true);
          const problem = sessionPlanProblem(input.drills);
          if (problem) throw apiError(400, problem);
          const fields = {
            session_objectives: input.objectives,
            session_intensity: input.intensity,
            total_duration_minutes: input.drills.reduce((sum, drill) => sum + drill.minutes, 0),
          };
          let sessionId = session?.id;
          if (sessionId) {
            const changed = await supabase.from("training_sessions").update(fields).eq("id", sessionId);
            if (changed.error) throw changed.error;
          } else {
            const created = await supabase.from("training_sessions").insert({ ...fields, event_id: input.eventId, team_id: event.team_id }).select("id").single();
            if (created.error?.code === "42501") throw apiError(403, "Only members of the team can plan its sessions");
            if (created.error) throw created.error;
            sessionId = created.data.id;
          }
          const cleared = await supabase.from("training_session_drills").delete().eq("training_session_id", sessionId);
          if (cleared.error) throw cleared.error;
          if (input.drills.length > 0) {
            const added = await supabase.from("training_session_drills").insert(
              input.drills.map((drill, index) => ({
                training_session_id: sessionId,
                drill_id: drill.drillId,
                custom_drill_name: drill.drillId ? null : drill.name,
                sequence_order: index + 1,
                duration_minutes: drill.minutes,
                notes: drill.notes || null,
              })),
            );
            if (added.error) throw added.error;
          }
          return readPlan(supabase, userId, input.eventId);
        },
      }),
    ),
  },
});
