// A drill drawn on the pitch and set moving. Pure data and geometry: no React and no platform code, so the phone can use
// the same file. Every place is in metres from the top left corner of the area, so a 10 metre pass is drawn as one.
import { z } from "zod/v4";

export const MAX_ITEMS = 80;
export const MAX_STEPS = 20;

export interface Vec {
  x: number;
  y: number;
}

const metres = z.number().min(-20).max(140);
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const id = z.string().min(1).max(12);
const place = { id, x: metres, y: metres };

const Player = z.object({ ...place, kind: z.literal("player"), team: z.number().int().min(0).max(3), number: z.number().int().min(1).max(99) });
/** `on` is the player who has it at their feet; x and y are then only where it goes if that player is taken away. */
const Ball = z.object({ ...place, kind: z.literal("ball"), on: id.optional() });
const Cone = z.object({ ...place, kind: z.literal("cone"), colour });
const Area = z.object({ ...place, kind: z.literal("area"), w: z.number().min(1).max(120), h: z.number().min(1).max(120), colour, cones: z.boolean() });
/** A line marked on the grass, from its place to `dx`, `dy` metres away: a halfway line, a channel or an offside line. */
const Line = z.object({ ...place, kind: z.literal("line"), dx: z.number().min(-120).max(120), dy: z.number().min(-120).max(120), colour, dotted: z.boolean() });
const Goal = z.object({ ...place, kind: z.literal("goal"), size: z.enum(["small", "youth", "full"]), turn: z.number() });
const Ladder = z.object({ ...place, kind: z.literal("ladder"), turn: z.number() });
const Plain = z.object({ ...place, kind: z.enum(["mannequin", "pole", "coach"]) });

const BoardItem = z.discriminatedUnion("kind", [Player, Ball, Cone, Area, Line, Goal, Ladder, Plain]);
export type BoardItem = z.infer<typeof BoardItem>;
export type ItemKind = BoardItem["kind"];

/** Where something ends up. `bend` curves the way there, in metres to its left. A ball with `on` goes to that player, wherever they run. */
const Move = z.object({ x: metres, y: metres, bend: z.number().min(-60).max(60).optional(), on: id.optional() });
export type Move = z.infer<typeof Move>;

const Step = z.object({ id, seconds: z.number().min(0.5).max(20), note: z.string().max(300), moves: z.record(z.string(), Move) });
export type Step = z.infer<typeof Step>;

export const DrillBoard = z.object({
  v: z.literal(1),
  pitch: z.object({ w: z.number().min(5).max(120), h: z.number().min(5).max(90), lines: z.enum(["none", "half", "full"]), grid: z.boolean() }),
  /** Shirt colours, by the player's team number. */
  teams: z.array(colour).length(4),
  items: z.array(BoardItem).max(MAX_ITEMS),
  steps: z.array(Step).max(MAX_STEPS),
});
export type DrillBoard = z.infer<typeof DrillBoard>;

export const TEAM_NAMES = ["Team A", "Team B", "Neutrals", "Keepers"] as const;
export const COLOURS = ["#2563eb", "#dc2626", "#facc15", "#16a34a", "#f97316", "#9333ea", "#111827", "#ffffff"] as const;
export const GOALS = {
  small: { name: "Small", w: 2, h: 1, d: 0.8 },
  youth: { name: "Youth", w: 4.88, h: 1.83, d: 1.4 },
  full: { name: "Full size", w: 7.32, h: 2.44, d: 2 },
} as const;

/** A saved drawing, or null when there is none or this build can't read it. */
export function readBoard(value: unknown): DrillBoard | null {
  const read = DrillBoard.safeParse(value);
  return read.success ? read.data : null;
}

export const newId = () => Math.random().toString(36).slice(2, 9);

export const emptyBoard = (w = 30, h = 20): DrillBoard => ({
  v: 1,
  pitch: { w, h, lines: "none", grid: false },
  teams: [COLOURS[0], COLOURS[1], COLOURS[2], COLOURS[3]],
  items: [],
  steps: [],
});

/** How big a shirt is drawn, in metres. Bigger on a bigger area, or nobody could see or touch it. */
export const tokenSize = (board: DrillBoard) => Math.max(board.pitch.w, board.pitch.h) * 0.066;

const round = (n: number) => Math.round(n * 100) / 100;
export const inside = (board: DrillBoard, at: Vec): Vec => ({
  x: round(Math.min(board.pitch.w, Math.max(0, at.x))),
  y: round(Math.min(board.pitch.h, Math.max(0, at.y))),
});
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/* ---------- where everything is ---------- */

