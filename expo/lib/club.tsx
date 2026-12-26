import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { useNow } from "@/components/native";

import { supabase } from "@/integrations/supabase/client";

import { deleteAccount as removeAccount, getMe, listFixtures, setAvailability, type GetMeOutput, type ListFixturesOutput } from "./api.gen";
import { forgetAcademy } from "./academy-app";
import { fixtureEnd } from "./format";
import { BackendUnavailableError } from "./lovable-api";
import { forgetThisPhone } from "./push";
import { signOut as endSession, useSession } from "./supabase-auth";
import { forgetTrips } from "./trips";

export type Fixture = ListFixturesOutput["upcoming"][number];
export type Reply = Fixture["replies"][number];
export type Team = GetMeOutput["teams"][number];

// The last club data this phone saw, shown at once on the next launch while the fresh copy loads.
const CACHE = "origin.club.v1";
const STALE_AFTER = 60_000;

interface Cached {
  userId: string;
  me: GetMeOutput;
  teamId: string | null;
  fixtures: ListFixturesOutput | null;
}

type Status = "loading" | "ready" | "error" | "unavailable";

interface Club {
  sessionLoading: boolean;
  signedIn: boolean;
  status: Status;
  me: GetMeOutput | null;
  team: Team | null;
  selectTeam: (teamId: string) => void;
  /** Events that have not finished yet, soonest first. */
  upcoming: Fixture[];
  /** Finished matches with a score the caller may see, newest first. */
  results: Fixture[];
  refreshing: boolean;
  /** Loads the club data again; false when it could not be reached. */
  refresh: () => Promise<boolean>;
  /** Refreshes when the data on screen is more than a minute old. */
  refreshIfStale: () => void;
  /** Saves a reply, shown at once; false when it could not be saved and was put back. */
  reply: (fixtureId: string, key: string, going: boolean | null) => Promise<boolean>;
  signOut: () => Promise<void>;
  /** Deletes the account for good; false when it could not be deleted and nothing changed. */
  deleteAccount: () => Promise<boolean>;
  now: Date;
}

const ClubContext = createContext<Club | null>(null);

function withReply(data: ListFixturesOutput | null, fixtureId: string, key: string, going: boolean | null) {
  if (!data) return data;
  return {
    ...data,
    upcoming: data.upcoming.map((fixture) =>
      fixture.id !== fixtureId
        ? fixture
        : { ...fixture, replies: fixture.replies.map((reply) => (reply.key === key ? { ...reply, going } : reply)) },
    ),
  };
}

