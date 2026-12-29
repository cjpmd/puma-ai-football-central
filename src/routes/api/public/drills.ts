import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { equipmentOf } from "@/lib/drill-board";
import { nameTaken, takenMessage } from "@/lib/drill-starters";
import { readBoard } from "@/lib/drill-board-schema";

const lines = (value: string[] | null) => (value ?? []).map((line) => line.trim()).filter(Boolean);
const text = (value: string | null) => (value && value.trim() !== "" ? value.trim() : null);

const Lines = z.array(z.string().trim().max(500)).max(40);

export const Drill = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  minutes: z.number().nullable(),
  difficulty: z.string().nullable(),
  ageGroup: z.string().nullable(),
  practiceDesign: z.string().nullable(),
  howToPlay: z.string().nullable(),
  coachTips: z.array(z.string()),
  playerTips: z.array(z.string()),
  variations: z.array(z.string()),
  equipment: z.array(z.string()),
  tags: z.array(z.object({ id: z.uuid(), name: z.string() })),
  hasVideo: z.boolean(),
  // Made by the caller, so theirs to change. Anyone else saves a copy.
  mine: z.boolean(),
  // The drill drawn on the pitch, as JSON; null when nobody has drawn it. Text, because an installed phone app must be able
  // to leave out a drawing it doesn't understand yet without refusing the whole library.
  drawing: z.string().nullable(),
});

export const Route = createFileRoute("/api/public/drills")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listDrills",
        summary: "The drill library the caller may see: the club's shared drills and their own",
        output: z.object({ drills: z.array(Drill) }),
        handler: async ({ supabase, userId }) => {
          const found = await supabase
            .from("drills")
            .select(
              "id, name, description, duration_minutes, difficulty_level, age_group, practice_design, how_to_play, coach_tips, player_tips, variations, equipment, board, created_by, drill_tag_assignments(drill_tags(id, name)), drill_media(id, file_type)",
            )
            .is("archived_at", null)
            .order("name")
            .limit(500);
          if (found.error) throw found.error;
          return {
            drills: found.data.map((drill) => {
              const board = readBoard(drill.board);
              return {
              id: drill.id,
              name: drill.name,
              description: text(drill.description),
              minutes: drill.duration_minutes,
              difficulty: text(drill.difficulty_level),
              ageGroup: text(drill.age_group),
              practiceDesign: text(drill.practice_design),
              howToPlay: text(drill.how_to_play),
              coachTips: lines(drill.coach_tips),
              playerTips: lines(drill.player_tips),
              variations: lines(drill.variations),
              equipment: lines(drill.equipment),
              tags: (drill.drill_tag_assignments ?? []).flatMap((assignment) => (assignment.drill_tags ? [{ id: assignment.drill_tags.id, name: assignment.drill_tags.name }] : [])),
              hasVideo: (drill.drill_media ?? []).length > 0,
              mine: drill.created_by === userId,
              drawing: board ? JSON.stringify(board) : null,
              };
            })
              // Drills with a drawing first: they are the ones that can be watched.
              .sort((a, b) => Number(!!b.drawing) - Number(!!a.drawing)),
          };
        },
      }),
      apiPost({
        name: "saveDrill",
        summary: "Saves a drawn drill: a new one, a change to the caller's own, or their copy of someone else's",
        input: z.object({
          // The drill that was opened to change; null for a new one.
          id: z.uuid().nullable(),
          name: z.string().trim().min(1).max(120),
          minutes: z.number().int().min(1).max(240).nullable(),
          description: z.string().trim().max(4000),
          practiceDesign: z.string().trim().max(4000),
          howToPlay: z.string().trim().max(4000),
          coachTips: Lines,
          variations: Lines,
          // What to bring that isn't in the drawing; the rest is counted from it.
          bring: Lines,
          tagIds: z.array(z.uuid()).max(20),
          // Who a new drill suits, when it was started from a ready-made one. A copy keeps its drill's own.
          ageGroup: z.string().trim().max(40).nullable(),
          drawing: z.string().max(300_000),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          let drawn: unknown;
          try {
            drawn = JSON.parse(input.drawing);
          } catch {
            throw apiError(400, "The drawing couldn't be read");
          }
          const board = readBoard(drawn);
          if (!board) throw apiError(400, "The drawing couldn't be read");
          const was = input.id ? await supabase.from("drills").select("id, name, created_by, age_group, difficulty_level, player_tips, drill_tag_assignments(tag_id)").eq("id", input.id).maybeSingle() : null;
          if (was?.error) throw was.error;
          if (input.id && !was?.data) throw apiError(404, "That drill can't be found. It may have been removed.");
          const before = was?.data ?? null;
          const own = !!before && before.created_by === userId;
          // The drill it came from stays in the library, so a version of it can't go by the same name.
          const taken = nameTaken(input.name, before ? { name: before.name, mine: own } : null);
          if (taken) throw apiError(400, takenMessage(taken));
          const row = {
            name: input.name,
            duration_minutes: input.minutes,
            description: input.description || null,
            practice_design: input.practiceDesign || null,
            how_to_play: input.howToPlay || null,
            coach_tips: lines(input.coachTips),
            variations: lines(input.variations),
            equipment: [...equipmentOf(board), ...lines(input.bring)],
            board: board as unknown as Json,
          };
          const wrote = own
            ? await supabase.from("drills").update(row).eq("id", before.id).select("id").single()
            : await supabase.from("drills").insert({ ...row, created_by: userId, ...(before ? { age_group: before.age_group, difficulty_level: before.difficulty_level, player_tips: before.player_tips } : { age_group: input.ageGroup || null }) }).select("id").single();
          if (wrote.error) throw wrote.error;
          const id = wrote.data.id;
          const had = own ? before.drill_tag_assignments.map((one) => one.tag_id) : [];
          const gone = had.filter((tag) => !input.tagIds.includes(tag));
          const added = input.tagIds.filter((tag) => !had.includes(tag));
          // The drill itself is safe by now, so subjects that fail are left for next time rather than failing the save.
          if (gone.length) {
            const cut = await supabase.from("drill_tag_assignments").delete().eq("drill_id", id).in("tag_id", gone);
            if (cut.error) console.error("Drill subjects failed to save", cut.error.message);
          }
          if (added.length) {
            const put = await supabase.from("drill_tag_assignments").insert(added.map((tag) => ({ drill_id: id, tag_id: tag })));
            if (put.error) console.error("Drill subjects failed to save", put.error.message);
          }
          return { id };
        },
      }),
    ),
  },
});
