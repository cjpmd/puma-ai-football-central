import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TacticStill } from "@/components/DrillDrawing";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { TacticView } from "@/components/TacticView";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { changeMatchTactics, listTactics, type ListTacticsOutput, removeTactic } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { reasonOrSignal } from "@/lib/problem";
import { boardOf, jobLines, type LibraryTactic } from "@/lib/tactics";
import { space } from "@/lib/theme";

declare const confirm: (question: string) => boolean;

function Choices({ label, value, options, onChange }: { label: string; value: string; options: { id: string; name: string }[]; onChange: (id: string) => void }) {
  return (
    <View className="mt-item">
      <Text className="mb-inline text-[15px] leading-[20px] text-muted-foreground">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.margin }} contentContainerStyle={{ gap: space.stack, paddingHorizontal: space.margin }}>
        {options.map((one) => {
          const on = one.id === value;
          return (
            <Pressable key={one.id} accessibilityRole="button" accessibilityLabel={`${label}: ${one.name}`} accessibilityState={{ selected: on }} onPress={() => onChange(one.id)} className={`min-h-[44px] items-center justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}>
              <Text className={`text-[15px] ${on ? "font-semibold text-primary-foreground" : "text-foreground"}`}>{one.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** The ready-made tactics in the team's shapes, and the team's own. Opened from a match (`event`), one is picked for it. */
export default function TacticsScreen() {
  const { event, team: forTeam, format: forFormat, shape } = useLocalSearchParams<{ event?: string; team?: string; format?: string; shape?: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { team } = useClub();
  const teamId = forTeam ?? team?.id ?? null;
  const [found, setFound] = useState<ListTacticsOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const [want, setWant] = useState<{ format?: string; ours?: string; theirs?: string }>({ ...(forFormat ? { format: forFormat } : {}), ...(shape ? { ours: shape } : {}) });
  const [open, setOpen] = useState<{ tactic: LibraryTactic; own: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!teamId) return undefined;
    let live = true;
    setFailed(false);
    listTactics({ teamId, ...want, ...(event ? { eventId: event } : {}) })
      .then((next) => live && setFound(next))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [teamId, want, event]);
  useFocusEffect(load);

  const add = async (tactic: LibraryTactic, own: boolean) => {
    if (!event || !found) return;
    setBusy(true);
    try {
      await changeMatchTactics({ eventId: event, change: { kind: "add", name: tactic.name, message: tactic.message, jobs: tactic.jobs, format: found.format, shape: tactic.shape, ready: own ? null : tactic.id, against: own ? null : found.theirs, drawing: tactic.drawing } });
      success();
      toast.show({ message: "Added. Only coaches can see it until you share it." });
      router.back();
    } catch (error) {
      toast.show({ message: `Not added. ${reasonOrSignal(error)}.` });
      setBusy(false);
    }
  };
  const remove = (tactic: LibraryTactic) => {
    const go = async () => {
      try {
        await removeTactic({ teamId: teamId!, id: tactic.id });
        setOpen(null);
        load();
      } catch (error) {
        toast.show({ message: `Not removed. ${reasonOrSignal(error)}.` });
      }
    };
    if (Platform.OS === "web") return void (confirm(`Remove ${tactic.name}? Matches it was added to keep their copy.`) && void go());
    Alert.alert(`Remove ${tactic.name}?`, "Matches it was added to keep their copy.", [{ text: "Keep it", style: "cancel" }, { text: "Remove", style: "destructive", onPress: () => void go() }]);
  };

  const page = [readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }];
  if (!teamId) return <View className="flex-1 bg-background" style={{ padding: space.margin }}><Text className="text-[17px] leading-[24px] text-muted-foreground">Tactics are for a team's coaches.</Text></View>;
  if (!found) return <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>{failed ? <LoadFailed what="the tactics" unavailable={false} onRetry={load} /> : <ListSkeleton hero={false} />}</View>;
  const draw = { team: teamId, format: found.format, ours: found.ours, theirs: found.theirs };

  if (open) {
    const { tactic, own } = open;
    return (
      <ScrollView key="open" className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={page}>
        <TacticView name={tactic.name} message={tactic.message} drawing={tactic.drawing} jobs={jobLines(tactic.jobs)} />
        <View className="mt-group gap-stack">
          {event ? <Button className="min-h-[52px]" disabled={busy} onPress={() => void add(tactic, own)}>{busy ? "Adding…" : "Add to this match"}</Button> : null}
          {event ? null : (
            <Button variant="tinted" className="min-h-[52px]" onPress={() => { setOpen(null); router.push({ pathname: "/tactic-draw", params: { ...draw, ...(own ? { id: tactic.id } : { ready: tactic.id }) } }); }}>
              {own ? "Change it" : "Make my own version"}
            </Button>
          )}
          <Button variant="ghost" onPress={() => setOpen(null)}>Back to all tactics</Button>
          {own && !event ? <Button variant="ghost" onPress={() => remove(tactic)}>Remove it</Button> : null}
        </View>
      </ScrollView>
    );
  }
  const row = (tactic: LibraryTactic, own: boolean) => {
    const board = boardOf(tactic.drawing);
    return (
      <Pressable key={tactic.id} accessibilityRole="button" accessibilityLabel={`${tactic.name}. ${tactic.message}`} onPress={() => setOpen({ tactic, own })} className="flex-row items-center gap-item rounded-control bg-card p-stack active:bg-secondary">
        {board ? <TacticStill board={board} /> : null}
        <View className="flex-1">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{tactic.name}</Text>
          <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={2}>{tactic.message}</Text>
        </View>
      </Pressable>
    );
  };
  const Heading = ({ children }: { children: string }) => <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[22px] leading-[28px] text-foreground">{children.toUpperCase()}</Text>;
  return (
    <ScrollView key="list" className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={page}>
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[44px] text-foreground">{event ? "ADD A TACTIC" : "TACTICS"}</Text>
      {event ? null : <Choices label="Game" value={found.format} options={found.formats.map((one) => ({ id: one, name: one }))} onChange={(format) => setWant({ format })} />}
      <Choices label="Our shape" value={found.ours} options={found.shapes} onChange={(ours) => setWant({ format: found.format, ours, theirs: found.theirs })} />
      <Choices label="Their shape" value={found.theirs} options={found.shapes} onChange={(theirs) => setWant({ format: found.format, ours: found.ours, theirs })} />
      <Heading>Your team's own</Heading>
      {found.own.length > 0 ? <View className="gap-stack">{found.own.map((tactic) => row(tactic, true))}</View> : <Text className="text-[15px] leading-[20px] text-muted-foreground">None yet. Open one below and change it, or draw your own. Only your team's staff can see them.</Text>}
      {event ? null : <Button className="mt-item min-h-[52px]" onPress={() => router.push({ pathname: "/tactic-draw", params: draw })}>Draw your own tactic</Button>}
      {found.groups.map((group) => (
        <View key={group.name}>
          <Heading>{group.name}</Heading>
          <View className="gap-stack">{group.tactics.map((tactic) => row(tactic, false))}</View>
        </View>
      ))}
    </ScrollView>
  );
}
