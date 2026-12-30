import type { GetMatchTacticsOutput, ListTacticsOutput } from "./api.gen";
import type { DrillBoard } from "./drill-board";
import { drawingOf } from "./drill-search";

export type LibraryTactic = ListTacticsOutput["own"][number];
export type MatchTactic = GetMatchTacticsOutput["tactics"][number];

/** The drawing as this build can play it, or null when it was made with something newer. */
export const boardOf = (drawing: string): DrillBoard | null => drawingOf({ drawing });

export const LINES = [
  { key: "gk", name: "Goalkeeper" },
  { key: "def", name: "Defenders" },
  { key: "mid", name: "Midfielders" },
  { key: "fwd", name: "Forwards" },
] as const;
export type Jobs = LibraryTactic["jobs"];
export const jobLines = (jobs: Jobs) => LINES.flatMap(({ key, name }) => (jobs[key] ? [{ line: key, name, text: jobs[key] }] : []));
/** First names by shirt, which come only while the line-up may be seen. */
export const namesOf = (tactic: MatchTactic): Record<string, string> => Object.fromEntries(Object.entries(tactic.names).flatMap(([id, name]) => (name ? [[id, name]] : [])));

// The list just looked at, so opening one of its tactics doesn't wait for the server again.
let library: { teamId: string; found: ListTacticsOutput } | null = null;
export const keepLibrary = (teamId: string, found: ListTacticsOutput) => {
  library = { teamId, found };
};
export const keptLibrary = (teamId: string, format?: string, ours?: string, theirs?: string) =>
  library?.teamId === teamId && library.found.format === format && library.found.ours === ours && library.found.theirs === theirs ? library.found : null;
