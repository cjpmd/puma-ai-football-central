import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, SegmentedControl, Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeTrainingPlan } from "@/lib/api.gen";
import { type Drill, loadDrills } from "@/lib/drills";
import { atTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** A new session in a player's training plan, with drills from the library. */
export default function NewSessionScreen() {
  const { playerId, planId } = useLocalSearchParams<{ playerId: string; planId: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => dayOf(new Date()));
  const [minutes, setMinutes] = useState(20);
  const [effort, setEffort] = useState(3);
  const [place, setPlace] = useState<"home" | "pitch" | "gym">("home");
  const [library, setLibrary] = useState<Drill[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void loadDrills()
      .then((drills) => {
        if (live) setLibrary(drills);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const save = async () => {
    if (!title.trim()) return setProblem("Give the session a name.");
    setBusy(true);
    setProblem(null);
    try {
      await changeTrainingPlan({ playerId, change: { kind: "session", planId, title, description, plannedDate: date, minutes, intensity: effort, location: place, drillIds: picked } });
      toast.show({ message: "Session added" });
      router.back();
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 403 ? "You can't change this plan." : "The session wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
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
          NEW SESSION
        </Text>
        <Input className="mt-group" accessibilityLabel="Session name" value={title} onChangeText={setTitle} placeholder="Wall passes and first touch" />
        <Input className="mt-item min-h-[72px]" accessibilityLabel="What to do" value={description} onChangeText={setDescription} placeholder="What to do, and how many" multiline style={{ textAlignVertical: "top" }} />
        <DateField label="Day" value={atTime(date, null)} onChange={(d) => setDate(dayOf(d))} />
        <Stepper label="Minutes" value={minutes} min={0} max={300} step={5} onChange={setMinutes} />
        <Stepper label="Effort" value={effort} min={1} max={5} onChange={setEffort} format={(value) => `${value} of 5`} />
        <View className="mt-item">
          <SegmentedControl options={[{ label: "At home", value: "home" }, { label: "Pitch", value: "pitch" }, { label: "Gym", value: "gym" }]} value={place} onChange={setPlace} />
        </View>
        {library.length > 0 ? <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">DRILLS FROM THE LIBRARY</Text> : null}
        <View className="flex-row flex-wrap gap-stack">
          {library.map((drill) => {
            const on = picked.includes(drill.id);
            return (
              <Pressable
                key={drill.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={drill.name}
                onPress={() => setPicked((before) => (on ? before.filter((id) => id !== drill.id) : [...before, drill.id]))}
                className={
                  on
                    ? "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4"
                    : "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15"
                }
              >
                <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{drill.name}</Text>
              </Pressable>
            );
          })}
        </View>
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
          {busy ? "Saving…" : "Add session"}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
