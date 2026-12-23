import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Disclosure } from "@/components/Disclosure";
import { DateField, SegmentedControl, Stepper } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeTrainingPlan } from "@/lib/api.gen";
import { atTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";
import { planEnd } from "@/lib/training";

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** A new individual training plan for a player. */
export default function NewPlanScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [start, setStart] = useState(() => dayOf(new Date()));
  const [weeks, setWeeks] = useState<"2" | "4" | "6" | "8">("4");
  const [weekly, setWeekly] = useState(2);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    if (!title.trim()) return setProblem("Give the plan a name.");
    setBusy(true);
    setProblem(null);
    try {
      await changeTrainingPlan({ playerId, change: { kind: "plan", title, objective, startDate: start, endDate: planEnd(start, Number(weeks)), weeklySessions: weekly } });
      toast.show({ message: "Plan started. Add its first session." });
      router.back();
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 403 ? "You can't set a plan for this player." : "The plan wasn't saved. Check your connection and try again.");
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
          NEW PLAN
        </Text>
        <Input className="mt-group" accessibilityLabel="Plan name" value={title} onChangeText={setTitle} placeholder="Name, such as Weaker foot" />
        <Text className="mb-stack mt-inset text-[17px] leading-[22px] text-foreground">How long</Text>
        <SegmentedControl options={[{ label: "2 weeks", value: "2" }, { label: "4 weeks", value: "4" }, { label: "6 weeks", value: "6" }, { label: "8 weeks", value: "8" }]} value={weeks} onChange={setWeeks} />
        <View className="h-[8px]" />
        <Stepper label="Sessions a week" value={weekly} min={1} max={14} onChange={setWeekly} />
        <Disclosure label="More details" detail="What it is for, and when it starts">
          <Input className="min-h-[88px]" accessibilityLabel="What the plan is for" value={objective} onChangeText={setObjective} placeholder="What the plan is for" multiline style={{ textAlignVertical: "top" }} />
          <DateField label="Starts" value={atTime(start, null)} onChange={(d) => setStart(dayOf(d))} />
        </Disclosure>
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
          {busy ? "Saving…" : "Start plan"}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
