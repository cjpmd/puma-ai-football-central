// What a coach's hand does to a drawing: putting things down, picking them up, dragging and curving. No React and no
// platform code: src/lib/drill-edit.ts and expo/lib/drill-edit.ts are the same file, and a test fails when they differ.
import { bendMove, bendTo, type BoardItem, COLOURS, distance, type DrillBoard, GOALS, inside, MAX_ITEMS, newId, nextNumber, type Path, put, type Spots, spotsAfter, TEAM_NAMES, type Vec } from "./drill-board";

export type Tool = "team0" | "team1" | "team2" | "team3" | "ball" | "cone" | "area" | "line" | "goal" | "mannequin" | "pole" | "ladder" | "coach";
export const GEAR: { tool: Tool; name: string }[] = [
  { tool: "ball", name: "Ball" },
  { tool: "cone", name: "Cone" },
  { tool: "area", name: "Marked area" },
  { tool: "line", name: "Line" },
  { tool: "goal", name: "Goal" },
  { tool: "mannequin", name: "Mannequin" },
  { tool: "pole", name: "Pole" },
  { tool: "ladder", name: "Ladder" },
  { tool: "coach", name: "Coach" },
];
/** What can be put down: a match has no cones or poles on the pitch. */
export const gearFor = (board: Pick<DrillBoard, "pitch">) => (board.pitch.tactic ? GEAR.filter((one) => ["ball", "area", "line", "goal"].includes(one.tool)) : GEAR);
/** These stay picked up, so eight players take eight taps. */
export const REPEATS: readonly Tool[] = ["team0", "team1", "team2", "cone", "mannequin", "pole"];

export const PITCHES = [
  { name: "Area", lines: "none", w: 30, h: 20 },
  { name: "Half pitch", lines: "half", w: 50, h: 64 },
  { name: "Full pitch", lines: "full", w: 100, h: 64 },
] as const;

export const nameOf = (item: BoardItem, teams: readonly string[] = TEAM_NAMES) =>
  item.kind === "player" ? `${teams[item.team]!.replace(/s$/, "")} number ${item.number}` : item.kind === "area" ? "Marked area" : item.kind === "goal" ? `${GOALS[item.size].name} goal` : item.kind[0]!.toUpperCase() + item.kind.slice(1);

export const half = (n: number) => Math.round(n * 2) / 2;

/** A dotted line straight through a place, from one side of the pitch to the other. */
const downThePitch = (board: DrillBoard, id: string, x: number): BoardItem => ({ id, kind: "line", x, y: 0, dx: 0, dy: board.pitch.h, colour: "#ffffff", dotted: true });

/** Puts something new on the pitch. Null when the drawing is full. */
export function addThing(board: DrillBoard, tool: Tool, at: Vec): { board: DrillBoard; id: string } | null {
  if (board.items.length >= MAX_ITEMS) return null;
  const spot = { id: newId(), x: half(at.x), y: half(at.y) };
  const { w, h } = board.pitch;
  let made: BoardItem;
  if (tool === "team0" || tool === "team1" || tool === "team2" || tool === "team3") {
    const team = Number(tool.slice(4));
    made = { ...spot, kind: "player", team, number: nextNumber(board, team) };
  } else if (tool === "cone") made = { ...spot, kind: "cone", colour: COLOURS[4] };
  else if (tool === "area") {
    const wide = Math.max(2, half(w * 0.4));
    const high = Math.max(2, half(h * 0.5));
    made = { ...spot, kind: "area", x: spot.x - wide / 2, y: spot.y - high / 2, w: wide, h: high, colour: COLOURS[4], cones: !board.pitch.tactic };
  } else if (tool === "goal") made = { ...spot, kind: "goal", size: board.pitch.lines === "none" ? "small" : "full", turn: at.x > w / 2 ? 180 : 0 };
  else if (tool === "ladder") made = { ...spot, kind: "ladder", turn: 0 };
  else if (tool === "line") made = downThePitch(board, spot.id, spot.x);
  else made = { ...spot, kind: tool };
  // Putting it down where it was made keeps it inside, and gives a ball to the player under it.
  return { board: put({ ...board, items: [...board.items, made] }, made.id, 0, { x: Math.max(0, made.x), y: Math.max(0, made.y) }), id: made.id };
}

/** The start of a line being drawn, to be dragged out from there. */
export function startLine(board: DrillBoard, at: Vec): { board: DrillBoard; id: string } | null {
  if (board.items.length >= MAX_ITEMS) return null;
  const made: BoardItem = { ...inside(board, { x: half(at.x), y: half(at.y) }), id: newId(), kind: "line", dx: 0, dy: 0, colour: "#ffffff", dotted: true };
  return { board: { ...board, items: [...board.items, made] }, id: made.id };
}

/** A line that was only tapped, not drawn, goes right across. */
export const finishLine = (board: DrillBoard, id: string): DrillBoard => ({
  ...board,
  items: board.items.map((one) => (one.id === id && one.kind === "line" && Math.hypot(one.dx, one.dy) < 1 ? downThePitch(board, id, one.x) : one)),
});