export const canMove = (item: BoardItem) => item.kind === "player" || item.kind === "ball" || item.kind === "coach";

export interface Spot extends Vec {
  on?: string | undefined;
}
export type Spots = Record<string, Spot>;

const atFeet = (board: DrillBoard, holder: Vec): Vec => {
  const gap = tokenSize(board) * 0.42;
  return { x: holder.x + gap, y: holder.y + gap };
};

/** Puts each held ball at its holder's feet. */
function settle(board: DrillBoard, spots: Spots): Spots {
  for (const item of board.items) {
    const spot = spots[item.id];
    if (item.kind !== "ball" || !spot?.on) continue;
    const holder = spots[spot.on];
    if (holder) Object.assign(spot, atFeet(board, holder));
    else delete spot.on;
  }
  return spots;
}

/** Where everything is once the first `done` steps are over; 0 is the set-up. */
export function spotsAfter(board: DrillBoard, done: number): Spots {
  const spots: Spots = {};
  for (const item of board.items) spots[item.id] = { x: item.x, y: item.y, on: item.kind === "ball" ? item.on : undefined };
  settle(board, spots);
  for (const step of board.steps.slice(0, done)) {
    for (const [key, move] of Object.entries(step.moves)) if (spots[key]) spots[key] = { x: move.x, y: move.y, on: move.on };
    settle(board, spots);
  }
  return spots;
}

export function along(from: Vec, to: Vec, bend: number, t: number): Vec {
  const length = distance(from, to) || 1;
  // The control point stands twice as far out as the curve reaches.
  const cx = (from.x + to.x) / 2 + ((to.y - from.y) / length) * bend * 2;
  const cy = (from.y + to.y) / 2 - ((to.x - from.x) / length) * bend * 2;
  const u = 1 - t;
  return { x: u * u * from.x + 2 * u * t * cx + t * t * to.x, y: u * u * from.y + 2 * u * t * cy + t * t * to.y };
}

/** How far a dragged handle bends the line between two places. */
export function bendTo(from: Vec, to: Vec, handle: Vec): number {
  const length = distance(from, to) || 1;
  const bend = ((handle.x - (from.x + to.x) / 2) * (to.y - from.y) - (handle.y - (from.y + to.y) / 2) * (to.x - from.x)) / length;
  return Math.abs(bend) < length * 0.04 ? 0 : round(Math.max(-60, Math.min(60, bend)));
}

const run = (t: number) => t * t * (3 - 2 * t);
const kick = (t: number) => 1 - (1 - t) ** 1.7;

/** Where everything is part of the way (0 to 1) through a step. */
export function spotsDuring(board: DrillBoard, index: number, part: number): Spots {
  const step = board.steps[index];
  if (!step) return spotsAfter(board, board.steps.length);
  const from = spotsAfter(board, index);
  const to = spotsAfter(board, index + 1);
  const spots: Spots = {};
  for (const item of board.items) {
    const start = from[item.id]!;
    const end = to[item.id]!;
    const move = step.moves[item.id];
    if (!move) {
      spots[item.id] = { ...start };
      continue;
    }
    spots[item.id] = { ...along(start, end, move.bend ?? 0, item.kind === "ball" ? kick(part) : run(part)), on: undefined };
  }
  return settle(board, spots);
}

export const playingTime = (board: DrillBoard) => board.steps.reduce((sum, step) => sum + step.seconds, 0);

export function spotsAt(board: DrillBoard, seconds: number): { spots: Spots; step: number } {
  let left = seconds;
  for (const [index, step] of board.steps.entries()) {
    if (left < step.seconds) return { spots: spotsDuring(board, index, Math.max(0, left / step.seconds)), step: index };
    left -= step.seconds;
  }
  return { spots: spotsAfter(board, board.steps.length), step: Math.max(0, board.steps.length - 1) };
}

/* ---------- the lines coaches draw ---------- */

export interface Path {
  item: string;
  step: number;
  /** A run is dashed, a dribble is a wave and a pass is a plain line, as in coaching manuals. */
  kind: "run" | "dribble" | "pass";
  points: Vec[];
  /** Halfway along, where a handle to bend it goes. */
  middle: Vec;
}

