// What is said when a drill is read out, and in what order. The website and the phone app say the same things:
// src/lib/drill-voice.ts and expo/lib/drill-voice.ts are the same file, and a test fails when they differ.
import type { DrillBoard } from "./drill-board";
import { RECORDED } from "./drill-voice-clips";

export interface DrillTalk {
  /** What the drill is for. */
  about?: string | null;
  setUp?: string | null;
  points?: readonly string[] | null;
}

/** Something to say. `move` is the move that plays meanwhile: -1 is the set-up, before anyone has moved, and the number of moves is the end. */
export interface Line {
  text: string;
  move: number;
}

/** Football shorthand as a coach would say it: "3 v 2" is "3 versus 2", and "30 × 20 m" is "30 by 20 metres". */
export const spoken = (text: string) =>
  text
    .replace(/(\d+)\s*v\s*(\d+)/gi, "$1 versus $2")
    .replace(/(\d+)\s*[×x]\s*(\d+)/g, "$1 by $2")
    .replace(/\b(an? \d+)\s*m\b/gi, "$1 metre")
    .replace(/(\d)\s*m\b/g, "$1 metres")
    .replace(/\b1 metres\b/g, "1 metre")
    // A size in front of a thing is singular: "an 18 by 12 metre pitch", "two 10 metre squares".
    .replace(/\b(\d+) metres (?=(sea|lane|pitch|box|area|grid|zone|gap|river|square)s?\b)/g, "$1 metre ")
    .replace(/(\d+)-a-side/g, "$1 a side")
    .replace(/\s+/g, " ")
    .trim();

/** Short pieces: some browsers fall silent in the middle of a long one. */
export const sentences = (text: string | null | undefined) =>
  (text ?? "")
    .split(/\n+|(?<=[.!?])\s+/)
    .map((one) => one.trim())
    .filter(Boolean);

/** The whole drill, read out: what it is for and how to set it up, each move as it happens, then what to look for. */
export function linesFor(board: DrillBoard, talk: DrillTalk = {}): Line[] {
  const end = board.steps.length;
  const points = (talk.points ?? []).map((one) => one.trim()).filter(Boolean).slice(0, 4);
  return [
    ...sentences(talk.about).map((text) => ({ text, move: -1 })),
    ...sentences(talk.setUp).map((text) => ({ text, move: -1 })),
    ...board.steps.map((step, move) => ({ text: step.note.trim(), move })),
    ...(points.length ? [{ text: "What to look for.", move: end }] : []),
    ...points.map((text) => ({ text, move: end })),
  ];
}

/** About how long a line takes to say, in seconds, for a voice that never reports that it has finished. */
export const saysFor = (text: string) => 1.2 + spoken(text).split(" ").length / 2.3;

/* ---------- the recorded voice ---------- */

/** The voice the ready-made drills are recorded in. A new voice gets a new folder, so nobody keeps hearing the old one. */
export const VOICE = "bm_fable";

/** The short name of a recording: worked out from what it says, so a line that is reworded stops matching until it is recorded again. */
export function clipOf(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of spoken(text)) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  return hash.toString(36);
}

/** Where a recording is, on the website. */
export const clipPath = (text: string) => `/drill-voice/${VOICE}/${clipOf(text)}.mp3`;

/** Whether every line has been recorded. If one hasn't, the whole drill is read by the device: two voices in one drill would be odd. */
export const isRecorded = (lines: readonly Line[]) => lines.length > 0 && lines.every((line) => !line.text || RECORDED.has(clipOf(line.text)));
