import type { ListDrillsOutput } from "./api.gen";

export type Drill = ListDrillsOutput["drills"][number];

/** Drills whose name, description or tags contain every word typed, and that carry the chosen tag when one is chosen. */
export function filterDrills(drills: Drill[], search: string, tagId: string | null): Drill[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return drills.filter((drill) => {
    if (tagId && !drill.tags.some((tag) => tag.id === tagId)) return false;
    const text = [drill.name, drill.description ?? "", ...drill.tags.map((tag) => tag.name)].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
