import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { readBoard } from "@/lib/drill-board-schema";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { buildTactic, formatFor, GROUPS, type Jobs, READY, shapesFor, TACTIC_FORMATS } from "@/lib/tactics";
import { changeInMatch, loadOneInMatch, loadTactics, readJobs, removeTactic, saveTactic } from "@/lib/tactics-data";

export const TacticJobs = z.object({ gk: z.string().max(300).optional(), def: z.string().max(300).optional(), mid: z.string().max(300).optional(), fwd: z.string().max(300).optional() });
const Tactic = z.object({
  // A ready-made one's own word, or the id of one the team saved.
  id: z.string(),
  name: z.string(),
  message: z.string(),
  jobs: TacticJobs,
  shape: z.string().nullable(),
  // The tactic drawn on the pitch, as JSON. Text, so an installed app can leave out one it doesn't understand yet.
  drawing: z.string(),
});

export const Route = createFileRoute("/api/public/tactics")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listTactics",
        summary: "The ready-made tactics laid out in the shapes asked for, and the ones the team has made; the team's staff only",
        input: z.object({ teamId: z.uuid(), format: z.string().max(20).optional(), ours: z.string().max(20).optional(), theirs: z.string().max(20).optional() }),
        output: z.object({
          formats: z.array(z.string()),
          format: z.string(),
          shapes: z.array(z.object({ id: z.string(), name: z.string() })),
          ours: z.string(),
          theirs: z.string(),
          groups: z.array(z.object({ name: z.string(), tactics: z.array(Tactic) })),
          own: z.array(Tactic),
          // Both teams in their shapes and nobody moving yet, to draw from.
          blank: z.string(),
        }),
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          const [team, own] = await Promise.all([supabase.from("teams").select("game_format").eq("id", input.teamId).maybeSingle(), loadTactics(supabase, input.teamId)]);
          if (team.error) throw team.error;
          const format = formatFor(input.format ?? team.data?.game_format);
          const shapes = shapesFor(format).map(({ id, name }) => ({ id, name }));
          const known = (id: string | undefined) => shapes.find((one) => one.id === id)?.id ?? shapes[0]!.id;
          const ours = known(input.ours);
          const theirs = known(input.theirs);
          return {
            formats: [...TACTIC_FORMATS],
            format,
            shapes,
            ours,
            theirs,
            groups: GROUPS.map((name, group) => ({
              name,
              tactics: READY.filter((one) => one.group === group).map((one) => ({ id: one.id, name: one.name, message: one.message, jobs: one.jobs, shape: ours, drawing: JSON.stringify(buildTactic(one, format, ours, theirs)) })),
            })),
            own: own.map((one) => ({ id: one.id, name: one.name, message: one.message, jobs: one.jobs, shape: one.shape, drawing: JSON.stringify(one.board) })),
            blank: JSON.stringify(buildTactic(null, format, ours, theirs)),
          };
        },
      }),
      apiPost({
        name: "saveTactic",
        summary: "Saves a drawn tactic: one of the team's own, new or changed, or a match's own copy; the team's staff only",
        input: z.object({
          teamId: z.uuid(),
          // One the team has, to change. Null for a new one.
          id: z.uuid().nullable(),
          // A match's own copy, to change in place of the team's.
          matchTacticId: z.uuid().nullable(),
          name: z.string().trim().min(1).max(120),
          message: z.string().trim().max(600),
          jobs: TacticJobs,
          format: z.string().max(20).nullable(),
          shape: z.string().max(20).nullable(),
          drawing: z.string().max(300_000),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          let drawn: unknown;
          try {
            drawn = JSON.parse(input.drawing);
          } catch {
            throw apiError(400, "The drawing couldn't be read");
          }
          const board = readBoard(drawn);
          if (!board) throw apiError(400, "The drawing couldn't be read");
          const draft = { name: input.name, message: input.message, jobs: readJobs(input.jobs) as Jobs, format: input.format, shape: input.shape, board };
          if (input.matchTacticId) {
            if (!(await loadOneInMatch(supabase, input.matchTacticId))) throw apiError(404, "That tactic can't be found. It may have been taken out.");
            await changeInMatch(supabase, input.matchTacticId, { draft });
            return { id: input.matchTacticId };
          }
          return { id: await saveTactic(supabase, input.teamId, draft, input.id) };
        },
      }),
      apiDelete({
        name: "removeTactic",
        summary: "Removes one of the team's own tactics; matches it was added to keep their copy",
        input: z.object({ teamId: z.uuid(), id: z.uuid() }),
        output: z.object({ removed: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          requireTeamStaff(await loadCaller(supabase, userId), input.teamId);
          await removeTactic(supabase, input.id);
          return { removed: true };
        },
      }),
    ),
  },
});
