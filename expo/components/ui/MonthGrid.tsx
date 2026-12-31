import { SymbolView } from "expo-symbols";
import { memo, type Ref, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  type ColorValue,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  Settings,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { tick } from "@/lib/haptics";
import { tempo, useReduceMotion } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

export type YearMonth = { year: number; month: number };

export type DayMark = {
  /** A dot for each kind of thing on the day; the first three are drawn. */
  dots: ColorValue[];
  /** Something lasting several days: one band across them, rounded where it begins and ends. */
  band?: { color: ColorValue; first: boolean; last: boolean };
  /** Read by VoiceOver after the date: "training, trip to Holland". */
  label: string;
};

export type MonthGridHandle = {
  /** Pages to a month, as the arrows do; for a Today button. */
  show: (month: YearMonth) => void;
};

export type MonthGridProps = {
  /** Marks by local date key, `dayKey(date)`: "2026-11-04". */
  marks: Readonly<Record<string, DayMark>>;
  selected?: string | null;
  onSelect?: (key: string) => void;
  onMonthChange?: (month: YearMonth) => void;
  /** First month shown; defaults to this month. */
  initialMonth?: YearMonth;
  /** Months the pager reaches; defaults to the 24 months up to this one. */
  range?: { from: YearMonth; to: YearMonth };
  /** 0 is Sunday. Defaults to the device's calendar setting. */
  firstWeekday?: number;
  /** Days after this one are dimmed and can't be picked. */
  today?: Date;
  /** A calendar of what is planned: days after today stay bright and can be picked. */
  futureOpen?: boolean;
  ref?: Ref<MonthGridHandle>;
};

const CELL = 46;
const RING = 30;
const ROWS = 6;
const TITLE = 28;

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// CLDR weekData: regions whose week starts on a day other than Monday.
const SUNDAY_FIRST = new Set(
  "AG AS BD BR BS BT BW BZ CA CN CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW".split(" "),
);
const SATURDAY_FIRST = new Set("AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split(" "));
const WEEKDAY_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function regionFirstWeekday(region: string): number {
  const r = region.toUpperCase();
  return SUNDAY_FIRST.has(r) ? 0 : SATURDAY_FIRST.has(r) ? 6 : r === "MV" ? 5 : 1;
}

/** The first day of the week the person's calendar uses, 0 for Sunday. */
export function deviceFirstWeekday(): number {
  // Hermes has no Intl.Locale, and its locale drops the iOS region override: en_US@rg=sezzzz resolves to "en-US".
  if (Platform.OS === "ios") {
    const custom = (Settings.get("AppleFirstWeekday") as { gregorian?: number } | undefined)?.gregorian;
    if (typeof custom === "number" && custom >= 1 && custom <= 7) return custom - 1;
    const locale = Settings.get("AppleLocale");
    if (typeof locale === "string") {
      const fw = WEEKDAY_CODES.indexOf(/[@;]fw=([a-z]{3})/i.exec(locale)?.[1]?.toLowerCase() ?? "");
      if (fw >= 0) return fw;
      const region = /[@;]rg=([a-z]{2})/i.exec(locale)?.[1] ?? /^[a-z]{2,3}[_-](?:[A-Za-z]{4}[_-])?([A-Z]{2})\b/.exec(locale)?.[1];
      if (region) return regionFirstWeekday(region);
    }
  }
  const tag = Intl.DateTimeFormat().resolvedOptions().locale;
  const LocaleCtor = (Intl as unknown as { Locale?: new (tag: string) => Record<string, unknown> }).Locale;
  if (LocaleCtor) {
    const locale = new LocaleCtor(tag);
    const info = (typeof locale.getWeekInfo === "function" ? (locale.getWeekInfo as () => unknown)() : locale.weekInfo) as
      | { firstDay?: number }
      | undefined;
    if (info?.firstDay) return info.firstDay % 7;
  }
  const fw = WEEKDAY_CODES.indexOf(/-u-(?:.*-)?fw-([a-z]{3})/.exec(tag)?.[1] ?? "");
  if (fw >= 0) return fw;
  const region = /-([A-Z]{2})(?:-|$)/.exec(tag)?.[1];
  return region ? regionFirstWeekday(region) : 1;
}

let formatters: { day: Intl.DateTimeFormat; month: Intl.DateTimeFormat; weekday: Intl.DateTimeFormat } | null = null;
function format() {
  formatters ??= {
    day: new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }),
    month: new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }),
    weekday: new Intl.DateTimeFormat(undefined, { weekday: "narrow" }),
  };
  return formatters;
}

