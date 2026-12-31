import { useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { EventCard } from "@/components/EventCard";
import { ResultCard } from "@/components/ResultCard";
import { TripCard } from "@/components/TripCard";
import { Button } from "@/components/ui/Button";
import type { GetFamilyOutput } from "@/lib/api.gen";
import { about, split, waitingWords, type Chosen } from "@/lib/family";
import { symbolProps } from "@/lib/symbols";
import { hairline, useThemeColors } from "@/lib/theme";
import { together, type TripLine } from "@/lib/trip-list";

type Player = GetFamilyOutput["players"][number];
type Child = GetFamilyOutput["children"][number];
type Item = Player["items"][number];

export function HomeHeading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[22px] leading-[28px] text-foreground">
      {children}
    </Text>
  );
}

/** Said on an event when a child in two teams is wanted by both at once. */
function clashNote(family: GetFamilyOutput, eventId: string): string | null {
  const clash = family.clashes.find((entry) => entry.eventId === eventId);
  if (!clash) return null;
  return `${family.children.find((child) => child.id === clash.childId)?.name ?? "This player"} also has ${clash.other} at ${clash.at}`;
}

/** Everyone, or one child. */
export function ChildPicker({ children, chosen, onChoose }: { children: Child[]; chosen: string | null; onChoose: (child: Child | null) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Whose week" className="mt-inset flex-row flex-wrap gap-stack">
      {[null, ...children].map((child) => {
        const on = (child?.id ?? null) === chosen;
        return (
          <Pressable
            key={child?.id ?? "everyone"}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => onChoose(child)}
            className={`min-h-[44px] justify-center rounded-full px-inset ${on ? "bg-primary" : "bg-card active:bg-secondary"}`}
          >
            <Text className={`text-[15px] font-semibold leading-[20px] ${on ? "text-primary-foreground" : "text-foreground"}`}>{child?.name ?? "Everyone"}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What one child has at their academy today, and the way to their plan. */
function AcademyBlock({ child }: { child: Player }) {
  const c = useThemeColors();
  const router = useRouter();
  const open = (item: Item | null) => {
    const playerId = child.id;
    if (item?.kind === "recovery" && item.about) return router.push({ pathname: "/academy/recovery", params: { playerId, injuryId: item.about } });
    if (item?.kind === "clips") return router.push({ pathname: "/academy/clips", params: { playerId } });
    if (item?.kind === "checkin") return router.push({ pathname: "/academy/checkin", params: { playerId } });
    return router.push({ pathname: "/academy/plan", params: { playerId } });
  };
  const rows: (Item | null)[] = [...child.items, null];
  return (
    <>
      <HomeHeading>{`${child.name}: ${child.academy}`.toUpperCase()}</HomeHeading>
      <View className="overflow-hidden rounded-control bg-card">
        {rows.map((item, at) => (
          <Pressable
            key={item ? `${item.kind}${item.about ?? ""}` : "plan"}
            accessibilityRole="button"
            onPress={() => open(item)}
            style={{ borderTopWidth: at ? hairline : 0 }}
            className="min-h-[56px] flex-row items-center gap-item border-border px-item py-stack active:bg-secondary"
          >
            <View className={`w-[4px] self-stretch rounded-full ${item?.waiting ? "bg-primary" : "bg-border"}`} />
            <View className="flex-1">
              <Text className={`text-[17px] leading-[22px] text-foreground ${item ? "font-semibold" : ""}`}>{item?.title ?? "Academy plan"}</Text>
              {item ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{item.detail}</Text> : null}
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
          </Pressable>
        ))}
      </View>
    </>
  );
}

/** How many replies and academy things are waiting across the family, said before anything else. */
export function WaitingLine({ family, chosen, trips }: { family: GetFamilyOutput; chosen: Chosen; /** Replies owed about trips. */ trips: number }) {
  const c = useThemeColors();
  const children = family.players.filter((child) => !chosen || chosen.includes(child.id));
  const missing = split(about(family.upcoming, chosen), chosen).missing + trips;
  const academy = children.reduce((sum, child) => sum + child.items.filter((item) => item.waiting).length, 0);
  const unread = children.filter((child) => child.academyFailed);
  const clear = missing + academy === 0;
  return (
    <View className="mt-stack rounded-control bg-card px-item py-item">
      <View accessible className="flex-row items-center gap-item">
        <SymbolView key={clear ? "clear" : "waiting"} {...symbolProps(clear ? (unread.length ? "exclamationmark.triangle" : "checkmark.circle.fill") : "bell.badge")} size={26} tintColor={clear && !unread.length ? c.success : c.primary} />
        <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{clear && unread.length ? "All replies in" : waitingWords(missing, academy)}</Text>
      </View>
      {unread.length ? <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">{`${unread.map((child) => child.name).join(" and ")}: academy news isn't loaded yet. Pull down to try again.`}</Text> : null}
    </View>
  );
}

/** Events to answer, and the rest, for everyone or one child. */
export function useReplies(family: GetFamilyOutput | null, chosen: Chosen) {
  const who = chosen?.join(",") ?? null;
  const events = about(family?.upcoming ?? [], chosen);
  const { owed } = split(events, chosen);
  // An event answered just now keeps its place, so a wrong tap can be put right where it was made. Coming back, or choosing another child, tidies it away.
  const [asked, setAsked] = useState<{ child: string | null; ids: string[] }>({ child: null, ids: [] });
  const waiting = useRef<string[]>([]);
  const ids = owed.map((event) => event.id).join(",");
  useEffect(() => {
    waiting.current = ids ? ids.split(",") : [];
    setAsked((before) => ({ child: who, ids: [...new Set([...(before.child === who ? before.ids : []), ...waiting.current])] }));
  }, [ids, who]);
  useFocusEffect(useCallback(() => setAsked((before) => ({ ...before, ids: waiting.current })), []));
  const kept = asked.child === who ? asked.ids : [];
  const first = events.filter((event) => kept.includes(event.id) || owed.includes(event));
  return { first, rest: events.filter((event) => !first.includes(event)) };
}
type Events = GetFamilyOutput["upcoming"];

/** Trips, then events, with someone's reply missing, then each child's academy. */
export function FamilyNeeds({ family, chosen, events: list, trips }: { family: GetFamilyOutput; chosen: Chosen; events: Events; trips: TripLine[] }) {
  const [shown, setShown] = useState(4);
  const teamOf = (id: string) => (family.teams.length > 1 ? (family.teams.find((team) => team.id === id)?.name ?? null) : null);
  return (
    <>
      {list.length + trips.length ? (
        <>
          <HomeHeading>REPLIES</HomeHeading>
          <View className="gap-stack">
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} chosen={chosen} />
            ))}
            {list.slice(0, shown).map((event) => (
              <EventCard key={event.id} fixture={event} team={teamOf(event.teamId)} note={clashNote(family, event.id)} />
            ))}
            {list.length > shown ? (
              <Button variant="tinted" onPress={() => setShown((now) => now + 10)}>
                {`Show more, ${list.length - shown} left`}
              </Button>
            ) : null}
          </View>
        </>
      ) : null}
      {family.players
        .filter((child) => child.academy && (!chosen || chosen.includes(child.id)))
        .map((child) => (
          <AcademyBlock key={child.id} child={child} />
        ))}
    </>
  );
}

/** Events already answered, and how recent games went, for everyone or one child. */
export function FamilyWeek({ family, chosen, events, trips, today, onPast }: { family: GetFamilyOutput; chosen: Chosen; events: Events; trips: TripLine[]; today: string; onPast: () => void }) {
  const [shown, setShown] = useState(3);
  const settled = together(events, trips, today);
  const results = about(family.recent, chosen).slice(0, 5);
  const teamOf = (id: string) => (family.teams.length > 1 ? (family.teams.find((team) => team.id === id)?.name ?? null) : null);
  return (
    <>
      <HomeHeading>COMING UP</HomeHeading>
      <View className="gap-stack">
        {settled.slice(0, shown).map(({ event, trip }) =>
          trip ? <TripCard key={trip.id} trip={trip} chosen={chosen} /> : <EventCard key={event.id} fixture={event} team={teamOf(event.teamId)} note={clashNote(family, event.id)} />,
        )}
        {settled.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">Matches and training appear here once you've replied.</Text> : null}
        {settled.length > shown ? (
          <Button variant="tinted" onPress={() => setShown((now) => now + 10)}>
            {`Show more, ${settled.length - shown} left`}
          </Button>
        ) : null}
      </View>
      {results.length > 0 ? (
        <>
          <HomeHeading>RECENT RESULTS</HomeHeading>
          <View className="gap-stack">
            {results.map((event) => (
              <ResultCard key={event.id} event={event} team={teamOf(event.teamId)} />
            ))}
            <Button variant="tinted" onPress={onPast}>
              All past events
            </Button>
          </View>
        </>
      ) : null}
    </>
  );
}
