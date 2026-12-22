import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { useNow } from "@/components/native";

import { buildFixtures, buildResults, type Fixture, type Reply, type Result } from "./sample";

const KEY = "origin.example.v1";

interface Saved {
  replies: Record<string, Reply>;
  hidden: boolean;
}

interface Store {
  /** False once the example team has been removed. */
  example: boolean;
  setExample: (shown: boolean) => void;
  upcoming: Fixture[];
  results: Result[];
  replies: Record<string, Reply>;
  reply: (fixtureId: string, value: Reply | null) => void;
  now: Date;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const now = useNow("minute");
  const [saved, setSaved] = useState<Saved>({ replies: {}, hidden: false });

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!live || !raw) return;
        const parsed = JSON.parse(raw) as Partial<Saved>;
        setSaved({ replies: parsed.replies ?? {}, hidden: parsed.hidden === true });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const update = useCallback((change: (prev: Saved) => Saved) => {
    setSaved((prev) => {
      const next = change(prev);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const reply = useCallback(
    (fixtureId: string, value: Reply | null) =>
      update((prev) => {
        const replies = { ...prev.replies };
        if (value) replies[fixtureId] = value;
        else delete replies[fixtureId];
        return { ...prev, replies };
      }),
    [update],
  );

  const setExample = useCallback((shown: boolean) => update((prev) => ({ ...prev, hidden: !shown })), [update]);

  const upcoming = useMemo(() => (saved.hidden ? [] : buildFixtures(now)), [saved.hidden, now]);
  const results = useMemo(() => (saved.hidden ? [] : buildResults(now)), [saved.hidden, now]);

  const value = useMemo<Store>(
    () => ({ example: !saved.hidden, setExample, upcoming, results, replies: saved.replies, reply, now }),
    [saved, setExample, upcoming, results, reply, now],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore needs StoreProvider above it");
  return store;
}
