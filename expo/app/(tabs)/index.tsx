import { LinearGradient } from "expo-linear-gradient";
import { FlatList, Platform, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControl } from "@/components/AvailabilityControl";
import { FixtureHero } from "@/components/FixtureHero";
import { FixtureRow, FixtureSeparator } from "@/components/FixtureRow";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { monthShort } from "@/lib/format";
import { readable } from "@/lib/layout";
import { team, type Result } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { space, useThemeColors } from "@/lib/theme";

function ResultRow({ result }: { result: Result }) {
  const outcome = result.scored > result.conceded ? "W" : result.scored === result.conceded ? "D" : "L";
  const word = outcome === "W" ? "Won" : outcome === "D" ? "Drew" : "Lost";
  return (
    <View
      accessible
      accessibilityLabel={`${word} ${result.scored} ${result.conceded} against ${result.opponent}, ${result.date.getDate()} ${monthShort(result.date)}`}
      className="min-h-[52px] flex-row items-center gap-inset px-margin"
    >
      <Text className={outcome === "W" ? "w-[44px] text-center font-display text-[22px] leading-[28px] text-success" : "w-[44px] text-center font-display text-[22px] leading-[28px] text-muted-foreground"}>
        {outcome}
      </Text>
      <Text className="w-[52px] font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
        {result.scored}–{result.conceded}
      </Text>
      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">v {result.opponent}</Text>
      <Text className="text-[15px] leading-[20px] text-muted-foreground">
        {result.date.getDate()} {monthShort(result.date)}
      </Text>
    </View>
  );
}

export default function FixturesScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { upcoming, results, setExample } = useStore();
  const c = useThemeColors();
  const next = upcoming[0];
  const later = upcoming.slice(1);

  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  if (!next) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top, paddingBottom: clearance }}>
        <EmptyState
          title="No fixtures yet"
          description="Your team's matches and training appear here."
          action={{ label: "Show the example team", onPress: () => setExample(true) }}
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {/* Floodlight from above the pitch: the ground is lit at the top, where the next fixture stands. */}
      <LinearGradient
        pointerEvents="none"
        colors={[`${c.primary}38`, `${c.primary}00`]}
        style={[StyleSheet.absoluteFill, { height: 360 }]}
      />
    <FlatList
      className="flex-1"
      contentInsetAdjustmentBehavior="automatic"
      data={later}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <FixtureRow fixture={item} />}
      ItemSeparatorComponent={FixtureSeparator}
      contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
      ListHeaderComponent={
        <View>
          <View className="px-margin">
            <Text className="mb-item font-display-semi text-[15px] leading-[20px] text-muted-foreground">{team.name.toUpperCase()}</Text>
            <FixtureHero fixture={next} />
            <View className="mt-group">
              <AvailabilityControl fixture={next} />
            </View>
          </View>
          <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
            COMING UP
          </Text>
        </View>
      }
      ListFooterComponent={
        results.length > 0 ? (
          <View>
            <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
              RESULTS
            </Text>
            {results.map((result) => (
              <ResultRow key={result.id} result={result} />
            ))}
          </View>
        ) : undefined
      }
    />
    </View>
  );
}
