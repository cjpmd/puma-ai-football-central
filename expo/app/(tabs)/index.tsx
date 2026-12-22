import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControls } from "@/components/AvailabilityControl";
import { FixtureHero } from "@/components/FixtureHero";
import { FixtureRow, FixtureSeparator } from "@/components/FixtureRow";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { MenuButton } from "@/components/native";
import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { type Fixture, useClub } from "@/lib/club";
import { fixtureStart, monthShort } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

function ResultRows({ fixture }: { fixture: Fixture }) {
  const router = useRouter();
  const date = fixtureStart(fixture);
  return (
    <>
      {fixture.scores.map((score, index) => {
        const outcome = score.scored > score.conceded ? "W" : score.scored === score.conceded ? "D" : "L";
        const word = outcome === "W" ? "Won" : outcome === "D" ? "Drew" : "Lost";
        return (
          <Pressable
            key={index}
            accessibilityRole="button"
            accessibilityLabel={`${word} ${score.scored} ${score.conceded} against ${fixture.title}${score.label ? `, ${score.label}` : ""}, ${date.getDate()} ${monthShort(date)}. Open`}
            onPress={() => router.push({ pathname: "/event/[id]", params: { id: fixture.id } })}
            className="min-h-[52px] flex-row items-center gap-inset px-margin active:bg-secondary"
          >
            <Text
              className={
                outcome === "W"
                  ? "w-[44px] text-center font-display text-[22px] leading-[28px] text-success"
                  : "w-[44px] text-center font-display text-[22px] leading-[28px] text-muted-foreground"
              }
            >
              {outcome}
            </Text>
            <Text className="min-w-[52px] font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
              {score.scored}–{score.conceded}
            </Text>
            <View className="flex-1">
              <Text className="text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
                v {fixture.title}
              </Text>
              {score.label ? <Text className="text-[13px] leading-[16px] text-muted-foreground">{score.label}</Text> : null}
            </View>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              {date.getDate()} {monthShort(date)}
            </Text>
          </Pressable>
        );
      })}
    </>
  );
}

export default function FixturesScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const { status, me, team, selectTeam, upcoming, results, refresh, refreshing, refreshIfStale } = useClub();
  const next = upcoming[0];
  const later = upcoming.slice(1);
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  useFocusEffect(
    useCallback(() => {
      refreshIfStale();
    }, [refreshIfStale]),
  );

  const pulled = () => {
    void refresh().then((ok) => {
      if (!ok) toast.show({ message: "Couldn't refresh. Check your connection." });
    });
  };

  const teamLine = team ? (
    // Above the fixture below it, so the team menu opens over the screen rather than under it.
    <View className="mb-item min-h-[28px] flex-row items-center justify-between gap-item px-margin" style={{ zIndex: 1 }}>
      <Text className="flex-1 font-display-semi text-[15px] leading-[20px] text-muted-foreground" numberOfLines={1}>
        {team.name.toUpperCase()}
      </Text>
      {me && me.teams.length > 1 ? (
        <MenuButton
          label="Change team"
          actions={me.teams.filter((t) => t.id !== team.id).map((t) => ({ label: t.name, onPress: () => selectTeam(t.id) }))}
        />
      ) : null}
    </View>
  ) : null;

  let header;
  if (status === "loading") {
    header = <ListSkeleton />;
  } else if (status !== "ready") {
    header = <LoadFailed what="your fixtures" unavailable={status === "unavailable"} onRetry={pulled} />;
  } else if (!team) {
    header = (
      <View className="gap-item px-margin">
        <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
          NO TEAM YET
        </Text>
        <Text className="text-[17px] leading-[22px] text-muted-foreground">
          Once your account is part of a team, its matches and training appear here. Your team's staff can give you its code.
        </Text>
        <Button className="mt-stack min-h-[52px]" onPress={() => router.push("/join")}>
          Join a team with a code
        </Button>
        <Button variant="ghost" onPress={pulled}>
          Check again
        </Button>
      </View>
    );
  } else {
    header = (
      <View>
        {teamLine}
        <View className="px-margin">
          {next ? (
            <>
              <FixtureHero fixture={next} />
              <AvailabilityControls fixture={next} />
              <Button variant="ghost" className="mt-stack min-h-[44px]" onPress={() => router.push({ pathname: "/event/[id]", params: { id: next.id } })}>
                Line-up and details
              </Button>
            </>
          ) : (
            <>
              <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
                NOTHING COMING UP
              </Text>
              <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
                New matches and training appear here as soon as they are added.
              </Text>
            </>
          )}
        </View>
        <View className="mt-group flex-row gap-stack px-margin">
          <Button variant="tinted" className="flex-1" onPress={() => router.push("/calendar")}>
            Calendar
          </Button>
          {team.isStaff ? (
            <Button variant="tinted" className="flex-1" onPress={() => router.push("/event/edit")}>
              Add event
            </Button>
          ) : null}
        </View>
        {later.length > 0 ? (
          <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
            COMING UP
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {/* Asked once, after the first reply: the moment a reminder about the fixture makes sense. */}
      <NotificationPrimer
        when={upcoming.some((fixture) => fixture.replies.some((reply) => reply.going !== null))}
        symbol="bell.badge"
        title="Fixture reminders"
        body="A reminder before each match and training you're going to, and a nudge the evening before when a reply is still needed."
      />
      {/* Floodlight from above the pitch: the ground is lit at the top, where the next fixture stands. */}
      <LinearGradient pointerEvents="none" colors={[`${c.primary}38`, `${c.primary}00`]} style={[StyleSheet.absoluteFill, { height: 360 }]} />
      <FlatList
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        data={status === "ready" && team ? later : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <FixtureRow fixture={item} />}
        ItemSeparatorComponent={FixtureSeparator}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pulled} tintColor={c.primary} />}
        contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
        ListHeaderComponent={header}
        ListFooterComponent={
          status === "ready" && team && results.length > 0 ? (
            <View>
              <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
                RESULTS
              </Text>
              {results.map((fixture) => (
                <ResultRows key={fixture.id} fixture={fixture} />
              ))}
              <View className="mt-inset px-margin">
                <Button variant="tinted" onPress={() => router.push("/past")}>
                  All past events
                </Button>
              </View>
            </View>
          ) : status === "ready" && team ? (
            <View className="mt-group px-margin">
              <Button variant="tinted" onPress={() => router.push("/past")}>
                Past events
              </Button>
            </View>
          ) : undefined
        }
      />
    </View>
  );
}
