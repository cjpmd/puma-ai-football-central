import { z } from "zod/v4";

import { type DrillBoard as Board, MAX_ITEMS, MAX_STEPS } from "./drill-board";

const metres = z.number().min(-20).max(140);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const id = z.string().min(1).max(12);
const place = { id, x: metres, y: metres };

const BoardItem = z.discriminatedUnion("kind", [
  z.object({ ...place, kind: z.literal("player"), team: z.number().int().min(0).max(3), number: z.number().int().min(1).max(99) }),
  z.object({ ...place, kind: z.literal("ball"), on: id.optional() }),
  z.object({ ...place, kind: z.literal("cone"), colour }),
  z.object({ ...place, kind: z.literal("area"), w: z.number().min(1).max(120), h: z.number().min(1).max(120), colour, cones: z.boolean() }),
  z.object({ ...place, kind: z.literal("line"), dx: z.number().min(-120).max(120), dy: z.number().min(-120).max(120), colour, dotted: z.boolean() }),
  z.object({ ...place, kind: z.literal("goal"), size: z.enum(["small", "youth", "full"]), turn: z.number() }),
  z.object({ ...place, kind: z.literal("ladder"), turn: z.number() }),
  z.object({ ...place, kind: z.enum(["mannequin", "pole", "coach"]) }),
]);

const Move = z.object({ x: metres, y: metres, bend: z.number().min(-60).max(60).optional(), on: id.optional() });
const Step = z.object({ id, seconds: z.number().min(0.5).max(20), note: z.string().max(300), moves: z.record(z.string(), Move) });

/** What a saved drawing may hold. */
export const DrillBoard = z.object({
  v: z.literal(1),
  pitch: z.object({ w: z.number().min(5).max(120), h: z.number().min(5).max(90), lines: z.enum(["none", "half", "full"]), grid: z.boolean(), tactic: z.boolean().optional() }),
  teams: z.array(colour).length(4),
  items: z.array(BoardItem).max(MAX_ITEMS),
  steps: z.array(Step).max(MAX_STEPS),
}) satisfies z.ZodType<Board>;

/** A saved drawing, or null when there is none or this build can't read it. */
export function readBoard(value: unknown): Board | null {
  const read = DrillBoard.safeParse(value);
  return read.success ? read.data : null;
}
