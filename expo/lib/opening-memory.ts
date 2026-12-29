import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { type Opening, OPENINGS } from "./opening";

// When the app was last used on this phone, and what it opened with. Nothing about a person or a child.
const KEY = "origin.opening.v1";
interface Memory {
  usedAt: number | null;
  last: Opening | null;
  /** Counts the shirts shown, so that children take turns. */
  turn: number;
}

let memory: Memory = { usedAt: null, last: null, turn: 0 };
let read = false;
const listeners = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((raw) => {
    const saved = raw ? (JSON.parse(raw) as Partial<Record<keyof Memory, unknown>>) : {};
    memory = {
      usedAt: typeof saved.usedAt === "number" ? saved.usedAt : null,
      last: OPENINGS.find((opening) => opening === saved.last) ?? null,
      turn: typeof saved.turn === "number" ? saved.turn : 0,
    };
  })
  .catch(() => {})
  .finally(() => {
    read = true;
    for (const tell of listeners) tell();
  });

export const recall = (): Memory => memory;
export function remember(part: Partial<Memory>): void {
  memory = { ...memory, ...part };
  AsyncStorage.setItem(KEY, JSON.stringify(memory)).catch(() => {});
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}
/** False for the few milliseconds until the phone has answered. */
export const useOpeningReady = (): boolean => useSyncExternalStore(subscribe, () => read, () => read);

const waiters = new Set<() => void>();
/** Someone pressed an alert: they want the event, not a greeting. */
export function skipOpening(): void {
  for (const skip of waiters) skip();
}
export function onSkipOpening(skip: () => void): () => void {
  waiters.add(skip);
  return () => {
    waiters.delete(skip);
  };
}
