import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControls } from "@/components/AvailabilityControl";
import { FixtureHero } from "@/components/FixtureHero";
import { EmptyState } from "@/components/native";
import { ListSkeleton } from "@/components/ScreenStates";
import { getFixture, type GetFixtureOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { fixtureEnd } from "@/lib/format";
import { readable } from "@/lib/layout";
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
  const { upcoming, now } = useClub();
  const [detail, setDetail] = useState<GetFixtureOutput | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    getFixture({ id })
      .then((found) => {
        if (live) setDetail(found);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [id]);

  // The list's copy carries a reply the moment it is tapped; the detail fills in what only staff see.
  const fixture = upcoming.find((f) => f.id === id) ?? detail?.fixture;

  if (!fixture) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed ? <EmptyState title="This fixture can't be shown" description="It may have been removed, or your connection dropped." /> : <ListSkeleton />}
      </View>
    );
  }

  const facts: { label: string; value: string }[] = [];
  if (fixture.meetTime) facts.push({ label: "Meet", value: fixture.meetTime });
  if (fixture.endTime) facts.push({ label: "Finishes", value: fixture.endTime });
  if (fixture.isMatch) facts.push({ label: "Type", value: fixture.typeLabel });
  if (fixture.kit) facts.push({ label: "Kit", value: fixture.kit });
  const squad = detail?.squadReplies ?? null;
  const open = fixtureEnd(fixture) > now;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <FixtureHero fixture={fixture} />
      {open ? <AvailabilityControls fixture={fixture} /> : null}

      {facts.length > 0 ? (
        <View className="mt-pause">
          {facts.map((fact, index) => (
            <Fact key={fact.label} label={fact.label} value={fact.value} last={index === facts.length - 1} />
          ))}
        </View>
      ) : null}

      {fixture.notes ? <Text className="mt-group text-[17px] leading-[24px] text-foreground">{fixture.notes}</Text> : null}

      {squad ? (
        <>
          <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
            SQUAD REPLIES
          </Text>
          <View accessible accessibilityLabel={`${squad.going} going, ${squad.out} can't make it, ${squad.waiting} yet to reply`} className="flex-row">
            <View className="flex-1">
              <Text className="font-display text-[44px] leading-[52px] text-success" style={{ fontVariant: ["tabular-nums"] }}>
                {squad.going}
              </Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Going</Text>
            </View>
            <View className="flex-1">
              <Text className="font-display text-[44px] leading-[52px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                {squad.out}
              </Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Can't make it</Text>
            </View>
            <View className="flex-1">
              <Text className="font-display text-[44px] leading-[52px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                {squad.waiting}
              </Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Yet to reply</Text>
            </View>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}
