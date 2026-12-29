// The website and the phone app share this: src/lib/use-narration.ts and expo/lib/use-narration.ts are the same file, and a test fails when they differ.
import { useCallback, useEffect, useRef, useState } from "react";

import type { Line } from "./drill-voice";

/** Says one line, then calls `done`. Returns a way to stop it. */
export type Say = (text: string, done: () => void) => () => void;

/**
 * Reads lines out one after another. A line isn't over until it has been said and `ready` says that what goes with it has
 * played, so the voice and the picture never drift apart. `onLine` is told as each one starts.
 */
export function useNarration(lines: Line[], say: Say, onLine: (line: Line) => void, onEnd: () => void) {
  const [index, setIndex] = useState<number | null>(null);
  const [saidUpTo, setSaidUpTo] = useState(-1);
  const calls = useRef({ onLine, onEnd });
  calls.current = { onLine, onEnd };
  const line = index === null ? null : (lines[index] ?? null);

  useEffect(() => {
    if (index === null) return;
    const now = lines[index];
    if (!now) {
      setIndex(null);
      calls.current.onEnd();
      return;
    }
    calls.current.onLine(now);
    setSaidUpTo(-1);
    if (!now.text) {
      setSaidUpTo(index);
      return;
    }
    return say(now.text, () => setSaidUpTo(index));
    // The lines of a drill don't change while it is being read.
  }, [index]);

  const next = useCallback(() => setIndex((was) => (was === null ? null : was + 1)), []);
  return { line, said: index !== null && saidUpTo === index, start: useCallback((from = 0) => setIndex(from), []), stop: useCallback(() => setIndex(null), []), next };
}
