import * as Linking from "expo-linking";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControls } from "@/components/AvailabilityControl";
import { FixtureHero } from "@/components/FixtureHero";
import { EmptyState } from "@/components/native";
import { Pitch } from "@/components/Pitch";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { deleteEvent, getEventWeather, type GetEventWeatherOutput, getFixture, type GetFixtureOutput } from "@/lib/api.gen";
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
  const router = useRouter();
  const toast = useToast();
  const { upcoming, now, refresh } = useClub();
  const [team, setTeam] = useState(0);
  const [period, setPeriod] = useState(0);
  const [removing, setRemoving] = useState<"ask" | "busy" | null>(null);
  const [detail, setDetail] = useState<GetFixtureOutput | null>(null);
  const [failed, setFailed] = useState(false);

  const [weather, setWeather] = useState<GetEventWeatherOutput["weather"]>(null);
  useEffect(() => {
    let live = true;
    // The forecast is an extra: when it can't be had, the screen simply goes without it.
    getEventWeather({ eventId: id })
      .then((found) => {
        if (live) setWeather(found.weather);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);

  // Read again on return, so a change made in the edit form shows.
  useFocusEffect(
    useCallback(() => {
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
    }, [id]),
  );

  // The list's copy carries a reply the moment it is tapped; the detail fills in what only staff see.
  const listed = upcoming.find((f) => f.id === id);
  // An edit is newer than the list until the list refreshes: the event's facts come from the detail, the replies from the list.
  const fixture = detail ? { ...detail.fixture, replies: listed?.replies ?? detail.fixture.replies } : listed;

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
  if (weather) {
    const wind = weather.windMetresPerSecond !== null ? `, wind ${Math.round(weather.windMetresPerSecond * 2.237)} mph` : "";
    facts.push({ label: "Forecast", value: `${Math.round(weather.degrees)}°C, ${weather.description}${wind}` });
  }
  const squad = detail?.squadReplies ?? null;
  const open = fixtureEnd(fixture) > now;
  const lineups = detail?.lineups ?? [];
  const lineup = lineups[Math.min(team, lineups.length - 1)];
  const shownPeriod = lineup?.periods[Math.min(period, lineup.periods.length - 1)];
  const answers = detail?.squadAnswers ?? [];
  const groups = [
    { title: "GOING", people: answers.filter((answer) => answer.going === true) },
    { title: "CAN'T MAKE IT", people: answers.filter((answer) => answer.going === false) },
    { title: "YET TO REPLY", people: answers.filter((answer) => answer.going === null) },
  ].filter((group) => group.people.length > 0);
  const place = fixture.place;

  const openMap = () => {
    if (!place) return;
    const query = encodeURIComponent(place);
    const url = Platform.OS === "ios" ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
    void Linking.openURL(url).catch(() => toast.show({ message: "Maps couldn't be opened on this phone." }));
  };

  const remove = async () => {
    setRemoving("busy");
    try {
      await deleteEvent({ id });
      void refresh();
      toast.show({ message: "Event removed" });
      router.back();
    } catch {
      setRemoving(null);
      toast.show({ message: "The event wasn't removed. Check your connection and try again." });
    }
  };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      className={
        on
          ? "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4"
          : "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15"
      }
    >
      <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{label}</Text>
    </Pressable>
  );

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

      {place ? (
        <Button variant="tinted" className="mt-group" onPress={openMap}>
          Open in Maps
        </Button>
      ) : null}

      {lineup && shownPeriod ? (
        <>
          <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
            LINE-UP
          </Text>
          {lineups.length > 1 ? (
            <View className="mb-stack flex-row flex-wrap gap-stack">
              {lineups.map((option, index) =>
                chip(option.label, option === lineup, () => {
                  setTeam(index);
                  setPeriod(0);
                }),
              )}
            </View>
          ) : null}
          {lineup.periods.length > 1 ? (
            <View className="mb-item flex-row flex-wrap gap-stack">
              {lineup.periods.map((option, index) => chip(`Period ${option.number}`, option === shownPeriod, () => setPeriod(index)))}
            </View>
          ) : null}
          <Text className="mb-item text-[15px] leading-[20px] text-muted-foreground">
            {[shownPeriod.formation, shownPeriod.minutes ? `${shownPeriod.minutes} minutes` : null, shownPeriod.captain ? `Captain ${shownPeriod.captain}` : null]
              .filter(Boolean)
              .join("  ·  ")}
          </Text>
          <Pitch period={shownPeriod} />
          {shownPeriod.substitutes.length > 0 ? (
            <Text className="mt-item text-[15px] leading-[22px] text-foreground">
              <Text className="text-muted-foreground">Substitutes  </Text>
              {shownPeriod.substitutes.map((player) => player.name).join(", ")}
            </Text>
          ) : null}
        </>
      ) : null}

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
          {groups.map((group) => (
            <View key={group.title} className="mt-group">
              <Text accessibilityRole="header" className="mb-inline font-display-semi text-[15px] leading-[20px] text-muted-foreground">
                {group.title}
              </Text>
              <Text className="text-[17px] leading-[26px] text-foreground">{group.people.map((answer) => answer.name).join(", ")}</Text>
            </View>
          ))}
        </>
      ) : null}

      {!fixture.isMatch ? (
        <Button variant="tinted" className="mt-group min-h-[52px]" onPress={() => router.push({ pathname: "/session-plan/[id]", params: { id } })}>
          Session plan
        </Button>
      ) : null}

      {detail?.canManage ? (
        <View className="mt-pause gap-stack">
          {fixture.isMatch ? (
            <>
              <Button className="min-h-[52px]" onPress={() => router.push({ pathname: "/match/[id]", params: { id } })}>
                Game Day
              </Button>
              <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/match/report", params: { id } })}>
                Match report
              </Button>
            </>
          ) : null}
          <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/selection/[id]", params: { id } })}>
            Pick the team
          </Button>
          <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/event/edit", params: { id } })}>
            Edit event
          </Button>
          {removing ? (
            <View className="gap-stack rounded-card bg-card p-inset">
              <Text className="text-[17px] leading-[22px] text-foreground">
                Remove this event for everyone? Its replies and line-up go with it, and it can't be undone.
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={removing === "busy"}
                accessibilityState={{ disabled: removing === "busy" }}
                onPress={() => void remove()}
                className="min-h-[52px] items-center justify-center rounded-control bg-destructive px-4 active:bg-destructive/90"
              >
                <Text className="text-[17px] font-semibold text-destructive-foreground">{removing === "busy" ? "Removing…" : "Remove event"}</Text>
              </Pressable>
              <Button variant="ghost" disabled={removing === "busy"} onPress={() => setRemoving(null)}>
                Keep it
              </Button>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => setRemoving("ask")}
              className="min-h-[52px] items-center justify-center rounded-control px-4 active:bg-secondary"
            >
              <Text className="text-[17px] text-destructive">Remove event</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}
