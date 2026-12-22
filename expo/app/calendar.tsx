import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FixtureRow, FixtureSeparator } from "@/components/FixtureRow";
import { Button } from "@/components/ui/Button";
import { type DayMark, dayKey, MonthGrid, type YearMonth } from "@/components/ui/MonthGrid";
import { listCalendar } from "@/lib/api.gen";
import { type Fixture, useClub } from "@/lib/club";
import { atTime, longDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

const two = (n: number) => String(n).padStart(2, "0");
const monthKey = ({ year, month }: YearMonth) => `${year}-${two(month + 1)}`;

/** Every event the team has, month by month: what is coming and everything already played. */
export default function CalendarScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const { team, now } = useClub();
  const teamId = team?.id ?? null;
  const today = useMemo(() => new Date(), []);
  const [selected, setSelected] = useState(() => dayKey(today));
  const [months, setMonths] = useState<Record<string, Fixture[]>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const shown = useRef<YearMonth>({ year: today.getFullYear(), month: today.getMonth() });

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
  const marks = useMemo(() => {
    const byDay: Record<string, DayMark> = {};
    for (const event of events) {
      const before = byDay[event.date];
      const label = event.isMatch ? `${event.typeLabel} against ${event.title}` : event.title;
      byDay[event.date] = { level: event.isMatch || before?.level === 3 ? 3 : 1, label: before ? `${before.label}, ${label}` : label };
    }
    return byDay;
  }, [events]);
  const onDay = events.filter((event) => event.date === selected);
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
          <Text accessibilityRole="header" className="mb-item px-margin font-display text-[40px] leading-[46px] text-foreground">
            CALENDAR
          </Text>
          <MonthGrid
            marks={marks}
            selected={selected}
            onSelect={setSelected}
            onMonthChange={(next) => {
              shown.current = next;
              void load(next);
            }}
            initialMonth={{ year: today.getFullYear(), month: today.getMonth() }}
            range={range}
            onTint={c.primaryForeground}
            today={today}
            futureOpen
          />
          <Text accessibilityRole="header" className="mb-stack mt-group px-margin font-display text-[22px] leading-[28px] text-foreground">
            {longDay(atTime(selected, null), now).toUpperCase()}
          </Text>
        </View>
      }
      ListEmptyComponent={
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
      }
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
