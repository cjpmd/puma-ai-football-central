import { useCallback, useState } from 'react';

import type { DrillBoard } from '@/lib/drill-board';

interface History {
  past: DrillBoard[];
  now: DrillBoard;
  next: DrillBoard[];
  last: string | null;
}

/** The drawing, with undo and redo. Changes with the same `run` name, such as typing one note, are undone together. */
export function useBoardHistory(first: DrillBoard) {
  const [history, setHistory] = useState<History>({ past: [], now: first, next: [], last: null });
  const change = useCallback((to: DrillBoard, run?: string) => {
    setHistory((was) => {
      if (to === was.now) return was;
      if (run && run === was.last) return { ...was, now: to, next: [] };
      return { past: [...was.past.slice(-99), was.now], now: to, next: [], last: run ?? null };
    });
  }, []);
  const undo = useCallback(() => setHistory((was) => (was.past.length ? { past: was.past.slice(0, -1), now: was.past[was.past.length - 1]!, next: [was.now, ...was.next], last: null } : was)), []);
  const redo = useCallback(() => setHistory((was) => (was.next.length ? { past: [...was.past, was.now], now: was.next[0]!, next: was.next.slice(1), last: null } : was)), []);
  return { board: history.now, change, undo, redo, canUndo: history.past.length > 0, canRedo: history.next.length > 0 };
}