export type Part = "item" | "corner" | "bend" | "start" | "end";
export interface Held {
  what: Part;
  id: string;
  /** From the finger to the thing, in metres, so it doesn't jump when it is picked up. */
  grab: Vec;
  /** A line still being drawn. */
  fresh?: boolean;
}

/** The drawing with what is held at `at`. Always worked out from the drawing as it was when it was picked up. */
export function dragTo(from: DrillBoard, held: Held, stage: number, at: Vec): DrillBoard {
  const { id } = held;
  if (held.what === "item") return put(from, id, stage, { x: half(at.x + held.grab.x), y: half(at.y + held.grab.y) });
  if (held.what === "bend") return bendMove(from, id, stage, bendTo(spotsAfter(from, stage - 1)[id]!, spotsAfter(from, stage)[id]!, at));
  if (held.what === "corner") {
    return {
      ...from,
      items: from.items.map((one) => (one.id === id && one.kind === "area" ? { ...one, w: Math.max(1, Math.min(from.pitch.w - one.x, half(at.x - one.x))), h: Math.max(1, Math.min(from.pitch.h - one.y, half(at.y - one.y))) } : one)),
    };
  }
  const to = inside(from, { x: half(at.x), y: half(at.y) });
  return {
    ...from,
    items: from.items.map((one) => {
      if (one.id !== id || one.kind !== "line") return one;
      const moved = held.what === "end" ? { ...one, dx: to.x - one.x, dy: to.y - one.y } : { ...one, ...to, dx: one.x + one.dx - to.x, dy: one.y + one.dy - to.y };
      return !held.fresh && Math.hypot(moved.dx, moved.dy) < 1 ? one : moved;
    }),
  };
}

interface Looking {
  board: DrillBoard;
  spots: Spots;
  paths: Path[];
  stage: number;
  selected: string | null;
  /** Where a place on the pitch is on the screen. */
  seen: (at: Vec) => Vec;
}

/** What a finger most likely meant. It covers more than a shirt, so the closest thing wins, and small things reach further than their size. */
export function nearest({ board, spots, paths, stage, selected, seen }: Looking, finger: Vec): { what: Part; key: string } | null {
  const near: { what: Part; key: string; score: number }[] = [];
  const consider = (what: Part, key: string, at: Vec, reach: number) => {
    const score = distance(seen(at), finger) / reach;
    if (score < 1) near.push({ what, key, score: key === selected ? score * 0.7 : score });
  };
  for (const one of board.items) if (one.kind !== "area" && one.kind !== "line") consider("item", one.id, spots[one.id]!, one.kind === "ball" ? 24 : one.kind === "cone" ? 22 : 30);
  const item = board.items.find((one) => one.id === selected);
  if (item?.kind === "area") consider("corner", item.id, { x: item.x + item.w, y: item.y + item.h }, 30);
  if (item?.kind === "line") {
    consider("start", item.id, item, 30);
    consider("end", item.id, { x: item.x + item.dx, y: item.y + item.dy }, 30);
  }
  if (stage > 0) for (const one of paths) consider("bend", one.item, one.middle, 22);
  return near.sort((a, b) => a.score - b.score)[0] ?? null;
}

/** An area or a line under a finger that isn't on anything smaller. Later ones are drawn on top. */
export function flatThingAt(board: DrillBoard, at: Vec, reach: number): string | null {
  for (const one of [...board.items].reverse()) {
    if (one.kind === "area" && at.x >= one.x && at.x <= one.x + one.w && at.y >= one.y && at.y <= one.y + one.h) return one.id;
    if (one.kind !== "line") continue;
    const long = one.dx ** 2 + one.dy ** 2 || 1;
    const part = Math.max(0, Math.min(1, ((at.x - one.x) * one.dx + (at.y - one.y) * one.dy) / long));
    if (distance(at, { x: one.x + one.dx * part, y: one.y + one.dy * part }) < reach) return one.id;
  }
  return null;
}

/** What to do next, in a line under the pitch. */
export function hintFor({ board, stage, tool, paths, selected }: { board: DrillBoard; stage: number; tool: Tool | null; paths: Path[]; selected: string | null }): string {
  if (tool) return tool === "line" ? "Press and drag to draw the line. A tap draws one right across." : "Tap the pitch to put it down.";
  if (board.items.length === 0) return "Choose a player or some equipment, then tap the pitch.";
  if (stage === 0) return board.steps.length === 0 ? (board.pitch.tactic ? "Put everyone where they start, then add a move." : "Set the drill up, then add a move.") : "The set-up: where everyone starts.";
  if (paths.length === 0) return "Drag players to where they finish. Drop the ball on a player to pass to them.";
  const path = paths.find((one) => one.item === selected);
  if (!path) return "Drag a yellow dot to curve a run or a pass.";
  const long = Math.round(distance(spotsAfter(board, stage - 1)[path.item]!, spotsAfter(board, stage)[path.item]!));
  return `${path.kind === "pass" ? "Pass" : path.kind === "dribble" ? "Dribble" : "Run"} of about ${long} m. Drag the yellow dot to curve it.`;
}
