import * as Linking from "expo-linking";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AvailabilityControls } from "@/components/AvailabilityControl";
import { EventHeader } from "@/components/EventHeader";
import { GatheringCard } from "@/components/GatheringCard";
import { LineupSharing } from "@/components/LineupSharing";
import { EmptyState } from "@/components/native";
import { PeriodBar } from "@/components/PeriodBar";
import { Bench, Pitch } from "@/components/Pitch";
import { StaffPicks } from "@/components/StaffPicks";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { deleteEvent, getEventWeather, type GetEventWeatherOutput, getFixture, type GetFixtureOutput, setEventStaff } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { fixtureEnd, fixtureStart } from "@/lib/format";
import { isGathering } from "@/lib/gatherings";
import { readable } from "@/lib/layout";
import { reasonOrSignal } from "@/lib/problem";
import { space } from "@/lib/theme";

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { upcoming, everyone, now, refresh } = useClub();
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
  const listed = upcoming.find((f) => f.id === id) ?? everyone.find((f) => f.id === id);
  // An edit is newer than the list until the list refreshes: the event's facts come from the detail, the replies from the list.
  const fixture = detail ? { ...detail.fixture, replies: listed?.replies ?? detail.fixture.replies } : listed;

  if (!fixture) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed ? <EmptyState title="This event can't be shown" description="It may have been removed, or your connection dropped." /> : <ListSkeleton />}
      </View>
    );
  }

  const forecast = weather
    ? `${Math.round(weather.degrees)}°C, ${weather.description}${weather.windMetresPerSecond !== null ? `, wind ${Math.round(weather.windMetresPerSecond * 2.237)} mph` : ""}`
    : null;
  // Until the detail arrives, the list already knows the event's own times.
  const times = detail && detail.times.length > 0 ? detail.times : [{ label: null, meetTime: fixture.meetTime, startTime: fixture.startTime }];
  const squad = detail?.squadReplies ?? null;
  const open = fixtureEnd(fixture) > now;
  const lineups = detail?.lineups ?? [];
  const lineup = lineups[Math.min(team, lineups.length - 1)];
  const shownPeriod = lineup?.periods[Math.min(period, lineup.periods.length - 1)];
  const look = detail?.lineupLook ?? null;
  const answers = detail?.squadAnswers ?? [];
  const groups = [
    { title: "GOING", people: answers.filter((answer) => answer.going === true) },
    { title: "CAN'T MAKE IT", people: answers.filter((answer) => answer.going === false) },
    { title: "YET TO REPLY", people: answers.filter((answer) => answer.going === null) },
  ].filter((group) => group.people.length > 0);
  const place = fixture.place;
  // The list sends the kind of event as a word, so this is known before the detail arrives.
  const kind = fixture.typeLabel.toLowerCase();
  const gathering = isGathering(kind);
  const gaps = [gathering || times.some((time) => time.meetTime) ? null : "meeting time", fixture.endTime ? null : "finish time", fixture.notes ? null : "notes"].filter((gap): gap is string => gap !== null);
  const missing = gaps.length === 3 || (gathering && gaps.length === 2) ? "times and notes" : gaps.length > 0 ? gaps.join(" and ") : null;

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

  const staffing = detail?.staffing ?? null;
  const staffed = staffing?.groups.length === 1 ? staffing.groups[0] : staffing?.groups.find((group) => group.label === lineup?.label);
  const staffHere = staffing?.people.filter((person) => staffed?.staff.includes(person.id)).map((person) => person.name).join(", ");
  const setStaff = (group: number, staff: string[]) => {
    const show = (ids: string[]) =>
      setDetail((before) => (before?.staffing ? { ...before, staffing: { ...before.staffing, groups: before.staffing.groups.map((one) => (one.number === group ? { ...one, staff: ids } : one)) } } : before));
    const was = staffing?.groups.find((one) => one.number === group)?.staff ?? [];
    show(staff);
    setEventStaff({ eventId: id, group, staff }).catch((error: unknown) => {
      show(was);
      toast.show({ message: `Not saved. ${reasonOrSignal(error)}.` });
    });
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
      <EventHeader fixture={fixture} times={times} shirt={detail?.kitLook ?? null} onMap={openMap} />
      {forecast ? <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">{forecast}</Text> : null}

      {detail?.gathering ? <GatheringCard type={kind} gathering={detail.gathering} /> : null}

      {fixture.notes ? (
        <View className="mt-inset rounded-card bg-card p-inset">
          <Text accessibilityRole="header" className="mb-inline font-display-semi text-[15px] leading-[20px] text-muted-foreground">
            NOTES
          </Text>
          <Text selectable className="text-[17px] leading-[24px] text-foreground">
            {fixture.notes}
          </Text>
        </View>
      ) : null}

      {open ? <AvailabilityControls fixture={fixture} /> : null}

      {detail?.canManage && open && missing ? (
        <Button variant="tinted" className="mt-inset" onPress={() => router.push({ pathname: "/event/edit", params: { id } })}>
          {`Add ${missing}`}
        </Button>
      ) : null}

      {detail?.canManage && kind === "fundraising" && detail.gathering?.raised === null && fixtureStart(fixture) <= now ? (
        <Button variant="tinted" className="mt-inset" onPress={() => router.push({ pathname: "/event/edit", params: { id } })}>
          Add what you raised
        </Button>
      ) : null}

      {fixture.isMatch && detail && (detail.canManage || detail.tactics > 0) ? (
        <Button variant="tinted" className="mt-inset min-h-[52px]" onPress={() => router.push({ pathname: "/match-tactics/[id]", params: { id } })}>
          {detail.canManage ? (detail.tactics > 0 ? `Tactics (${detail.tactics})` : "Add tactics") : "Watch the tactics"}
        </Button>
      ) : null}

      {lineup && shownPeriod && look ? (
        <>
          <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
            LINE-UP
          </Text>
          {detail?.lineupSeenBy ? <LineupSharing eventId={id} seenBy={detail.lineupSeenBy} onChange={(lineupSeenBy) => setDetail((before) => (before ? { ...before, lineupSeenBy } : before))} /> : null}
          {lineups.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" className="mb-stack" style={{ marginHorizontal: -space.margin }} contentContainerStyle={{ gap: space.stack, paddingHorizontal: space.margin }}>
              {lineups.map((option, index) =>
                chip(option.label, option === lineup, () => {
                  setTeam(index);
                  setPeriod(0);
                }),
              )}
            </ScrollView>
          ) : null}
          {lineup.periods.length > 1 ? (
            <View className="mb-item">
              <PeriodBar periods={lineup.periods.map(({ number, minutes }) => ({ number, minutes: minutes ?? 0 }))} index={Math.min(period, lineup.periods.length - 1)} onChange={setPeriod} />
            </View>
          ) : null}
          <Text className="mb-item text-[15px] leading-[20px] text-muted-foreground">
            {[shownPeriod.formation, shownPeriod.minutes ? `${shownPeriod.minutes} minutes` : null, shownPeriod.captain ? `Captain ${shownPeriod.captain}` : null, staffHere ? `Staff ${staffHere}` : null]
              .filter(Boolean)
              .join("  ·  ")}
          </Text>
          <Pitch period={shownPeriod} look={look} />
          {shownPeriod.substitutes.length > 0 ? <Bench players={shownPeriod.substitutes} look={look} /> : null}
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

      {staffing && !fixture.isMatch ? (
        <View className="mt-group">
          {staffing.groups.map((group) => (
            <StaffPicks key={group.number} label={staffing.groups.length > 1 ? `Staff, ${group.label}` : "Staff"} people={staffing.people} chosen={group.staff} onChange={(staff) => setStaff(group.number, staff)} />
          ))}
        </View>
      ) : null}

      <View className="mt-pause gap-stack">
        {fixture.isMatch || gathering ? null : (
          <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/session-plan/[id]", params: { id } })}>
            Session plan
          </Button>
        )}
        {detail?.canManage && fixture.isMatch ? (
            <>
              <Button className="min-h-[52px]" onPress={() => router.push({ pathname: "/match/[id]", params: { id } })}>
                Game Day
              </Button>
              <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/match/report", params: { id } })}>
                Match report
              </Button>
              <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/selection/[id]", params: { id } })}>
                Pick the team
              </Button>
            </>
        ) : null}
        {detail?.canManage ? (
          <>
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
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}