const addMonths = ({ year, month }: YearMonth, n: number): YearMonth => {
  const d = new Date(year, month + n, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
};
const monthIndex = (m: YearMonth) => m.year * 12 + m.month;

type Cell = { key: string; day: number; label: string } | null;

function weeksOf({ year, month }: YearMonth, firstWeekday: number): Cell[][] {
  const lead = (new Date(year, month, 1).getDay() - firstWeekday + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: Cell[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= days; day++) {
    // Built from calendar fields, never by adding milliseconds, so DST and midnight can't shift a day.
    const date = new Date(year, month, day);
    cells.push({ key: dayKey(date), day, label: format().day.format(date) });
  }
  while (cells.length < ROWS * 7) cells.push(null);
  return Array.from({ length: ROWS }, (_, r) => cells.slice(r * 7, r * 7 + 7));
}

/** A paging month calendar: seven `flex: 1` cells a row, a dot for each kind of thing on a day, today ringed. */
export function MonthGrid({
  marks,
  selected = null,
  onSelect,
  onMonthChange,
  initialMonth,
  range,
  firstWeekday,
  today = new Date(),
  futureOpen = false,
  ref,
}: MonthGridProps) {
  const c = useThemeColors();
  const reduceMotion = useReduceMotion();
  const todayKey = dayKey(today);
  const thisMonth = { year: today.getFullYear(), month: today.getMonth() };
  const from = range?.from ?? addMonths(thisMonth, -23);
  const to = range?.to ?? thisMonth;
  const start = monthIndex(from);
  const months = useMemo(
    () => Array.from({ length: monthIndex(to) - start + 1 }, (_, i) => addMonths(from, i)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [start, monthIndex(to)],
  );
  const first = firstWeekday ?? deviceFirstWeekday();
  const initial = Math.min(months.length - 1, Math.max(0, monthIndex(initialMonth ?? to) - start));
  const [page, setPage] = useState(initial);
  const [width, setWidth] = useState(0);
  const list = useRef<Animated.FlatList<YearMonth>>(null);
  const scrollX = useSharedValue(0);
  // Until someone moves it, the title is the month asked for: some phones report the far left first.
  const moved = useSharedValue(false);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const weekdays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => format().weekday.format(new Date(2026, 0, 4 + ((first + i) % 7)))),
    [first],
  );

  const settle = (next: number) => {
    if (next === page || next < 0 || next >= months.length) return;
    setPage(next);
    tick();
    onMonthChange?.(months[next]);
  };
  const go = (next: number) => {
    if (next < 0 || next >= months.length) return;
    moved.value = true;
    list.current?.scrollToIndex({ index: next, animated: !reduceMotion });
    settle(next);
  };

  useImperativeHandle(ref, () => ({ show: (m: YearMonth) => go(monthIndex(m) - start) }));

  const onLayout = (e: LayoutChangeEvent) => {
    // Unrounded: paging snaps to the list's real width, and a rounded page drifts off it.
    const w = e.nativeEvent.layout.width;
    if (w !== width) {
      scrollX.value = page * w;
      setWidth(w);
    }
  };

  const roll = useAnimatedStyle(() => ({
    transform: [{ translateY: width > 0 && moved.value ? -(scrollX.value / width) * TITLE : -page * TITLE }],
  }));

  return (
    <View onLayout={onLayout}>
      <View style={styles.header}>
        <View
          style={styles.titleWindow}
          accessible
          accessibilityRole="header"
          accessibilityLabel={format().month.format(new Date(months[page].year, months[page].month, 1))}
        >
          <Animated.View style={roll}>
            {months.map((m) => (
              <Text key={monthIndex(m)} style={[styles.title, { color: c.foreground }]} numberOfLines={1}>
                {format().month.format(new Date(m.year, m.month, 1))}
              </Text>
            ))}
          </Animated.View>
        </View>
        <Arrow symbol="chevron.left" label="Previous month" disabled={page === 0} onPress={() => go(page - 1)} />
        <Arrow
          symbol="chevron.right"
          label="Next month"
          disabled={page === months.length - 1}
          onPress={() => go(page + 1)}
        />
      </View>
      <View style={styles.weekdays} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {weekdays.map((w, i) => (
          <Text key={i} style={[styles.weekday, { color: c.mutedForeground }]}>
            {w}
          </Text>
        ))}
      </View>
      {width > 0 ? (
        <Animated.FlatList
          ref={list}
          data={months}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={initial}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          windowSize={3}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          keyExtractor={(m) => String(monthIndex(m))}
          // Not every phone starts at initialScrollIndex inside another list, so it is put there once it has its size.
          onLayout={() => {
            if (!moved.value) list.current?.scrollToOffset({ offset: width * page, animated: false });
          }}
          onContentSizeChange={() => {
            if (!moved.value) list.current?.scrollToOffset({ offset: width * page, animated: false });
          }}
          onScrollBeginDrag={() => {
            moved.value = true;
          }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => settle(Math.round(e.nativeEvent.contentOffset.x / width))}
          style={{ height: CELL * ROWS }}
          renderItem={({ item, index }) => (
            <MonthPage
              month={item}
              width={width}
              current={index === page}
              first={first}
              marks={marks}
              selected={selected}
              todayKey={todayKey}
              futureOpen={futureOpen}
              reduceMotion={reduceMotion}
              onSelect={onSelect}
            />
          )}
        />
      ) : (
        <View style={{ height: CELL * ROWS }} />
      )}
    </View>
  );
}

function Arrow({ symbol, label, disabled, onPress }: { symbol: "chevron.left" | "chevron.right"; label: string; disabled: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      // A static style: NativeWind's Pressable drops the function form, and the 44 pt target with it.
      style={[styles.arrow, { opacity: disabled ? 0.3 : 1 }]}
      className="active:opacity-50"
    >
      <SymbolView {...symbolProps(symbol, { weight: "semibold" })} size={18} tintColor={c.primary} />
    </Pressable>
  );
}

type MonthPageProps = {
  month: YearMonth;
  width: number;
  current: boolean;
  first: number;
  marks: Readonly<Record<string, DayMark>>;
  selected: string | null;
  todayKey: string;
  futureOpen: boolean;
  reduceMotion: boolean;
  onSelect?: (key: string) => void;
};

const MonthPage = memo(
  function MonthPage({ month, width, current, first, marks, selected, todayKey, futureOpen, reduceMotion, onSelect }: MonthPageProps) {
    const c = useThemeColors();
    const weeks = useMemo(() => weeksOf(month, first), [month, first]);
    const cellWidth = (width - space.margin * 2) / 7;
    let at: { row: number; col: number } | null = null;
    weeks.forEach((week, row) =>
      week.forEach((cell, col) => {
        if (cell && cell.key === selected) at = { row, col };
      }),
    );
    return (
      <View
        style={[styles.page, { width }]}
        accessibilityElementsHidden={!current}
        importantForAccessibility={current ? "auto" : "no-hide-descendants"}
      >
        <Plate at={at} cellWidth={cellWidth} reduceMotion={reduceMotion} />
        {weeks.map((week, row) => (
          <View key={row} style={styles.week}>
            {week.map((cell, col) =>
              cell ? (
                <Day
                  key={cell.key}
                  dayKey={cell.key}
                  day={cell.day}
                  label={cell.label}
                  mark={marks[cell.key]}
                  isToday={cell.key === todayKey}
                  isSelected={cell.key === selected}
                  isFuture={!futureOpen && cell.key > todayKey}
                  foreground={c.foreground}
                  muted={c.mutedForeground}
                  onSelect={onSelect}
                />
              ) : (
                <View key={`blank-${col}`} style={styles.cell} />
              ),
            )}
          </View>
        ))}
      </View>
    );
  },
  (a, b) =>
    a.month === b.month &&
    a.width === b.width &&
    a.current === b.current &&
    a.first === b.first &&
    a.marks === b.marks &&
    a.todayKey === b.todayKey &&
    a.futureOpen === b.futureOpen &&
    a.reduceMotion === b.reduceMotion &&
    a.onSelect === b.onSelect &&
    // Only the pages holding the old or new selection redraw when it moves.
    (a.selected === b.selected ||
      (!a.selected?.startsWith(monthPrefix(a.month)) && !b.selected?.startsWith(monthPrefix(b.month)))),
);

const monthPrefix = (m: YearMonth) => `${m.year}-${String(m.month + 1).padStart(2, "0")}-`;

function Plate({ at, cellWidth, reduceMotion }: { at: { row: number; col: number } | null; cellWidth: number; reduceMotion: boolean }) {
  const c = useThemeColors();
  const x = useSharedValue(at ? at.col * cellWidth : 0);
  const y = useSharedValue(at ? at.row * CELL : 0);
  const was = useRef(at);
  useEffect(() => {
    if (!at) {
      was.current = null;
      return;
    }
    const tx = at.col * cellWidth;
    const ty = at.row * CELL;
    if (was.current && !reduceMotion) {
      const spring = { dampingRatio: 0.82, duration: tempo.press + 60 };
      x.value = withSpring(tx, spring);
      y.value = withSpring(ty, spring);
    } else {
      x.value = tx;
      y.value = ty;
    }
    was.current = at;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at?.row, at?.col, cellWidth]);
  return <PlateView x={x} y={y} width={cellWidth} visible={Boolean(at)} color={c.secondary} />;
}

function PlateView({ x, y, width, visible, color }: { x: SharedValue<number>; y: SharedValue<number>; width: number; visible: boolean; color: string }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  if (!visible) return null;
  return <Animated.View pointerEvents="none" style={[styles.plate, { width: width - 2, backgroundColor: color }, style]} />;
}

type DayProps = {
  dayKey: string;
  day: number;
  label: string;
  mark?: DayMark;
  isToday: boolean;
  isSelected: boolean;
  isFuture: boolean;
  foreground: string;
  muted: string;
  onSelect?: (key: string) => void;
};

const Day = memo(function Day({ dayKey: key, day, label, mark, isToday, isSelected, isFuture, foreground, muted, onSelect }: DayProps) {
  const ink = isFuture ? muted : foreground;
  return (
    <Pressable
      style={styles.cell}
      disabled={isFuture}
      onPress={() => {
        if (isSelected) return;
        tick();
        onSelect?.(key);
      }}
      accessibilityRole="button"
      accessibilityLabel={[label, mark?.label, isToday ? "today" : null].filter(Boolean).join(", ")}
      accessibilityState={{ selected: isSelected, disabled: isFuture }}
    >
      {mark?.band ? (
        <View
          style={[
            styles.band,
            { backgroundColor: mark.band.color },
            mark.band.first ? { left: 4, borderTopLeftRadius: RING / 2, borderBottomLeftRadius: RING / 2 } : null,
            mark.band.last ? { right: 4, borderTopRightRadius: RING / 2, borderBottomRightRadius: RING / 2 } : null,
          ]}
        />
      ) : null}
      {isToday ? <View style={[styles.ring, { borderColor: foreground }]} /> : null}
      <Text
        style={[styles.number, { color: ink, fontWeight: isToday || isSelected ? "700" : "400", opacity: isFuture ? 0.5 : 1 }]}
        allowFontScaling={false}
      >
        {day}
      </Text>
      <View style={styles.dots}>{mark?.dots.slice(0, 3).map((dot, i) => <View key={i} style={[styles.dot, { backgroundColor: dot }]} />)}</View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingLeft: space.margin, paddingRight: space.margin - 10, height: 44 },
  titleWindow: { flex: 1, height: TITLE, overflow: "hidden" },
  title: { height: TITLE, fontSize: 20, lineHeight: TITLE, fontWeight: "600" },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  weekdays: { flexDirection: "row", paddingHorizontal: space.margin, paddingTop: space.stack, paddingBottom: space.inline },
  weekday: { flex: 1, textAlign: "center", fontSize: 13, lineHeight: 18, fontWeight: "600" },
  page: { paddingHorizontal: space.margin },
  week: { flexDirection: "row", height: CELL },
  cell: { flex: 1, alignItems: "center", paddingTop: 7 },
  plate: { position: "absolute", left: space.margin + 1, top: 1, height: CELL - 2, borderRadius: 14 },
  band: { position: "absolute", top: 3, left: 0, right: 0, height: RING, opacity: 0.4 },
  ring: { position: "absolute", top: 3, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 1.5 },
  dots: { flexDirection: "row", gap: 3, height: 6, marginTop: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  number: { fontSize: 17, lineHeight: 22, fontVariant: ["tabular-nums"] },
});