export function pathsOf(board: DrillBoard, index: number): Path[] {
  const step = board.steps[index];
  if (!step) return [];
  const from = spotsAfter(board, index);
  const to = spotsAfter(board, index + 1);
  const size = tokenSize(board);
  return Object.entries(step.moves).flatMap(([key, move]) => {
    const item = board.items.find((one) => one.id === key);
    const start = from[key];
    const end = to[key];
    if (!item || !start || !end || distance(start, end) < 0.3) return [];
    const carrying = item.kind === "player" && board.items.some((ball) => ball.kind === "ball" && from[ball.id]?.on === key && !step.moves[ball.id]);
    const kind = item.kind === "ball" ? "pass" : carrying ? "dribble" : "run";
    const points = Array.from({ length: 41 }, (_, i) => along(start, end, move.bend ?? 0, i / 40));
    // Stops short of the shirt it leads to, so the arrow head can be seen.
    const gap = item.kind === "ball" && !move.on ? size * 0.25 : size * 0.5;
    const shown = points.filter((point) => distance(point, end) > gap);
    const line = shown.length > 1 ? shown : points;
    return [{ item: key, step: index, kind, points: kind === "dribble" ? wave(line, size * 0.13, size * 0.55) : line, middle: along(start, end, move.bend ?? 0, 0.5) } satisfies Path];
  });
}

function wave(points: Vec[], height: number, length: number): Vec[] {
  let travelled = 0;
  const total = points.reduce((sum, point, i) => (i ? sum + distance(points[i - 1]!, point) : 0), 0);
  const waves = Math.max(1, Math.round((total * 0.82) / length));
  const out: Vec[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const gap = distance(a, b) || 1;
    for (let part = 0; part < 6; part++) {
      const done = (travelled + (gap * part) / 6) / (total * 0.82);
      const off = done < 1 ? Math.sin(done * waves * Math.PI * 2) * height : 0;
      out.push({ x: a.x + ((b.x - a.x) * part) / 6 + ((b.y - a.y) / gap) * off, y: a.y + ((b.y - a.y) * part) / 6 - ((b.x - a.x) / gap) * off });
    }
    travelled += gap;
  }
  return [...out, points[points.length - 1]!];
}

/* ---------- changing it ---------- */

const without = <T>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([one]) => one !== key));

/** The player a ball dropped here is meant for. */
export function playerNear(board: DrillBoard, spots: Spots, at: Vec): string | undefined {
  const reach = tokenSize(board) * 0.75;
  return board.items
    .filter((item) => item.kind === "player")
    .map((item) => ({ id: item.id, away: distance(spots[item.id]!, at) }))
    .filter((one) => one.away < reach)
    .sort((a, b) => a.away - b.away)[0]?.id;
}

/** Puts something somewhere: in the set-up (0), or at the end of a step. Equipment is the same all the way through. */
export function put(board: DrillBoard, key: string, stage: number, wanted: Vec): DrillBoard {
  const item = board.items.find((one) => one.id === key);
  if (!item) return board;
  const within = (at: number, reach: number, edge: number) => Math.max(Math.max(0, -reach), Math.min(edge - Math.max(0, reach), at));
  const at = inside(
    board,
    item.kind === "area"
      ? { x: within(wanted.x, item.w, board.pitch.w), y: within(wanted.y, item.h, board.pitch.h) }
      : item.kind === "line"
        ? { x: within(wanted.x, item.dx, board.pitch.w), y: within(wanted.y, item.dy, board.pitch.h) }
        : wanted,
  );
  const on = item.kind === "ball" ? playerNear(board, spotsAfter(board, stage), at) : undefined;
  if (stage === 0 || !canMove(item)) {
    return { ...board, items: board.items.map((one) => (one.id !== key ? one : one.kind === "ball" ? { ...one, ...at, on } : { ...one, ...at })) };
  }
  const start = spotsAfter(board, stage - 1)[key]!;
  const steps = board.steps.map((step, index) => {
    if (index !== stage - 1) return step;
    const stays = on ? start.on === on : !start.on && distance(start, at) < tokenSize(board) * 0.25;
    if (stays) return { ...step, moves: without(step.moves, key) };
    const bend = step.moves[key]?.bend;
    return { ...step, moves: { ...step.moves, [key]: { ...at, ...(bend ? { bend } : {}), ...(on ? { on } : {}) } } };
  });
  return { ...board, steps };
}

export function bendMove(board: DrillBoard, key: string, stage: number, bend: number): DrillBoard {
  return { ...board, steps: board.steps.map((step, index) => (index === stage - 1 && step.moves[key] ? { ...step, moves: { ...step.moves, [key]: { ...step.moves[key], bend } } } : step)) };
}

