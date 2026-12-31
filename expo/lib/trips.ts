import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { storedDay } from "./academy";
import { changeTrip, getTrip, listTrips, type ChangeTripInput, type ListTripsOutput } from "./api.gen";
import { ApiError, BackendUnavailableError } from "./lovable-api";
import { sealedStore } from "./sealed";
import { useSession } from "./supabase-auth";
import { keepCopies, type TripCopy } from "./trip-words";

/** What this phone keeps, so that a trip opens with no signal. Encrypted: staff copies hold children's health details. */
interface Saved {
  userId: string;
  list: ListTripsOutput | null;
  trips: Record<string, { copy: TripCopy; at: string }>;
}
const store = sealedStore("origin.trips.v1");
let saved: Saved | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** The copies belonging to this person. Another person's are never shown. */
async function open(userId: string): Promise<Saved> {
  if (saved?.userId === userId) return saved;
  let found: Saved | null = null;
  try {
    found = JSON.parse((await store.read()) ?? "null") as Saved | null;
  } catch {
    // An unreadable copy is replaced by the next one.
  }
  if (saved?.userId === userId) return saved;
  saved = found?.userId === userId ? { ...found, trips: keepCopies(found.trips, storedDay(new Date())) } : { userId, list: null, trips: {} };
  return saved;
}
function keep(next: Saved) {
  saved = next;
  store.write(JSON.stringify({ ...next, trips: keepCopies(next.trips, storedDay(new Date())) })).catch(() => undefined);
  tell();
}
/** On signing out: the next person to use this phone finds no trips. */
export async function forgetTrips(): Promise<void> {
  saved = null;
  listAt = 0;
  await store.clear().catch(() => undefined);
}

async function fetchTrip(userId: string, id: string): Promise<void> {
  try {
    const copy = await getTrip({ id });
    if (saved?.userId === userId) keep({ ...saved, trips: { ...saved.trips, [id]: { copy, at: new Date().toISOString() } } });
  } catch (error) {
    // Taken off the trip, or it was removed: the copy goes too.
    if (error instanceof ApiError && error.status === 404 && saved?.userId === userId) {
      const { [id]: _gone, ...trips } = saved.trips;
      keep({ ...saved, trips });
    }
    throw error;
  }
}

export type Failed = "error" | "unavailable" | "gone" | null;
const failure = (error: unknown): Failed => (error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && error.status === 404 ? "gone" : "error");

/** Shows the saved copy at once and reads a fresh one each time the screen is opened. */
function useSaved<T>(pick: (from: Saved) => T | null, load: (userId: string) => Promise<void>) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState<Failed>(null);
  useEffect(() => {
    const listener = () => redraw((count) => count + 1);
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }, []);
  const reload = useCallback(async () => {
    if (!userId) return;
    await open(userId);
    redraw((count) => count + 1);
    try {
      await load(userId);
      setFailed(null);
    } catch (error) {
      setFailed(failure(error));
    }
  }, [userId, load]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data: saved && saved.userId === userId ? pick(saved) : null, failed, reload };
}

let listAt = 0;
/** maxAge: how old a list already read may be, in milliseconds, before it is read again. */
export function useTrips(maxAge = 0) {
  return useSaved(
    (from) => from.list,
    useCallback(async (userId: string) => {
      if (saved?.list && Date.now() - listAt < maxAge) return;
      const list = await listTrips();
      if (saved?.userId !== userId) return;
      listAt = Date.now();
      keep({ ...saved, list });
      // Trips coming up are read now, so they are here when there is no signal.
      const today = storedDay(new Date());
      const ahead = list.trips.filter((trip) => trip.endsOn >= today && trip.status === "shared").slice(-3);
      for (const trip of ahead) await fetchTrip(userId, trip.id).catch(() => undefined);
    }, [maxAge]),
  );
}

export function useTrip(id: string) {
  return useSaved(
    (from) => from.trips[id] ?? null,
    useCallback((userId: string) => fetchTrip(userId, id), [id]),
  );
}

/** Does one thing to a trip, then reads it again. Returns how many devices an alert reached. */
export async function actOnTrip(id: string, act: ChangeTripInput["act"]): Promise<number | null> {
  const { sent } = await changeTrip({ id, act });
  // Home and the calendar ask for the list again, so a reply just sent isn't asked for twice.
  listAt = 0;
  if (saved) await fetchTrip(saved.userId, id).catch(() => undefined);
  return sent;
}