export function ClubProvider({ children }: { children: ReactNode }) {
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;
  const now = useNow("minute");

  const [me, setMe] = useState<GetMeOutput | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [data, setData] = useState<ListFixturesOutput | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [refreshing, setRefreshing] = useState(false);

  // Only the newest load may write its answer.
  const run = useRef(0);
  const loadedAt = useRef(0);
  const dataRef = useRef(data);
  const teamRef = useRef(teamId);
  useEffect(() => {
    dataRef.current = data;
    teamRef.current = teamId;
  }, [data, teamId]);

  const load = useCallback(async (preferredTeam: string | null): Promise<boolean> => {
    const id = ++run.current;
    try {
      const profile = await getMe();
      if (id !== run.current) return true;
      const team = profile.teams.find((t) => t.id === preferredTeam) ?? profile.teams[0] ?? null;
      const fixtures = team ? await listFixtures({ teamId: team.id }) : null;
      if (id !== run.current) return true;
      setMe(profile);
      setTeamId(team?.id ?? null);
      setData(fixtures);
      setStatus("ready");
      loadedAt.current = Date.now();
      return true;
    } catch (error) {
      if (id !== run.current) return true;
      // What is already on screen stays; only an empty screen turns into an error.
      setStatus((prev) => (prev === "ready" ? "ready" : error instanceof BackendUnavailableError ? "unavailable" : "error"));
      return false;
    }
  }, []);

  useEffect(() => {
    if (sessionLoading) return;
    run.current++;
    // Nothing half written about a child passes to the next person on this phone.
    forgetAcademy();
    loadedAt.current = 0;
    setMe(null);
    setTeamId(null);
    setData(null);
    setStatus("loading");
    if (!userId) {
      AsyncStorage.removeItem(CACHE).catch(() => undefined);
      void forgetTrips();
      return;
    }
    let live = true;
    (async () => {
      let preferred: string | null = null;
      try {
        const raw = await AsyncStorage.getItem(CACHE);
        const cached = raw ? (JSON.parse(raw) as Cached) : null;
        if (cached && cached.userId === userId && live) {
          setMe(cached.me);
          setTeamId(cached.teamId);
          setData(cached.fixtures);
          setStatus("ready");
          preferred = cached.teamId;
        }
      } catch {
        // An unreadable copy is ignored; the fresh load replaces it.
      }
      if (live) await load(preferred);
    })();
    return () => {
      live = false;
    };
  }, [userId, sessionLoading, load]);

  useEffect(() => {
    if (!userId || !me || status !== "ready") return;
    const cached: Cached = { userId, me, teamId, fixtures: data };
    AsyncStorage.setItem(CACHE, JSON.stringify(cached)).catch(() => undefined);
  }, [userId, me, teamId, data, status]);

  const refresh = useCallback(async () => {
    if (!userId) return false;
    setRefreshing(true);
    setStatus((prev) => (prev === "ready" ? "ready" : "loading"));
    const ok = await load(teamRef.current);
    setRefreshing(false);
    return ok;
  }, [userId, load]);

  const refreshIfStale = useCallback(() => {
    if (userId && loadedAt.current > 0 && Date.now() - loadedAt.current > STALE_AFTER) void load(teamRef.current);
  }, [userId, load]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshIfStale();
    });
    return () => sub.remove();
  }, [refreshIfStale]);

  const selectTeam = useCallback(
    (next: string) => {
      if (next === teamRef.current) return;
      setTeamId(next);
      setData(null);
      setStatus("loading");
      void load(next);
    },
    [load],
  );

  const reply = useCallback(async (fixtureId: string, key: string, going: boolean | null) => {
    const target = dataRef.current?.upcoming.find((fixture) => fixture.id === fixtureId)?.replies.find((r) => r.key === key);
    if (!target) return false;
    setData((prev) => withReply(prev, fixtureId, key, going));
    try {
      await setAvailability({ eventId: fixtureId, playerId: target.playerId, going });
      return true;
    } catch {
      setData((prev) => withReply(prev, fixtureId, key, target.going));
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    // While still signed in: this phone stops getting the account's alerts.
    await forgetThisPhone();
    await endSession();
    await AsyncStorage.removeItem(CACHE).catch(() => undefined);
  }, []);

  const deleteAccount = useCallback(async () => {
    try {
      await removeAccount();
    } catch {
      return false;
    }
    await AsyncStorage.multiRemove([CACHE, "origin.push.token"]).catch(() => undefined);
    // The account is gone, so there is nothing to sign out of on the server: only this phone's copy is cleared.
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return true;
  }, []);

  const value = useMemo<Club>(() => {
    const upcoming = (data?.upcoming ?? []).filter((fixture) => fixtureEnd(fixture) > now);
    const results = (data?.recent ?? []).filter((fixture) => fixtureEnd(fixture) <= now && fixture.scores.length > 0);
    return {
      sessionLoading,
      signedIn: userId !== null,
      status,
      me,
      team: me?.teams.find((t) => t.id === teamId) ?? null,
      selectTeam,
      upcoming,
      results,
      refreshing,
      refresh,
      refreshIfStale,
      reply,
      signOut,
      deleteAccount,
      now,
    };
  }, [sessionLoading, userId, status, me, teamId, data, selectTeam, refreshing, refresh, refreshIfStale, reply, signOut, deleteAccount, now]);

  return <ClubContext.Provider value={value}>{children}</ClubContext.Provider>;
}

export function useClub(): Club {
  const club = useContext(ClubContext);
  if (!club) throw new Error("useClub needs ClubProvider above it");
  return club;
}
