import { useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Disclosure } from "@/components/Disclosure";
import { DrillPicker } from "@/components/DrillPicker";
import { DateField, SegmentedControl, Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeTrainingPlan } from "@/lib/api.gen";
import type { Drill } from "@/lib/drills";
import { atTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** A new session in a player's training plan, with drills from the library. */
export default function NewSessionScreen() {
  const { playerId, planId } = useLocalSearchParams<{ playerId: string; planId: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const c = useThemeColors();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(() => dayOf(new Date()));
  const [minutes, setMinutes] = useState(20);
  const [effort, setEffort] = useState(3);
  const [place, setPlace] = useState<"home" | "pitch" | "gym">("home");
  const [picked, setPicked] = useState<Drill[]>([]);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const toggle = (drill: Drill) => setPicked((before) => (before.some((one) => one.id === drill.id) ? before.filter((one) => one.id !== drill.id) : [...before, drill]));

  const save = async () => {
    if (!title.trim()) return setProblem("Give the session a name.");
    setBusy(true);
    setProblem(null);
    try {
      await changeTrainingPlan({ playerId, change: { kind: "session", planId, title, description, plannedDate: date, minutes, intensity: effort, location: place, drillIds: picked.map((drill) => drill.id) } });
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
        <Input className="mt-group" accessibilityLabel="Session name" value={title} onChangeText={setTitle} placeholder="Name, such as Wall passes" />
        <DateField label="Day" value={atTime(date, null)} onChange={(d) => setDate(dayOf(d))} />
        <Stepper label="Minutes" value={minutes} min={0} max={300} step={5} onChange={setMinutes} />

        {picked.map((drill) => (
          <View key={drill.id} className="min-h-[52px] flex-row items-center border-t-hairline border-border">
            <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{drill.name}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Take out ${drill.name}`} onPress={() => toggle(drill)} className="min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60">
              <SymbolView {...symbolProps("xmark")} size={18} tintColor={c.mutedForeground} />
            </Pressable>
          </View>
        ))}
        <Button variant="tinted" className="mt-item" onPress={() => setPicking(true)}>
          {picked.length > 0 ? "Add or remove drills" : "Add drills"}
        </Button>

        <View className="mt-stack">
          <Disclosure label="More details" detail="What to do, where, and how hard">
            <Input className="min-h-[88px]" accessibilityLabel="What to do" value={description} onChangeText={setDescription} placeholder="What to do, and how many" multiline style={{ textAlignVertical: "top" }} />
            <View className="mt-item">
              <SegmentedControl options={[{ label: "At home", value: "home" }, { label: "Pitch", value: "pitch" }, { label: "Gym", value: "gym" }]} value={place} onChange={setPlace} />
            </View>
            <Stepper label="Effort" value={effort} min={1} max={5} onChange={setEffort} format={(value) => `${value} of 5`} />
          </Disclosure>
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
      <DrillPicker open={picking} onClose={() => setPicking(false)} picked={picked.map((drill) => drill.id)} onToggle={toggle} />
    </KeyboardAvoidingView>
  );
}