export function clearMove(board: DrillBoard, key: string, stage: number): DrillBoard {
  return { ...board, steps: board.steps.map((step, index) => (index === stage - 1 ? { ...step, moves: without(step.moves, key) } : step)) };
}

/** Takes something away. A ball that player had, or was going to get, stays where it would have been. */
export function removeItem(board: DrillBoard, key: string): DrillBoard {
  const start = spotsAfter(board, 0);
  return {
    ...board,
    items: board.items.filter((item) => item.id !== key).map((item) => (item.kind === "ball" && item.on === key ? { ...item, ...inside(board, start[item.id]!), on: undefined } : item)),
    steps: board.steps.map((step, index) => {
      const after = spotsAfter(board, index + 1);
      const moves = Object.entries(without(step.moves, key)).map(([one, move]) => [one, move.on === key ? { ...inside(board, after[one]!), ...(move.bend ? { bend: move.bend } : {}) } : move] as const);
      return { ...step, moves: Object.fromEntries(moves) };
    }),
  };
}

export const nextNumber = (board: DrillBoard, team: number) => {
  const taken = new Set(board.items.flatMap((item) => (item.kind === "player" && item.team === team ? [item.number] : [])));
  let number = 1;
  while (taken.has(number)) number++;
  return number;
};

export function addStep(board: DrillBoard, after: number): DrillBoard {
  if (board.steps.length >= MAX_STEPS) return board;
  const step: Step = { id: newId(), seconds: 2, note: "", moves: {} };
  return { ...board, steps: [...board.steps.slice(0, after), step, ...board.steps.slice(after)] };
}

/** Changes the size of the area and keeps everything in the same part of it. */
export function resize(board: DrillBoard, w: number, h: number, lines = board.pitch.lines): DrillBoard {
  const kx = w / board.pitch.w;
  const ky = h / board.pitch.h;
  const next = { ...board, pitch: { ...board.pitch, w, h, lines } };
  const fit = <T extends Vec>(one: T): T => ({ ...one, ...inside(next, { x: one.x * kx, y: one.y * ky }) });
  return {
    ...next,
    items: board.items.map((item) => (item.kind === "area" ? { ...fit(item), w: Math.max(1, round(item.w * kx)), h: Math.max(1, round(item.h * ky)) } : item.kind === "line" ? { ...fit(item), dx: round(item.dx * kx), dy: round(item.dy * ky) } : fit(item))),
    steps: board.steps.map((step) => ({ ...step, moves: Object.fromEntries(Object.entries(step.moves).map(([key, move]) => [key, fit(move)])) })),
  };
}

/* ---------- what to bring ---------- */

const many = (count: number, one: string, more = `${one}s`) => (count > 0 ? [`${count} ${count === 1 ? one : more}`] : []);

/** The kit list, counted from the drawing. One team can wear its own shirts, so bibs are for the others. */
export function equipmentOf(board: DrillBoard): string[] {
  const count = (kind: ItemKind) => board.items.filter((item) => item.kind === kind).length;
  const goals = (size: keyof typeof GOALS) => board.items.filter((item) => item.kind === "goal" && item.size === size).length;
  const cones = count("cone") + board.items.filter((item) => item.kind === "area" && item.cones).length * 4;
  const sides = [0, 1, 2].map((team) => board.items.filter((item) => item.kind === "player" && item.team === team).length);
  const bibs = sides.reduce((sum, players) => sum + players, 0) - Math.max(...sides);
  return [
    ...many(count("ball"), "ball"),
    ...many(cones, "cone"),
    ...many(bibs, "bib"),
    ...many(goals("small"), "small goal"),
    ...many(goals("youth"), "youth goal"),
    ...many(goals("full"), "full-size goal"),
    ...many(count("mannequin"), "mannequin"),
    ...many(count("pole"), "pole"),
    ...many(count("ladder"), "speed ladder"),
  ];
}

export const playerCount = (board: DrillBoard) => board.items.filter((item) => item.kind === "player").length;

/* ---------- somewhere to start ---------- */

const player = (key: string, team: number, number: number, x: number, y: number): BoardItem => ({ id: key, kind: "player", team, number, x, y });
const area = (key: string, x: number, y: number, w: number, h: number): BoardItem => ({ id: key, kind: "area", x, y, w, h, colour: "#f97316", cones: true });
const step = (key: string, seconds: number, note: string, moves: Record<string, Move>): Step => ({ id: key, seconds, note, moves });

