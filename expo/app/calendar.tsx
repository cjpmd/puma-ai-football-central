import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FixtureRow, FixtureSeparator } from "@/components/FixtureRow";
import { TripCard } from "@/components/TripCard";
import { Button } from "@/components/ui/Button";
import { type DayMark, dayKey, MonthGrid, type MonthGridHandle, type YearMonth } from "@/components/ui/MonthGrid";
import { listCalendar } from "@/lib/api.gen";
import { type Fixture, useClub } from "@/lib/club";
import { colourOf, type EventKind, kindColour, kindOfEvent, kindWords } from "@/lib/event-kinds";
import { atTime, longDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { teamTrips } from "@/lib/trip-list";
import { useTrips } from "@/lib/trips";

const two = (n: number) => String(n).padStart(2, "0");
const monthKey = ({ year, month }: YearMonth) => `${year}-${two(month + 1)}`;

/** Every event the team has, month by month: what is coming and everything already played. */
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { team, me, now } = useClub();
  const { data: tripList } = useTrips(60_000);
  const grid = useRef<MonthGridHandle>(null);
  const teamId = team?.id ?? null;
  const today = useMemo(() => new Date(), []);
  const [selected, setSelected] = useState(() => dayKey(today));
  const [months, setMonths] = useState<Record<string, Fixture[]>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const thisMonth = useMemo(() => ({ year: today.getFullYear(), month: today.getMonth() }), [today]);
  const shown = useRef<YearMonth>(thisMonth);
  const [page, setPage] = useState(monthKey(thisMonth));

  const load = useCallback(
    async (month: YearMonth) => {
      if (!teamId) return;
      const key = monthKey(month);
      const last = new Date(month.year, month.month + 1, 0).getDate();
      try {
        const found = await listCalendar({ teamId, from: `${key}-01`, to: `${key}-${two(last)}` });
        setMonths((before) => ({ ...before, [`${teamId}|${key}`]: found.events }));
        setFailed((was) => (was === key ? null : was));
      } catch {
        setFailed(key);
      }
    },
    [teamId],
  );

  // Coming back from an event that was added, changed or removed shows the month as it now stands.
  useFocusEffect(
    useCallback(() => {
      void load(shown.current);
    }, [load]),
  );

  const events = useMemo(
    () =>
      Object.entries(months)
        .filter(([key]) => key.startsWith(`${teamId}|`))
        .flatMap(([, list]) => list),
    [months, teamId],
  );
  const trips = useMemo(() => teamTrips(tripList?.trips ?? [], teamId, me?.teams.map((option) => option.id) ?? []), [tripList, teamId, me]);
  const marks = useMemo(() => {
    const byDay: Record<string, DayMark> = {};
    for (const event of events) {
      const before = byDay[event.date];
      const label = event.isMatch ? `${event.typeLabel} against ${event.title}` : event.title;
      byDay[event.date] = { dots: [...new Set([...(before?.dots ?? []), colourOf(event.typeLabel)])], label: before ? `${before.label}, ${label}` : label };
    }
    for (const trip of trips) {
      const day = atTime(trip.startsOn, null);
      for (let key = trip.startsOn; key <= trip.endsOn; day.setDate(day.getDate() + 1), key = dayKey(day)) {
        const before = byDay[key];
        byDay[key] = {
          dots: before?.dots ?? [],
          band: { color: kindColour.trip, first: key === trip.startsOn, last: key === trip.endsOn },
          label: [`trip, ${trip.name}`, before?.label].filter(Boolean).join(", "),
        };
      }
    }
    return byDay;
  }, [events, trips]);
  const onDay = events.filter((event) => event.date === selected);
  const tripsOnDay = trips.filter((trip) => trip.startsOn <= selected && trip.endsOn >= selected);
  // What each colour means, for the kinds in the month being looked at.
  const kinds = new Set<EventKind>(events.filter((event) => event.date.startsWith(page)).map((event) => kindOfEvent(event.typeLabel)));
  if (trips.some((trip) => trip.startsOn.slice(0, 7) <= page && trip.endsOn.slice(0, 7) >= page)) kinds.add("trip");
  const key = (Object.keys(kindWords) as EventKind[]).filter((kind) => kinds.has(kind));
  const month = selected.slice(0, 7);
  const loaded = `${teamId}|${month}` in months;
  const range = useMemo(
    () => ({ from: { year: today.getFullYear() - 3, month: today.getMonth() }, to: { year: today.getFullYear() + 1, month: today.getMonth() } }),
    [today],
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={onDay}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <FixtureRow fixture={item} />}
      ItemSeparatorComponent={FixtureSeparator}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={
        <View>
          <View className="mb-item flex-row items-center justify-between px-margin">
            <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
              CALENDAR
            </Text>
            {page !== monthKey(thisMonth) || selected !== dayKey(today) ? (
              <Button
                variant="tinted"
                className="min-h-[44px]"
                onPress={() => {
                  grid.current?.show(thisMonth);
                  setSelected(dayKey(today));
                }}
              >
                Today
              </Button>
            ) : null}
          </View>
          <MonthGrid
            ref={grid}
            marks={marks}
            selected={selected}
            onSelect={setSelected}
            onMonthChange={(next) => {
              shown.current = next;
              setPage(monthKey(next));
              void load(next);
            }}
            initialMonth={thisMonth}
            range={range}
            today={today}
            futureOpen
          />
          {key.length ? (
            <View accessibilityLabel="What the colours mean" className="mt-item flex-row flex-wrap gap-x-inset gap-y-inline px-margin">
              {key.map((kind) => (
                <View key={kind} accessible className="flex-row items-center gap-[6px]">
                  <View className="h-[10px] w-[10px] rounded-full" style={{ backgroundColor: kindColour[kind] }} />
                  <Text className="text-[13px] leading-[18px] text-muted-foreground">{kindWords[kind]}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <Text accessibilityRole="header" className="mb-stack mt-group px-margin font-display text-[22px] leading-[28px] text-foreground">
            {longDay(atTime(selected, null), now).toUpperCase()}
          </Text>
          {tripsOnDay.length ? (
            <View className="mb-stack gap-stack px-margin">
              {tripsOnDay.map((trip) => (
                <TripCard key={trip.id} trip={trip} />
              ))}
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={tripsOnDay.length ? undefined : (
        <View className="gap-item px-margin">
          <Text className="text-[17px] leading-[22px] text-muted-foreground">
            {failed === month && !loaded
              ? "This month couldn't be loaded. Check your connection."
              : loaded
                ? "Nothing on this day."
                : "Loading this month…"}
          </Text>
          {failed === month && !loaded ? (
            <Button variant="tinted" onPress={() => void load(shown.current)}>
              Try again
            </Button>
          ) : null}
        </View>
      )}
      ListFooterComponent={
        team?.isStaff ? (
          <View className="mt-group px-margin">
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/event/edit", params: { date: selected } })}>
              Add an event on this day
            </Button>
          </View>
        ) : undefined
      }
    />
  );
}
