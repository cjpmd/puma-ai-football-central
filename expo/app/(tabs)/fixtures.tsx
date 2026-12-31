import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";
import { FlatList, Platform, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControls } from "@/components/AvailabilityControl";
import { FixtureHero } from "@/components/FixtureHero";
import { FixtureRow, FixtureSeparator } from "@/components/FixtureRow";
import { useTabBarClearance } from "@/components/floating-tab-bar";
import { GettingStarted } from "@/components/GettingStarted";
import { MenuButton } from "@/components/native";
import { ReminderPrimer } from "@/components/ReminderPrimer";
import { TripCard } from "@/components/TripCard";
import { ResultCard } from "@/components/ResultCard";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { storedDay } from "@/lib/academy";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";
import { owedOn, teamTrips, together } from "@/lib/trip-list";
import { useTrips } from "@/lib/trips";

export default function FixturesScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const toast = useToast();
  const router = useRouter();
  const { status, me, team, selectTeam, upcoming, results, refresh, refreshing, refreshIfStale, now } = useClub();
  const { data: tripList } = useTrips(60_000);
  const today = storedDay(now);
  const trips = team ? teamTrips(tripList?.trips ?? [], team.id, me?.teams.map((option) => option.id) ?? []).filter((trip) => trip.status === "shared" && trip.endsOn >= today) : [];
  // One waiting for a reply comes first, however far off the trip is.
  const owed = trips.filter((trip) => owedOn(trip, today).length > 0);
  const next = upcoming[0];
  const later = together(upcoming.slice(1), trips.filter((trip) => !owed.includes(trip)), today);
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
    header = <GettingStarted onCheck={pulled} />;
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
                {next.isMatch ? "Line-up and details" : "Details"}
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
        {owed.length > 0 ? (
          <View className="mt-group gap-stack px-margin">
            {owed.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </View>
        ) : null}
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
      <ReminderPrimer />
      {/* Floodlight from above the pitch: the ground is lit at the top, where the next fixture stands. */}
      <LinearGradient pointerEvents="none" colors={[`${c.primary}38`, `${c.primary}00`]} style={[StyleSheet.absoluteFill, { height: 360 }]} />
      <FlatList
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        data={status === "ready" && team ? later : []}
        keyExtractor={(item) => (item.trip ?? item.event).id}
        renderItem={({ item }) =>
          item.trip ? (
            <View className="px-margin py-stack">
              <TripCard trip={item.trip} />
            </View>
          ) : (
            <FixtureRow fixture={item.event} />
          )
        }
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
              <View className="gap-stack px-margin">
                {results.map((event) => (
                  <ResultCard key={event.id} event={event} />
                ))}
              </View>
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
