import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { isTeamStaff, loadCaller, playerNames } from "@/lib/phone-data.server";
import { planProgress } from "@/lib/phone-rules";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const Plans = z.object({
  playerId: z.uuid(),
  playerName: z.string(),
  // The team's staff set plans as the coach; the player and their family set their own.
  asCoach: z.boolean(),
  plans: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      objective: z.string().nullable(),
      // "coach" when the team's staff set it, "self" when the player or family did.
      setBy: z.string(),
      // Whether the caller may add sessions, mark them or put it away: the coach who set it, the player and their family. Older apps don't read it.
      canChange: z.boolean(),
      status: z.string(),
      startDate: z.string(),
      endDate: z.string(),
      weeklySessions: z.number().nullable(),
      progress: z.object({ done: z.number(), total: z.number(), percent: z.number() }),
      sessions: z.array(
        z.object({
          id: z.uuid(),
          title: z.string(),
          description: z.string().nullable(),
          plannedDate: z.string().nullable(),
          minutes: z.number().nullable(),
          // 1 easy to 5 flat out.
          intensity: z.number(),
          // "home", "pitch" or "gym".
          location: z.string(),
          drills: z.array(z.object({ drillId: z.uuid().nullable(), name: z.string(), minutes: z.number().nullable() })),
          done: z.boolean(),
          doneDate: z.string().nullable(),
        }),
      ),
    }),
  ),
});

/** The player, once the caller is confirmed as staff of their team or linked to them. */
async function loadPlayerFor(supabase: Db, userId: string, playerId: string) {
  const player = await supabase.from("players").select("id, name, team_id").eq("id", playerId).maybeSingle();
  if (player.error) throw player.error;
  if (!player.data) throw apiError(404, "Player not found");
  const caller = await loadCaller(supabase, userId);
  const asCoach = caller.isAdmin || isTeamStaff(caller, player.data.team_id);
  if (!asCoach && !caller.players.some((linked) => linked.id === playerId)) throw apiError(403, "This player's training is not shared with you");
  return { player: player.data, asCoach, changesAll: caller.isAdmin || caller.players.some((linked) => linked.id === playerId) };
}

