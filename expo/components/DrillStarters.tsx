import { SymbolView } from "expo-symbols";
import { memo, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DrillStill } from "@/components/DrillDrawing";
import { type DrillBoard, emptyBoard, playerCount } from "@/lib/drill-board";
import { AGE_BANDS, agesOf, FORMATS, type StarterDrill, type StarterFilter, startersFor, TOPICS } from "@/lib/drill-starters";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const FILTERS = [
  { key: "age", any: "Any age", choices: AGE_BANDS.map((band) => band.name) },
  { key: "format", any: "Any size", choices: [...FORMATS] },
  { key: "topic", any: "Any subject", choices: [...TOPICS] },
] as const;

// Drawn once each: working them out again for every filter tapped would be felt.
const drawn = new Map<string, DrillBoard>();
const boardOf = (drill: StarterDrill) => {
  const board = drawn.get(drill.name) ?? drill.board();
  drawn.set(drill.name, board);
  return board;
};
const BLANK = emptyBoard();

const Choice = memo(function Choice({ title, facts, about, board, onPress }: { title: string; facts: string; about?: string; board: DrillBoard; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${facts}`} onPress={onPress} className="mx-margin mb-stack flex-row gap-item rounded-card bg-card p-item active:bg-secondary">
      <DrillStill board={board} width={124} />
      <View className="flex-1 justify-center">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={2}>
          {title}
        </Text>
        <Text className="mt-[2px] text-[13px] leading-[18px] text-primary" numberOfLines={2}>
          {facts}
        </Text>
        {about ? (
          <Text className="mt-[2px] text-[13px] leading-[18px] text-muted-foreground" numberOfLines={2}>
            {about}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});

/** Somewhere to begin: an empty area, or a ready-made drill to change. The same ones as on the website. */
export function DrillStarters({ onPick, onLeave }: { onPick: (board: DrillBoard, starter: StarterDrill | null) => void; onLeave: () => void }) {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [filter, setFilter] = useState<StarterFilter>({ age: null, format: null, topic: null });
  const [open, setOpen] = useState<keyof StarterFilter | null>(null);
  const shown = useMemo(() => startersFor(filter), [filter]);
  const opened = FILTERS.find((one) => one.key === open);

  return (
    <FlatList
      className="flex-1 bg-background"
      data={shown}
      keyExtractor={(drill) => drill.name}
      initialNumToRender={6}
      windowSize={5}
      contentContainerStyle={{ paddingTop: insets.top + space.stack, paddingBottom: insets.bottom + space.group }}
      ListHeaderComponent={
        <View className="mb-stack">
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onLeave} className="ml-stack h-[44px] w-[44px] items-center justify-center rounded-control active:bg-secondary">
            <SymbolView {...symbolProps("chevron.left")} size={22} tintColor={c.primary} />
          </Pressable>
          <Text accessibilityRole="header" className="px-margin font-display text-[40px] leading-[46px] text-foreground">
            DRAW A DRILL
          </Text>
          <Text className="mb-inset px-margin text-[17px] leading-[24px] text-muted-foreground">Start with an empty area, or pick a drill and make it yours.</Text>
          <Choice title="Empty area" facts="Draw your own" board={BLANK} onPress={() => onPick(emptyBoard(), null)} />
          <Text accessibilityRole="header" className="mb-stack mt-inset px-margin font-display text-[22px] leading-[28px] text-foreground">
            READY-MADE DRILLS
          </Text>
          <View className="flex-row flex-wrap gap-stack px-margin">
            {FILTERS.map(({ key, any }) => {
              const chosen = filter[key];
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={chosen ?? any}
                  accessibilityState={{ expanded: open === key, selected: !!chosen }}
                  onPress={() => setOpen(open === key ? null : key)}
                  className={`min-h-[44px] grow flex-row items-center justify-center gap-inline rounded-control px-stack ${chosen ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
                >
                  <Text className={`shrink text-[15px] font-semibold ${chosen ? "text-primary-foreground" : "text-foreground"}`} numberOfLines={1}>
                    {chosen ?? any}
                  </Text>
                  <SymbolView {...symbolProps(open === key ? "chevron.up" : "chevron.down")} size={14} tintColor={chosen ? c.primaryForeground : c.mutedForeground} />
                </Pressable>
              );
            })}
          </View>
          {opened ? (
            <ScrollView key={opened.key} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.stack, paddingHorizontal: space.margin, paddingTop: space.stack }}>
              {[null, ...opened.choices].map((choice) => {
                const on = filter[opened.key] === choice;
                return (
                  <Pressable
                    key={choice ?? "any"}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => {
                      setFilter({ ...filter, [opened.key]: choice });
                      setOpen(null);
                    }}
                    className={`min-h-[44px] items-center justify-center rounded-full px-4 ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
                  >
                    <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{choice ?? opened.any}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          <Text className="mt-item px-margin text-[13px] leading-[18px] text-muted-foreground" accessibilityLiveRegion="polite">
            {shown.length === 0 ? "No drill matches all of those. Try taking one off." : `${shown.length} ${shown.length === 1 ? "drill" : "drills"}`}
          </Text>
        </View>
      }
      renderItem={({ item }) => {
        const board = boardOf(item);
        return <Choice title={item.name} facts={`${agesOf(item)}, ${playerCount(board)} players, ${item.minutes} min`} about={item.words.description} board={board} onPress={() => onPick(board, item)} />;
      }}
    />
  );
}
