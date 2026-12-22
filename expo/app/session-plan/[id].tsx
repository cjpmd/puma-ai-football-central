import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl, Stepper } from "@/components/native";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getSessionPlan, type GetSessionPlanOutput, saveSessionPlan } from "@/lib/api.gen";
import { type Drill, loadDrills } from "@/lib/drills";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

type Row = GetSessionPlanOutput["drills"][number];
type Intensity = "none" | "low" | "medium" | "high";

/** A training session's plan: what it is for and its drills in order. Staff build it; the team reads it. */
export default function SessionPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [plan, setPlan] = useState<GetSessionPlanOutput | null>(null);
  const [objectives, setObjectives] = useState("");
  const [intensity, setIntensity] = useState<Intensity>("none");
  const [rows, setRows] = useState<Row[]>([]);
  const [library, setLibrary] = useState<Drill[]>([]);
  const [picking, setPicking] = useState(false);
  const [custom, setCustom] = useState("");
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
    void loadDrills()
      .then((drills) => {
        if (live) setLibrary(drills);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);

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
  const move = (index: number, by: number) =>
    setRows((before) => {
      const next = [...before];
      const [row] = next.splice(index, 1);
      if (row) next.splice(index + by, 0, row);
      return next;
    });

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
              {plan.title} · {total} min of drills
            </Text>

            <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">OBJECTIVES</Text>
            {edit ? (
              <Input accessibilityLabel="Objectives" value={objectives} onChangeText={setObjectives} placeholder="What the session is for" multiline className="min-h-[72px]" style={{ textAlignVertical: "top" }} />
            ) : (
              <Text className="text-[17px] leading-[24px] text-foreground">{objectives || "Not set yet."}</Text>
            )}

            <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">INTENSITY</Text>
            {edit ? (
              <SegmentedControl
                options={[{ label: "Not set", value: "none" }, { label: "Low", value: "low" }, { label: "Medium", value: "medium" }, { label: "High", value: "high" }]}
                value={intensity}
                onChange={setIntensity}
              />
            ) : (
              <Text className="text-[17px] leading-[22px] text-foreground">{intensity === "none" ? "Not set yet." : intensity.replace(/^./, (first) => first.toUpperCase())}</Text>
            )}

            <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">DRILLS</Text>
            {rows.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">{edit ? "No drills yet. Add the first from the library below." : "No drills have been added yet."}</Text> : null}
            {rows.map((row, index) => (
              <View key={`${row.drillId ?? row.name}-${index}`} className="border-b-hairline border-border py-item">
                <View className="flex-row items-center gap-item">
                  <Text className="w-[28px] font-display text-[22px] leading-[28px] text-muted-foreground">{index + 1}</Text>
                  <Pressable
                    accessibilityRole={row.drillId ? "button" : undefined}
                    disabled={!row.drillId}
                    onPress={() => row.drillId && router.push({ pathname: "/drill/[id]", params: { id: row.drillId } })}
                    className="min-h-[44px] flex-1 justify-center"
                  >
                    <Text className={row.drillId ? "text-[17px] font-semibold leading-[22px] text-primary" : "text-[17px] font-semibold leading-[22px] text-foreground"}>{row.name}</Text>
                  </Pressable>
                  {!edit ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{row.minutes} min</Text> : null}
                </View>
                {edit ? (
                  <>
                    <Stepper label="Minutes" value={row.minutes} min={1} max={180} step={5} onChange={(minutes) => setRows((before) => before.map((entry, at) => (at === index ? { ...entry, minutes } : entry)))} />
                    <View className="flex-row flex-wrap gap-stack">
                      {index > 0 ? (
                        <Button variant="ghost" accessibilityLabel={`Move ${row.name} earlier`} onPress={() => move(index, -1)}>
                          Earlier
                        </Button>
                      ) : null}
                      {index < rows.length - 1 ? (
                        <Button variant="ghost" accessibilityLabel={`Move ${row.name} later`} onPress={() => move(index, 1)}>
                          Later
                        </Button>
                      ) : null}
                      <Button variant="ghost" accessibilityLabel={`Remove ${row.name}`} onPress={() => setRows((before) => before.filter((_, at) => at !== index))}>
                        Remove
                      </Button>
                    </View>
                  </>
                ) : row.notes ? (
                  <Text className="ml-[40px] text-[15px] leading-[21px] text-muted-foreground">{row.notes}</Text>
                ) : null}
              </View>
            ))}

            {edit ? (
              <>
                <Button variant="tinted" className="mt-item" onPress={() => setPicking((was) => !was)}>
                  {picking ? "Done adding" : "Add a drill"}
                </Button>
                {picking ? (
                  <View className="mt-stack">
                    <View className="flex-row items-center gap-stack">
                      <Input className="flex-1" accessibilityLabel="Your own drill" value={custom} onChangeText={setCustom} placeholder="Or name your own drill" />
                      <Button
                        variant="tinted"
                        onPress={() => {
                          if (!custom.trim()) return;
                          setRows((before) => [...before, { drillId: null, name: custom.trim(), minutes: 10, notes: "" }]);
                          setCustom("");
                        }}
                      >
                        Add
                      </Button>
                    </View>
                    {library.map((drill) => (
                      <Pressable
                        key={drill.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${drill.name}`}
                        onPress={() => setRows((before) => [...before, { drillId: drill.id, name: drill.name, minutes: drill.minutes && drill.minutes > 0 ? Math.min(180, drill.minutes) : 10, notes: "" }])}
                        className="min-h-[48px] justify-center active:bg-secondary"
                      >
                        <Text className="text-[17px] leading-[22px] text-foreground">{drill.name}</Text>
                        <Text className="text-[13px] leading-[16px] text-muted-foreground">{[drill.minutes ? `${drill.minutes} min` : null, ...drill.tags.map((tag) => tag.name)].filter(Boolean).join(" · ")}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {problem ? (
                  <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
                    {problem}
                  </Text>
                ) : null}
                <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
                  {busy ? "Saving…" : "Save plan"}
                </Button>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
