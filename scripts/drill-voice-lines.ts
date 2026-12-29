// Prints everything the ready-made drills say, with the name of its recording. Used by record-drill-voice.py.
import { STARTER_DRILLS } from "../src/lib/drill-starters";
import { clipOf, linesFor, spoken, VOICE } from "../src/lib/drill-voice";

const clips: Record<string, string> = {};
for (const { board, words } of STARTER_DRILLS)
  for (const { text } of linesFor(board(), { about: words.description, setUp: words.practice_design, points: words.coach_tips })) clips[clipOf(text)] = spoken(text);
console.log(JSON.stringify({ voice: VOICE, clips }));
