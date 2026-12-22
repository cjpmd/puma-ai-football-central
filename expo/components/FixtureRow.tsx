import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { clock, weekdayShort } from "@/lib/format";
import { me, type Fixture } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** One line of the fixture list: the day as the scoreboard sets it, what it is, and where the reply stands. */
export function FixtureRow({ fixture }: { fixture: Fixture }) {
  const c = useThemeColors();
  const { replies } = useStore();
  const current = replies[fixture.id];
  const title = fixture.opponent ? `v ${fixture.opponent}` : "Training";
  const state = current === "going" ? `${me.child} is going` : current === "out" ? `${me.child} can't make it` : "No reply yet";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${weekdayShort(fixture.start)} ${fixture.start.getDate()} at ${clock(fixture.start)}. ${state}`}
      onPress={() => router.push({ pathname: "/event/[id]", params: { id: fixture.id } })}
      className="min-h-[68px] flex-row items-center gap-inset px-margin active:bg-secondary"
    >
      <View className="w-[44px] items-center">
        <Text className="font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
          {fixture.start.getDate()}
        </Text>
        <Text className="font-display-semi text-[13px] leading-[16px] text-muted-foreground">{weekdayShort(fixture.start)}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{title}</Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground" numberOfLines={1}>
          {clock(fixture.start)} at {fixture.place}
        </Text>
      </View>
      {current ? (
        <SymbolView
          {...symbolProps(current === "going" ? "checkmark.circle.fill" : "xmark.circle.fill")}
          size={26}
          tintColor={current === "going" ? c.success : c.mutedForeground}
        />
      ) : (
        <Text className="font-display-semi text-[17px] leading-[22px] text-primary">REPLY</Text>
      )}
    </Pressable>
  );
}

export function FixtureSeparator() {
  return <View className="ml-[80px] mr-margin h-hairline bg-border" />;
}
