import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { readBoard } from "@/lib/drill-board-schema";

const lines = (value: string[] | null) => (value ?? []).map((line) => line.trim()).filter(Boolean);
const text = (value: string | null) => (value && value.trim() !== "" ? value.trim() : null);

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
        handler: async ({ supabase }) => {
          const found = await supabase
            .from("drills")
            .select(
              "id, name, description, duration_minutes, difficulty_level, age_group, practice_design, how_to_play, coach_tips, player_tips, variations, equipment, board, drill_tag_assignments(drill_tags(id, name)), drill_media(id, file_type)",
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
              drawing: board ? JSON.stringify(board) : null,
              };
            })
              // Drills with a drawing first: they are the ones that can be watched.
              .sort((a, b) => Number(!!b.drawing) - Number(!!a.drawing)),
          };
        },
      }),
    ),
  },
});
