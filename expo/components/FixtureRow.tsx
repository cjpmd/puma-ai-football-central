import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import type { Fixture } from "@/lib/club";
import { colourOf } from "@/lib/event-kinds";
import { fixtureStart, weekdayShort } from "@/lib/format";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

import { fixtureHeadline } from "./FixtureHero";

/** One line of the fixture list: the day as the scoreboard sets it, what it is, and where the replies stand. */
export function FixtureRow({ fixture }: { fixture: Fixture }) {
  const c = useThemeColors();
  const start = fixtureStart(fixture);
  const title = fixtureHeadline(fixture);
  const owed = fixture.replies.filter((reply) => reply.going === null).length;
  const going = fixture.replies.some((reply) => reply.going === true);
  const state =
    fixture.replies.length === 0 ? "" : owed > 0 ? "Reply needed" : going ? "Going" : "Can't make it";
  const detail = [fixture.startTime, fixture.place].filter(Boolean).join(" at ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${weekdayShort(start)} ${start.getDate()}${fixture.startTime ? ` at ${fixture.startTime}` : ""}. ${state}`}
      onPress={() => router.push({ pathname: "/event/[id]", params: { id: fixture.id } })}
      className="min-h-[68px] flex-row items-center gap-inset px-margin active:bg-secondary"
    >
      <View className="w-[44px] items-center">
        <Text className="font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
          {start.getDate()}
        </Text>
        <Text className="font-display-semi text-[13px] leading-[16px] text-muted-foreground">{weekdayShort(start)}</Text>
      </View>
      <View className="h-[40px] w-[4px] rounded-full" style={{ backgroundColor: colourOf(fixture.typeLabel) }} />
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground" numberOfLines={1}>
          {[detail, fixture.typeLabel].filter(Boolean).join(" · ")}
        </Text>
      </View>
      {fixture.replies.length === 0 ? (
        <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
      ) : owed > 0 ? (
        <Text className="font-display-semi text-[17px] leading-[22px] text-primary">REPLY</Text>
      ) : (
        <SymbolView
          {...symbolProps(going ? "checkmark.circle.fill" : "xmark.circle.fill")}
          size={26}
          tintColor={going ? c.success : c.mutedForeground}
        />
      )}
    </Pressable>
  );
}

export function FixtureSeparator() {
  return <View className="ml-[100px] mr-margin h-hairline bg-border" />;
}
