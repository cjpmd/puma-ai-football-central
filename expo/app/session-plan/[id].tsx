import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Disclosure } from "@/components/Disclosure";
import { DrillStill } from "@/components/DrillDrawing";
import { DrillPicker } from "@/components/DrillPicker";
import { SegmentedControl, Stepper } from "@/components/native";
import { SessionCare } from "@/components/SessionCare";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getSessionPlan, type GetSessionPlanOutput, saveSessionPlan } from "@/lib/api.gen";
import { type Drill, loadDrills } from "@/lib/drills";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

type Row = GetSessionPlanOutput["drills"][number];
type Intensity = "none" | "low" | "medium" | "high";

/** One of a drill's actions: a picture over a word, each the same width as the next. */
function RowAction({ symbol, label, spoken, destructive, disabled, onPress }: { symbol: Parameters<typeof symbolProps>[0]; label: string; spoken: string; destructive?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} className="min-h-[56px] flex-1 items-center justify-center gap-[2px] active:bg-border" style={{ opacity: disabled ? 0.35 : 1 }}>
      <SymbolView {...symbolProps(symbol)} size={20} tintColor={destructive ? c.destructive : c.primary} />
      <Text maxFontSizeMultiplier={1.3} numberOfLines={1} className={`text-[12px] font-semibold leading-[16px] ${destructive ? "text-destructive" : "text-foreground"}`}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A training session's plan: what it is for and its drills in order. Staff build it; the team reads it. */
export default function SessionPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const c = useThemeColors();
  const [plan, setPlan] = useState<GetSessionPlanOutput | null>(null);
  const [objectives, setObjectives] = useState("");
  const [intensity, setIntensity] = useState<Intensity>("none");
  const [rows, setRows] = useState<Row[]>([]);
  const [library, setLibrary] = useState<Drill[]>([]);
  const [picking, setPicking] = useState(false);
  // The one drill open for changes.
  const [opened, setOpened] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getSessionPlan({ eventId: id })
      .then((found) => {
        if (!live) return;
        setPlan(found);
        setObjectives(found.objectives);
        setIntensity(found.intensity === "low" || found.intensity === "medium" || found.intensity === "high" ? found.intensity : "none");
        setRows(found.drills);
      })
      .catch(() => {
        if (live) setProblem("The session plan couldn't be opened. Check your connection and go back to try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  // The plan reads well without its pictures, so a library that can't be reached is not a problem worth telling anyone about.
  useEffect(() => {
    let live = true;
    loadDrills()
      .then((drills) => {
        if (live) setLibrary(drills);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [picking]);
  const boardOf = (row: Row) => (row.drillId ? library.find((drill) => drill.id === row.drillId)?.board : null) ?? null;

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const saved = await saveSessionPlan({ eventId: id, objectives, intensity: intensity === "none" ? null : intensity, drills: rows });
      setPlan(saved);
      setRows(saved.drills);
      toast.show({ message: "Session plan saved" });
    } catch (error) {
      setProblem(
        error instanceof ApiError && error.status === 403 ? "Only the team's manager and coaches can change the plan." : error instanceof ApiError && error.status === 400 ? `${serverReason(error)}.` : "The plan wasn't saved. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const total = rows.reduce((sum, row) => sum + row.minutes, 0);
  const edit = plan?.canEdit ?? false;
  const move = (index: number, by: number) => {
    setOpened(index + by);
    setRows((before) => {
      const next = [...before];
      const [row] = next.splice(index, 1);
      if (row) next.splice(index + by, 0, row);
      return next;
    });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          SESSION PLAN
        </Text>
        {!plan ? (
          problem ? (
            <Text className="mt-group text-[17px] leading-[22px] text-destructive">{problem}</Text>
          ) : (
            <View className="-mx-margin mt-group">
              <ListSkeleton hero={false} />
            </View>
          )
        ) : (
          <>
            <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
              {plan.title} · {total} min
            </Text>

            {!edit && objectives ? <Text className="mt-inset text-[17px] leading-[24px] text-foreground">{objectives}</Text> : null}
            {!edit && intensity !== "none" ? <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">{intensity.replace(/^./, (first) => first.toUpperCase())} intensity</Text> : null}

            <SessionCare eventId={id} />

            <View className="mt-group" />
            {rows.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">{edit ? "No drills yet." : "No drills have been added yet."}</Text> : null}
            {rows.map((row, index) => {
              const board = boardOf(row);
              return (
              <View key={`${row.drillId ?? row.name}-${index}`} className="border-t-hairline border-border">
                <Pressable
                  accessibilityRole={edit || row.drillId ? "button" : undefined}
                  accessibilityState={edit ? { expanded: opened === index } : undefined}
                  aria-expanded={edit ? opened === index : undefined}
                  accessibilityLabel={`${index + 1}, ${row.name}, ${row.minutes} minutes`}
                  accessibilityHint={edit ? "Opens it to change its time or place" : undefined}
                  disabled={!edit && !row.drillId}
                  onPress={() => (edit ? setOpened(opened === index ? null : index) : row.drillId && router.push({ pathname: "/drill/[id]", params: { id: row.drillId } }))}
                  className="min-h-[60px] flex-row items-center gap-item py-stack active:opacity-60"
                >
                  <Text className="w-[24px] font-display text-[22px] leading-[28px] text-muted-foreground">{index + 1}</Text>
                  {board ? <DrillStill board={board} /> : null}
                  <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{row.name}</Text>
                  <Text className="text-[15px] leading-[20px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                    {row.minutes} min
                  </Text>
                  <SymbolView {...symbolProps(edit ? (opened === index ? "chevron.up" : "chevron.down") : "chevron.right")} size={16} tintColor={edit || row.drillId ? c.mutedForeground : "transparent"} />
                </Pressable>
                {!edit && row.notes ? <Text className="mb-item ml-[36px] text-[15px] leading-[21px] text-muted-foreground">{row.notes}</Text> : null}
                {edit && opened === index ? (
                  <View className="pb-item pl-[36px]">
                    <Stepper label="Minutes" value={row.minutes} min={1} max={180} step={5} onChange={(minutes) => setRows((before) => before.map((entry, at) => (at === index ? { ...entry, minutes } : entry)))} />
                    <View className="mt-item flex-row overflow-hidden rounded-control bg-secondary">
                      <RowAction symbol="arrow.up" label="Up" spoken={`Move ${row.name} up`} disabled={index === 0} onPress={() => move(index, -1)} />
                      <RowAction symbol="arrow.down" label="Down" spoken={`Move ${row.name} down`} disabled={index === rows.length - 1} onPress={() => move(index, 1)} />
                      {row.drillId ? <RowAction symbol="eye" label="View" spoken={`See ${row.name}`} onPress={() => row.drillId && router.push({ pathname: "/drill/[id]", params: { id: row.drillId } })} /> : null}
                      <RowAction
                        symbol="trash"
                        label="Remove"
                        spoken={`Remove ${row.name}`}
                        destructive
                        onPress={() => {
                          setOpened(null);
                          setRows((before) => before.filter((_, at) => at !== index));
                        }}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
              );
            })}

            {edit ? (
              <>
                <Button variant="tinted" className="mt-item" onPress={() => setPicking(true)}>
                  Add drills
                </Button>
                <View className="mt-stack">
                  <Disclosure label="Aim and intensity" detail={[objectives.trim() || "No aim set", intensity === "none" ? null : `${intensity} intensity`].filter(Boolean).join(" · ")}>
                    <Input accessibilityLabel="What the session is for" value={objectives} onChangeText={setObjectives} placeholder="What the session is for" multiline className="min-h-[72px]" style={{ textAlignVertical: "top" }} />
                    <View className="mt-item">
                      <SegmentedControl
                        options={[{ label: "Not set", value: "none" }, { label: "Low", value: "low" }, { label: "Medium", value: "medium" }, { label: "High", value: "high" }]}
                        value={intensity}
                        onChange={setIntensity}
                      />
                    </View>
                  </Disclosure>
                </View>
                {problem ? (
                  <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
                    {problem}
                  </Text>
                ) : null}
                <Button className="mt-inset min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
                  {busy ? "Saving…" : "Save plan"}
                </Button>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
      <DrillPicker
        open={picking}
        onClose={() => setPicking(false)}
        picked={rows.flatMap((row) => (row.drillId ? [row.drillId] : []))}
        onToggle={(drill) => {
          setOpened(null);
          setRows((before) =>
            before.some((row) => row.drillId === drill.id)
              ? before.filter((row) => row.drillId !== drill.id)
              : [...before, { drillId: drill.id, name: drill.name, minutes: drill.minutes && drill.minutes > 0 ? Math.min(180, drill.minutes) : 10, notes: "" }],
          );
        }}
        onOwn={(name) => setRows((before) => [...before, { drillId: null, name, minutes: 10, notes: "" }])}
      />
    </KeyboardAvoidingView>
  );
}
