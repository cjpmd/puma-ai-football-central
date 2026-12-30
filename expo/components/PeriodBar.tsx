import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef } from "react";
import { Pressable, ScrollView, type ScrollViewInstance, Text, View } from "react-native";

import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const NARROWEST = 46;
const GAP = 3;

interface PeriodBarProps {
  periods: readonly { number: number; minutes: number }[];
  index: number;
  onChange: (index: number) => void;
  /** Leave out where periods can only be looked at. */
  onAdd?: (() => void) | undefined;
  /** Takes out the chosen period. Greyed out on the first, which a team always keeps. */
  onRemove?: (() => void) | undefined;
}

/** The match from start to finish on one line: each period as wide as it is long. It slides sideways once there are too many to fit. */
export function PeriodBar({ periods, index, onChange, onAdd, onRemove }: PeriodBarProps) {
  const c = useThemeColors();
  const strip = useRef<ScrollViewInstance>(null);
  const places = useRef<number[]>([]);
  // The chosen period is always in view, with the one before it: a new one is at the far end, and one may just have been taken out.
  const reveal = useCallback(() => {
    strip.current?.scrollTo({ x: Math.max(0, (places.current[index] ?? 0) - NARROWEST - GAP), animated: true });
  }, [index]);
  useEffect(reveal, [reveal, periods.length]);
  let from = 0;
  return (
    <View className="flex-row items-center gap-stack">
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        className="flex-1"
        accessibilityRole="tablist"
        onContentSizeChange={reveal}
        contentContainerStyle={{ flexGrow: 1, gap: GAP, borderRadius: 12, overflow: "hidden" }}
      >
        {periods.map((period, at) => {
          const on = at === index;
          const start = from;
          from += period.minutes;
          return (
            <Pressable
              key={period.number}
              onLayout={(event) => {
                places.current[at] = event.nativeEvent.layout.x;
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              accessibilityLabel={`Period ${period.number}, minutes ${start} to ${from}`}
              onPress={() => {
                tick();
                onChange(at);
              }}
              style={{ flexGrow: period.minutes, flexBasis: 0, minWidth: NARROWEST }}
              className={`h-[48px] items-center justify-center rounded-[5px] ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
            >
              <Text maxFontSizeMultiplier={1.2} className={`font-display-semi text-[19px] leading-[22px] ${on ? "text-primary-foreground" : "text-foreground"}`}>
                {period.number}
              </Text>
              <Text maxFontSizeMultiplier={1.2} className={`text-[12px] leading-[15px] ${on ? "text-primary-foreground" : "text-muted-foreground"}`} style={{ fontVariant: ["tabular-nums"] }}>
                {period.minutes}'
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {onAdd || onRemove ? (
        // Always both, so that nothing moves as periods come and go.
        <View className="flex-row overflow-hidden rounded-control bg-secondary">
          {(
            [
              { symbol: "minus", label: index > 0 ? `Remove period ${periods[index]?.number}` : "Remove period", press: index > 0 ? onRemove : undefined },
              { symbol: "plus", label: "Add period", press: onAdd },
            ] as const
          ).map(({ symbol, label, press }) => (
            <Pressable
              key={symbol}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ disabled: !press }}
              disabled={!press}
              onPress={() => {
                tick();
                press?.();
              }}
              className={`h-[48px] w-[44px] items-center justify-center active:bg-primary/15 ${press ? "" : "opacity-30"}`}
            >
              <SymbolView {...symbolProps(symbol)} size={20} tintColor={c.primary} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