async function readPlans(supabase: Db, userId: string, playerId: string): Promise<z.input<typeof Plans>> {
  const { player, asCoach, changesAll } = await loadPlayerFor(supabase, userId, playerId);
  const shown = await playerNames(supabase, [player.team_id]);
  const plans = await supabase
    .from("individual_training_plans")
    .select("id, title, objective_text, plan_type, coach_id, status, start_date, end_date, weekly_sessions")
    .eq("player_id", playerId)
    .neq("status", "archived")
    .order("start_date", { ascending: false })
    .limit(50);
  if (plans.error) throw plans.error;
  const planIds = plans.data.map((plan) => plan.id);
  const sessions =
    planIds.length > 0
      ? await supabase
          .from("individual_training_sessions")
          .select("id, plan_id, title, description, planned_date, target_duration_minutes, intensity, location, session_order")
          .in("plan_id", planIds)
          .order("planned_date")
          .order("session_order")
          .limit(1000)
      : { data: [], error: null };
  if (sessions.error) throw sessions.error;
  const sessionIds = sessions.data.map((session) => session.id);
  const [drills, done] =
    sessionIds.length > 0
      ? await Promise.all([
          supabase
            .from("individual_session_drills")
            .select("session_id, drill_id, custom_drill_name, target_duration_minutes, sequence_order, drills(name)")
            .in("session_id", sessionIds)
            .order("sequence_order")
            .limit(1000),
          supabase.from("individual_session_completions").select("session_id, completed, completed_date").in("session_id", sessionIds).eq("player_id", playerId).limit(1000),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];
  if (drills.error) throw drills.error;
  if (done.error) throw done.error;

  return {
    playerId,
    playerName: shown(player),
    asCoach,
    plans: plans.data.map((plan) => {
      const own = sessions.data
        .filter((session) => session.plan_id === plan.id)
        .map((session) => {
          const finished = done.data.find((row) => row.session_id === session.id && row.completed);
          return {
            id: session.id,
            title: session.title,
            description: session.description?.trim() || null,
            plannedDate: session.planned_date,
            minutes: session.target_duration_minutes,
            intensity: session.intensity,
            location: session.location,
            drills: drills.data
              .filter((row) => row.session_id === session.id)
              .map((row) => ({ drillId: row.drill_id, name: row.drills?.name ?? row.custom_drill_name?.trim() ?? "Drill", minutes: row.target_duration_minutes })),
            done: !!finished,
            doneDate: finished?.completed_date ?? null,
          };
        });
      return {
        id: plan.id,
        title: plan.title,
        objective: plan.objective_text?.trim() || null,
        setBy: plan.plan_type,
        canChange: changesAll || plan.coach_id === userId,
        status: plan.status,
        startDate: plan.start_date,
        endDate: plan.end_date,
        weeklySessions: plan.weekly_sessions,
        progress: planProgress(own),
        sessions: own,
      };
    }),
  };
}

const refused = (error: { code?: string } | null) => error?.code === "42501";

export const Route = createFileRoute("/api/public/training-plans")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listTrainingPlans",
        summary: "A player's individual training plans with their sessions and what has been done; staff of the team, or the account linked to the player",
        input: z.object({ playerId: z.uuid() }),
        output: Plans,
        handler: ({ input, supabase, userId }) => readPlans(supabase, userId, input.playerId),
      }),
      apiPost({
        name: "changeTrainingPlan",
        summary: "One change to a player's individual training: a new plan, a new session in a plan, a session marked done or not done, or a plan archived",
        input: z.object({
          playerId: z.uuid(),
          change: z.discriminatedUnion("kind", [
            z.object({
              kind: z.literal("plan"),
              title: z.string().trim().min(1).max(200),
              objective: z.string().trim().max(2000).optional(),
              startDate: Day,
              endDate: Day,
              weeklySessions: z.number().int().min(0).max(14),
            }),
            z.object({
              kind: z.literal("session"),
              planId: z.uuid(),
              title: z.string().trim().min(1).max(200),
              description: z.string().trim().max(2000).optional(),
              plannedDate: Day.optional(),
              minutes: z.number().int().min(0).max(300),
              intensity: z.number().int().min(1).max(5),
              location: z.enum(["home", "pitch", "gym"]),
              drillIds: z.array(z.uuid()).max(30),
            }),
            z.object({
              kind: z.literal("done"),
              sessionId: z.uuid(),
              done: z.boolean(),
              minutes: z.number().int().min(0).max(600).optional(),
              // How hard it felt, 1 to 10.
              effort: z.number().int().min(1).max(10).optional(),
              notes: z.string().trim().max(2000).optional(),
            }),
            z.object({ kind: z.literal("archive"), planId: z.uuid() }),
          ]),
        }),
        output: Plans,
        handler: async ({ input, supabase, userId }) => {
          const { asCoach } = await loadPlayerFor(supabase, userId, input.playerId);
          const change = input.change;
          const ownPlan = async (planId: string) => {
            const plan = await supabase.from("individual_training_plans").select("id").eq("id", planId).eq("player_id", input.playerId).maybeSingle();
            if (plan.error) throw plan.error;
            if (!plan.data) throw apiError(404, "Plan not found");
          };

          if (change.kind === "plan") {
            if (change.endDate < change.startDate) throw apiError(400, "The plan ends before it starts");
            const created = await supabase.from("individual_training_plans").insert({
              player_id: input.playerId,
              title: change.title,
              objective_text: change.objective || null,
              start_date: change.startDate,
              end_date: change.endDate,
              weekly_sessions: change.weeklySessions,
              plan_type: asCoach ? "coach" : "self",
              status: "active",
              visibility: asCoach ? "teamStaff" : "coach",
              coach_id: asCoach ? userId : null,
              created_by: userId,
            });
            if (refused(created.error)) throw apiError(403, "You can't set a plan for this player");
            if (created.error) throw created.error;
          } else if (change.kind === "session") {
            await ownPlan(change.planId);
            const count = await supabase.from("individual_training_sessions").select("id", { count: "exact", head: true }).eq("plan_id", change.planId);
            const created = await supabase
              .from("individual_training_sessions")
              .insert({
                plan_id: change.planId,
                title: change.title,
                description: change.description || null,
                planned_date: change.plannedDate ?? null,
                target_duration_minutes: change.minutes,
                intensity: change.intensity,
                location: change.location,
                session_order: (count.count ?? 0) + 1,
              })
              .select("id")
              .single();
            if (refused(created.error)) throw apiError(403, "You can't change this plan");
            if (created.error) throw created.error;
            if (change.drillIds.length > 0) {
              const added = await supabase
                .from("individual_session_drills")
                .insert(change.drillIds.map((drillId, index) => ({ session_id: created.data.id, drill_id: drillId, sequence_order: index + 1 })));
              if (added.error) throw added.error;
            }
          } else if (change.kind === "done") {
            const session = await supabase.from("individual_training_sessions").select("id, plan_id").eq("id", change.sessionId).maybeSingle();
            if (session.error) throw session.error;
            if (!session.data) throw apiError(404, "Session not found");
            await ownPlan(session.data.plan_id);
            const cleared = await supabase.from("individual_session_completions").delete().eq("session_id", change.sessionId).eq("player_id", input.playerId);
            if (cleared.error) throw cleared.error;
            if (change.done) {
              const marked = await supabase.from("individual_session_completions").insert({
                session_id: change.sessionId,
                player_id: input.playerId,
                completed: true,
                actual_duration_minutes: change.minutes ?? null,
                rpe: change.effort ?? null,
                notes: change.notes || null,
              });
              if (refused(marked.error)) throw apiError(403, "You can't record this session");
              if (marked.error) throw marked.error;
            }
          } else {
            await ownPlan(change.planId);
            const archived = await supabase.from("individual_training_plans").update({ status: "archived" }).eq("id", change.planId).select("id");
            if (archived.error) throw archived.error;
            if (archived.data.length === 0) throw apiError(403, "You can't change this plan");
          }
          return readPlans(supabase, userId, input.playerId);
        },
      }),
    ),
  },
});
