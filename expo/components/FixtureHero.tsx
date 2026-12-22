import { Text, View } from "react-native";

import { DisplayText } from "@/components/ui/DisplayText";
import { clock, longDay, untilText } from "@/lib/format";
import type { Fixture } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { fonts, useThemeColors } from "@/lib/theme";

/** A fixture set like a scoreboard line: who, in the largest type the width takes, then the time it starts. */
export function FixtureHero({ fixture }: { fixture: Fixture }) {
  const c = useThemeColors();
  const { now } = useStore();
  const headline = fixture.opponent ? `V ${fixture.opponent.toUpperCase()}` : "TRAINING";

  return (
    <View accessible accessibilityRole="header" accessibilityLabel={`${fixture.opponent ? `Match against ${fixture.opponent}` : "Training"}, ${longDay(fixture.start, now)} at ${clock(fixture.start)}, ${fixture.place}`}>
      <View className="flex-row items-baseline justify-between gap-item">
        <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{longDay(fixture.start, now)}</Text>
        <Text className="font-display-semi text-[17px] leading-[22px] text-primary">{untilText(fixture.start, now).toUpperCase()}</Text>
      </View>
      <View className="mt-inline">
        <DisplayText size={84} fit weight="400" family={fonts.display} letterSpacing={-1} style={{ color: c.foreground, lineHeight: 96 }}>
          {headline}
        </DisplayText>
      </View>
      <View className="flex-row items-baseline gap-item">
        <Text className="font-display text-[44px] leading-[52px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
          {clock(fixture.start)}
        </Text>
        <Text className="flex-1 text-[17px] leading-[22px] text-foreground">
          {fixture.kind === "match" ? (fixture.home ? "Home at " : "Away at ") : "At "}
          {fixture.place}
        </Text>
      </View>
    </View>
  );
}
