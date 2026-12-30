import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DayBlock } from "@/components/ResultCard";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { TacticView } from "@/components/TacticView";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { changeMatchTactics, listTactics, type ListTacticsOutput, removeTactic } from "@/lib/api.gen";
import { type Fixture, useClub } from "@/lib/club";
import { fixtureStart, longDay } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { reasonOrSignal } from "@/lib/problem";
import { jobLines, keepLibrary, keptLibrary } from "@/lib/tactics";
import { space, useThemeColors } from "@/lib/theme";

declare const confirm: (question: string) => boolean;

/** One tactic from the list: watch it, put it in a match, or make it the team's own. */
export default function TacticScreen() {
  const { id, own: isOwn, team, format, ours, theirs, event } = useLocalSearchParams<{ id: string; own?: string; team: string; format?: string; ours?: string; theirs?: string; event?: string }>();
  const own = isOwn === "1";
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const toast = useToast();
  const { upcoming, now } = useClub();
  const [found, setFound] = useState<ListTacticsOutput | null>(() => keptLibrary(team, format, ours, theirs));
  const [failed, setFailed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  // Read again on the way back from changing it.
  const load = useCallback(() => {
    let live = true;
    setFailed(false);
    listTactics({ teamId: team, ...(format ? { format } : {}), ...(ours ? { ours } : {}), ...(theirs ? { theirs } : {}), ...(event ? { eventId: event } : {}) })
      .then((next) => {
        keepLibrary(team, next);
        if (live) setFound(next);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [team, format, ours, theirs, event]);
  useFocusEffect(load);

  if (!found) return <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>{failed ? <LoadFailed what="the tactic" unavailable={false} onRetry={load} /> : <ListSkeleton hero={false} />}</View>;
  const tactic = (own ? found.own : found.groups.flatMap((group) => group.tactics)).find((one) => one.id === id);
  if (!tactic) return <View className="flex-1 bg-background" style={{ padding: space.margin }}><Text className="text-[17px] leading-[24px] text-muted-foreground">This tactic can't be shown. It may have been removed.</Text></View>;
  const matches = upcoming.filter((fixture) => fixture.isMatch && fixture.teamId === team);

  const add = async (eventId: string) => {
    setBusy(true);
    try {
      await changeMatchTactics({ eventId, change: { kind: "add", name: tactic.name, message: tactic.message, jobs: tactic.jobs, format: found.format, shape: tactic.shape, ready: own ? null : tactic.id, against: own ? null : found.theirs, drawing: tactic.drawing } });
      success();
      toast.show({ message: "Added. Only coaches can see it until you share it." });
      setPicking(false);
      // Picked for a match: back to that match. From the list: on to the match, and Back returns here.
      if (event) router.dismissTo({ pathname: "/match-tactics/[id]", params: { id: eventId } });
      else router.push({ pathname: "/match-tactics/[id]", params: { id: eventId } });
    } catch (error) {
      toast.show({ message: `Not added. ${reasonOrSignal(error)}.` });
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    const go = async () => {
      try {
        await removeTactic({ teamId: team, id });
        router.back();
      } catch (error) {
        toast.show({ message: `Not removed. ${reasonOrSignal(error)}.` });
      }
    };
    if (Platform.OS === "web") return void (confirm(`Remove ${tactic.name}? Matches it was added to keep their copy.`) && void go());
    Alert.alert(`Remove ${tactic.name}?`, "Matches it was added to keep their copy.", [{ text: "Keep it", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => void go() }]);
  };
  const row = (fixture: Fixture) => (
    <Pressable key={fixture.id} accessibilityRole="button" accessibilityLabel={`Add to ${fixture.title}, ${longDay(fixtureStart(fixture), now)}`} disabled={busy} onPress={() => void add(fixture.id)} className="min-h-[72px] flex-row items-center gap-item rounded-control bg-card p-item active:bg-secondary">
      <DayBlock date={fixtureStart(fixture)} />
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{fixture.title}</Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground">{[longDay(fixtureStart(fixture), now), fixture.startTime].filter(Boolean).join(" at ")}</Text>
      </View>
    </Pressable>
  );
  return (
    <View className="flex-1 bg-background">
      <ScrollView className="flex-1" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: space.group, paddingHorizontal: space.margin }]}>
        <TacticView name={tactic.name} message={tactic.message} drawing={tactic.drawing} jobs={jobLines(tactic.jobs)} />
        {event ? null : (
          <View className="mt-group gap-stack">
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/tactic-draw", params: { team, format: found.format, ours: found.ours, theirs: found.theirs, ...(own ? { id } : { ready: id }) } })}>
              {own ? "Change it" : "Make my own version"}
            </Button>
            {own ? <Button variant="ghost" onPress={remove}>Remove it</Button> : null}
          </View>
        )}
      </ScrollView>
      {/* Always in sight: a tactic is long, and this is what it is for. */}
      <View className="border-t border-border bg-card px-margin pt-item" style={{ paddingBottom: insets.bottom + space.item }}>
        <Button className="min-h-[52px]" disabled={busy} onPress={() => (event ? void add(event) : setPicking(true))}>{busy ? "Adding…" : event ? "Add to this match" : "Add to a match"}</Button>
      </View>
      <Modal visible={picking} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: c.background }}>
          <View className="flex-row items-center justify-between px-margin" style={{ paddingTop: Platform.OS === "ios" ? space.inset : insets.top + space.stack, paddingBottom: space.item }}>
            <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px] text-foreground">WHICH MATCH?</Text>
            <Pressable accessibilityRole="button" onPress={() => setPicking(false)} className="min-h-[44px] min-w-[64px] items-end justify-center active:opacity-60">
              <Text className="text-[17px] font-semibold leading-[22px] text-primary">Cancel</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: space.stack, paddingHorizontal: space.margin, paddingBottom: insets.bottom + space.group }}>
            {matches.length > 0 ? matches.map(row) : <Text className="text-[17px] leading-[24px] text-muted-foreground">No matches coming up. Add one to the calendar first, then add tactics to it.</Text>}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
