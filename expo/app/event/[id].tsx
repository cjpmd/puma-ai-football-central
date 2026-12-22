import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControl } from "@/components/AvailabilityControl";
import { FixtureHero } from "@/components/FixtureHero";
import { EmptyState } from "@/components/native";
import { clock } from "@/lib/format";
import { readable } from "@/lib/layout";
import { squadReplies } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { space } from "@/lib/theme";

function Fact({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View>
      <View accessible className="min-h-[52px] flex-row items-center gap-item">
        <Text className="w-[96px] text-[15px] leading-[20px] text-muted-foreground">{label}</Text>
        <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{value}</Text>
      </View>
      {last ? null : <View className="ml-[108px] h-hairline bg-border" />}
    </View>
  );
}

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { upcoming, replies } = useStore();
  const fixture = upcoming.find((f) => f.id === id);

  if (!fixture) {
    return (
      <View className="flex-1 bg-background">
        <EmptyState title="This fixture has gone" description="It has started or is no longer in the list." />
      </View>
    );
  }

  const others = squadReplies(fixture);
  const mine = replies[fixture.id];
  const going = others.going + (mine === "going" ? 1 : 0);
  const out = others.out + (mine === "out" ? 1 : 0);
  const waiting = others.waiting + (mine ? 0 : 1);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <FixtureHero fixture={fixture} />
      <View className="mt-group">
        <AvailabilityControl fixture={fixture} />
      </View>

      <View className="mt-pause">
        <Fact label="Meet" value={clock(fixture.meet)} />
        <Fact label="Finishes" value={clock(new Date(fixture.start.getTime() + fixture.minutes * 60_000))} />
        <Fact label="Kit" value={fixture.kit} last />
      </View>

      <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
        SQUAD REPLIES
      </Text>
      <View
        accessible
        accessibilityLabel={`${going} going, ${out} can't make it, ${waiting} yet to reply`}
        className="flex-row"
      >
        <View className="flex-1">
          <Text className="font-display text-[44px] leading-[52px] text-success" style={{ fontVariant: ["tabular-nums"] }}>{going}</Text>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">Going</Text>
        </View>
        <View className="flex-1">
          <Text className="font-display text-[44px] leading-[52px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>{out}</Text>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">Can't make it</Text>
        </View>
        <View className="flex-1">
          <Text className="font-display text-[44px] leading-[52px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>{waiting}</Text>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">Yet to reply</Text>
        </View>
      </View>
    </ScrollView>
  );
}