export const STARTERS: { name: string; about: string; board: () => DrillBoard }[] = [
  { name: "Blank area", about: "30 × 20 m", board: () => emptyBoard() },
  {
    name: "Rondo, 5 v 2",
    about: "Keep the ball in a 12 m square",
    board: () => ({
      ...emptyBoard(20, 16),
      items: [
        area("sq", 4, 2, 12, 12),
        player("a1", 0, 1, 4, 8), player("a2", 0, 2, 8, 2), player("a3", 0, 3, 16, 5), player("a4", 0, 4, 14, 14), player("a5", 0, 5, 6, 14),
        player("b1", 1, 1, 8.5, 8), player("b2", 1, 2, 11.5, 9.5),
        { id: "ball", kind: "ball", x: 4, y: 8, on: "a1" },
      ],
      steps: [
        step("s1", 1.4, "Play round the outside. The nearest defender presses the ball.", { ball: { x: 8, y: 2, on: "a2" }, b1: { x: 8.2, y: 5 }, b2: { x: 11, y: 6.8 } }),
        step("s2", 1.4, "Open up and play across.", { ball: { x: 16, y: 5, on: "a3" }, b2: { x: 13.4, y: 6.2 }, b1: { x: 10.2, y: 7.8 } }),
        step("s3", 1.6, "Both defenders are drawn over, so split them.", { ball: { x: 6, y: 14, on: "a5" }, b1: { x: 9, y: 10 }, b2: { x: 11.5, y: 8.6 } }),
      ],
    }),
  },
  {
    name: "Pass, overlap and finish",
    about: "Two players, one goal",
    board: () => ({
      ...emptyBoard(36, 24),
      items: [
        player("a1", 0, 6, 6, 16), player("a2", 0, 10, 17, 9), player("k", 3, 1, 33, 12),
        { id: "m1", kind: "mannequin", x: 20.5, y: 11 },
        { id: "g", kind: "goal", size: "youth", turn: 180, x: 35, y: 12 },
        { id: "c1", kind: "cone", colour: "#f97316", x: 6, y: 18.5 }, { id: "c2", kind: "cone", colour: "#f97316", x: 17, y: 6.5 },
        { id: "ball", kind: "ball", x: 6, y: 16, on: "a1" },
      ],
      steps: [
        step("s1", 1.6, "6 passes firmly into 10's feet.", { ball: { x: 17, y: 9, on: "a2" } }),
        step("s2", 2.6, "6 overlaps round the outside while 10 takes it inside the mannequin.", { a1: { x: 25, y: 18, bend: -3 }, a2: { x: 20, y: 14 } }),
        step("s3", 1.4, "10 slides it into the run.", { ball: { x: 25, y: 18, on: "a1" }, k: { x: 33, y: 14 } }),
        step("s4", 1.2, "Finish first time, across the keeper.", { ball: { x: 35, y: 10.4 } }),
      ],
    }),
  },
  {
    name: "3 v 2 to goal",
    about: "Attack at speed on half a pitch",
    board: () => ({
      ...emptyBoard(50, 64),
      pitch: { w: 50, h: 64, lines: "half", grid: false },
      items: [
        player("a1", 0, 8, 10, 32), player("a2", 0, 7, 12, 14), player("a3", 0, 11, 12, 50),
        player("b1", 1, 4, 31, 27), player("b2", 1, 5, 31, 37), player("k", 3, 1, 47, 32),
        { id: "g", kind: "goal", size: "full", turn: 180, x: 50, y: 32 },
        { id: "ball", kind: "ball", x: 10, y: 32, on: "a1" },
      ],
      steps: [
        step("s1", 2.6, "8 drives at the two defenders. 7 and 11 stay wide and level.", { a1: { x: 23, y: 32 }, a2: { x: 28, y: 13 }, a3: { x: 28, y: 51 }, b2: { x: 30, y: 34 } }),
        step("s2", 1.8, "Pass once a defender commits, not before.", { ball: { x: 38, y: 17, on: "a2" }, a2: { x: 38, y: 17, bend: 1.5 }, a3: { x: 36, y: 46 }, b1: { x: 36, y: 23 } }),
        step("s3", 1.8, "Low across goal to the far post.", { ball: { x: 44, y: 38, on: "a3" }, a3: { x: 44, y: 38, bend: 2 }, b2: { x: 40, y: 32 } }),
        step("s4", 0.9, "One touch to finish.", { ball: { x: 50, y: 34 } }),
      ],
    }),
  },
];
