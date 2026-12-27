import { listDrills } from "./api.gen";

export { type Drill, filterDrills } from "./drill-search";
import { type Drill, drawingOf } from "./drill-search";

let cache: Drill[] | null = null;

/** The drill library, read once and kept while the app is open; `fresh` asks again. */
export async function loadDrills(fresh = false): Promise<Drill[]> {
  if (cache && !fresh) return cache;
  cache = (await listDrills()).drills.map((drill) => ({ ...drill, board: drawingOf(drill) }));
  return cache;
}
