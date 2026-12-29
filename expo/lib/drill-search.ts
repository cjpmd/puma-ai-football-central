import type { ListDrillsOutput } from "./api.gen";
import { type DrillBoard, ITEM_KINDS } from "./drill-board";

type Sent = ListDrillsOutput["drills"][number];
export type Drill = Sent & {
  /** Its drawing, read once when the library arrives. */
  board: DrillBoard | null;
};

/** Drills whose name, description or tags contain every word typed, that carry the chosen tag when one is chosen, and that are the person's own when they ask for those. */
export function filterDrills(drills: Drill[], search: string, tagId: string | null, mineOnly = false): Drill[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return drills.filter((drill) => {
    if (mineOnly && !drill.mine) return false;
    if (tagId && !drill.tags.some((tag) => tag.id === tagId)) return false;
    const text = [drill.name, drill.description ?? "", ...drill.tags.map((tag) => tag.name)].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The drawing the website sent with a drill, or null when there is none or it uses something this build can't draw. */
export function drawingOf(drill: Pick<Sent, "drawing">): DrillBoard | null {
  if (!drill.drawing) return null;
  try {
    const board = JSON.parse(drill.drawing) as DrillBoard;
    return board.v === 1 && board.items.every((item) => ITEM_KINDS.includes(item.kind)) ? board : null;
  } catch {
    return null;
  }
}
