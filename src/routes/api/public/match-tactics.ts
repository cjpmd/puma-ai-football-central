import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { readBoard } from "@/lib/drill-board-schema";
import { isTeamStaff, loadCaller, playerNames, requireEventAccess } from "@/lib/phone-data.server";
import { isMatchType } from "@/lib/phone-rules";
import { dress, lineOf, LINES, wear } from "@/lib/tactics";
import { addToMatch, changeInMatch, FROM, loadMatchPlan, orderInMatch, readJobs, redrawInMatch, setFrom, takeFromMatch, toRedraw } from "@/lib/tactics-data";

const From = z.enum(["now", "evening", "meeting"]);

export const Route = createFileRoute("/api/public/match-tactics")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMatchTactics",
        summary: "A match's tactics: all of them for the team's staff, and for players and parents the ones that are shared",
        input: z.object({ eventId: z.uuid() }),
        output: z.object({
          title: z.string(),
          teamId: z.uuid(),
          canManage: z.boolean(),
          format: z.string(),
          // The formation of the picked team, which the names come from. Null when the caller may not see it, or nobody is picked.
          lineupShape: z.string().nullable(),
          // Ready-made tactics nobody has changed that are drawn in another shape than the line-up's, for the staff to redraw.
          toRedraw: z.number(),
          from: From,
          fromChoices: z.array(z.object({ value: From, label: z.string() })),
          tactics: z.array(
            z.object({
              id: z.uuid(),
              name: z.string(),
              message: z.string(),
              jobs: z.array(z.object({ line: z.string(), name: z.string(), text: z.string() })),
              shape: z.string().nullable(),
              shared: z.boolean(),
              // As it was drawn, to change; and as it is shown, with the line-up's squad numbers on the shirts.
              drawing: z.string(),
              shown: z.string(),
              // First names by shirt, only while the caller may see the line-up.
              names: z.record(z.string(), z.string()),
              // The caller's own shirts, and what each is to do.
              mine: z.array(z.string()),
              ownJobs: z.array(z.object({ name: z.string().nullable(), line: z.string(), text: z.string() })),
            }),
          ),
        }),
        handler: async ({ input, supabase, userId }) => {
          const event = await supabase.from("events").select("id, team_id, event_type").eq("id", input.eventId).maybeSingle();
          if (event.error) throw event.error;
          if (!event.data) throw apiError(404, "Event not found");
          const caller = await loadCaller(supabase, userId);
          requireEventAccess(caller, event.data);
          const plan = await loadMatchPlan(supabase, input.eventId, caller.players.map((player) => player.id), await playerNames(supabase, [event.data.team_id], "picking"));
          if (!plan) throw apiError(404, "Event not found");
          return {
            title: plan.event.opponent ? `v ${plan.event.opponent}` : plan.event.title,
            teamId: plan.event.teamId,
            canManage: plan.manages && (caller.isAdmin || isTeamStaff(caller, plan.event.teamId)),
            format: plan.format,
            lineupShape: plan.lineup?.shape ?? null,
            toRedraw: plan.manages ? toRedraw(plan).length : 0,
            from: plan.from,
            fromChoices: FROM.map((one) => ({ ...one })),
            tactics: plan.tactics.map((tactic) => {
              const { board, names, mine } = dress(tactic.board, tactic.shape, plan.lineup, plan.kit);
              return {
                id: tactic.id,
                name: tactic.name,
                message: tactic.message,
                jobs: LINES.flatMap(({ key, name }) => (tactic.jobs[key] ? [{ line: key, name, text: tactic.jobs[key] }] : [])),
                shape: tactic.shape,
                shared: tactic.shared,
                drawing: JSON.stringify(wear(tactic.board, plan.kit)),
                shown: JSON.stringify(board),
                names,
                mine,
                ownJobs: mine.flatMap((id) => {
                  const line = lineOf(plan.format, tactic.shape!, Number(id.slice(1)));
                  return tactic.jobs[line] ? [{ name: names[id] ?? null, line, text: tactic.jobs[line] }] : [];
                }),
              };
            }),
          };
        },
      }),
      apiPost({
        name: "changeMatchTactics",
        summary: "Adds a tactic to a match, words it, shares it with players and parents, moves it or takes it out; the team's staff only",
        input: z.object({
          eventId: z.uuid(),
          change: z.discriminatedUnion("kind", [
            z.object({
              kind: z.literal("add"),
              name: z.string().trim().min(1).max(120),
              message: z.string().trim().max(600),
              jobs: z.object({ gk: z.string().max(300).optional(), def: z.string().max(300).optional(), mid: z.string().max(300).optional(), fwd: z.string().max(300).optional() }),
              format: z.string().max(20).nullable(),
              shape: z.string().max(20).nullable(),
              // A ready-made one as it came, and the shape it faces, so it can be redrawn for the line-up. Null once changed.
              ready: z.string().max(40).nullable(),
              against: z.string().max(20).nullable(),
              drawing: z.string().max(300_000),
            }),
            z.object({ kind: z.literal("message"), id: z.uuid(), message: z.string().trim().max(600) }),
            z.object({ kind: z.literal("share"), id: z.uuid(), shared: z.boolean() }),
            z.object({ kind: z.literal("order"), ids: z.array(z.uuid()).max(50) }),
            z.object({ kind: z.literal("takeOut"), id: z.uuid() }),
            z.object({ kind: z.literal("redraw") }),
            z.object({ kind: z.literal("from"), from: From }),
          ]),
        }),
        output: z.object({ saved: z.boolean() }),
        handler: async ({ input: { eventId, change }, supabase }) => {
          const [event, level] = await Promise.all([supabase.from("events").select("event_type").eq("id", eventId).maybeSingle(), supabase.rpc("match_plan_level", { p_event: eventId })]);
          if (event.error) throw event.error;
          if (level.error) throw level.error;
          if (!event.data) throw apiError(404, "Event not found");
          if (level.data !== 3) throw apiError(403, "Only the team's staff can do this");
          if (!isMatchType(event.data.event_type)) throw apiError(400, "Tactics are for matches");
          if (change.kind === "add") {
            let drawn: unknown;
            try {
              drawn = JSON.parse(change.drawing);
            } catch {
              throw apiError(400, "The drawing couldn't be read");
            }
            const board = readBoard(drawn);
            if (!board) throw apiError(400, "The drawing couldn't be read");
            await addToMatch(supabase, eventId, { name: change.name, message: change.message, jobs: readJobs(change.jobs), format: change.format, shape: change.shape, ready: change.ready, against: change.against, board });
          } else if (change.kind === "message") await changeInMatch(supabase, change.id, { message: change.message });
          else if (change.kind === "share") await changeInMatch(supabase, change.id, { shared: change.shared });
          else if (change.kind === "order") await orderInMatch(supabase, change.ids);
          else if (change.kind === "redraw") {
            const plan = await loadMatchPlan(supabase, eventId, [], (player) => player.id);
            if (plan) await redrawInMatch(supabase, plan);
          } else if (change.kind === "takeOut") await takeFromMatch(supabase, change.id);
          else await setFrom(supabase, eventId, change.from);
          return { saved: true };
        },
      }),
    ),
  },
});
