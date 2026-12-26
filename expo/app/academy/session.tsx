import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { DateField } from "@/components/native";
import { FormScreen, Problem } from "@/components/FormScreen";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { effortWords, sessionMinutes, storedDay } from "@/lib/academy";
import { useChildName } from "@/lib/child";
import { changeAcademyPlan } from "@/lib/api.gen";
import { serverReason } from "@/lib/problem";

/** How hard a session felt and how long it was, logged by the player or a parent. */
export default function LogSessionScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const router = useRouter();
  const toast = useToast();
  const who = useChildName(playerId);
  const [effort, setEffort] = useState<number | null>(null);
  const [minutes, setMinutes] = useState("90");
  const [day, setDay] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async () => {
    const length = sessionMinutes(minutes);
    if (effort === null) return setProblem("Choose how hard it felt.");
    if (length === null) return setProblem("Minutes need to be between 1 and 300.");
    if (storedDay(day) > storedDay(new Date())) return setProblem("Choose today or an earlier day.");
    setBusy(true);
    setProblem(null);
    try {
      await changeAcademyPlan({ playerId, change: { kind: "session", day: storedDay(day), effort, minutes: length } });
      toast.show({ message: "Session logged" });
      router.back();
    } catch (error) {
      setProblem(`Not saved. ${serverReason(error)}.`);
      setBusy(false);
    }
  };

  return (
    <FormScreen title="LOG A SESSION" who={who}>
      <Text className="mt-group text-[15px] font-semibold leading-[20px] text-foreground">How hard did it feel?</Text>
      <View accessibilityRole="radiogroup" className="mt-stack flex-row flex-wrap justify-between gap-y-stack">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: effort === value }}
            accessibilityLabel={`${value}, ${effortWords[value]}`}
            onPress={() => setEffort(value)}
            className={`h-[56px] w-[18%] items-center justify-center rounded-control active:opacity-70 ${effort === value ? "bg-primary" : "bg-secondary"}`}
          >
            <Text className={`font-display text-[26px] leading-[32px] ${effort === value ? "text-primary-foreground" : "text-foreground"}`}>{value}</Text>
          </Pressable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" className="mt-stack text-[15px] leading-[20px] text-muted-foreground">
        {effort === null ? "1 is very easy, 10 is everything you had" : effortWords[effort]}
      </Text>
      <View className="mt-group">
        <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" />
      </View>
      <View className="mt-item">
        <DateField label="Day" value={day} onChange={setDay} />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void save()}>
        {busy ? "Saving…" : "Log session"}
      </Button>
    </FormScreen>
  );
}
