import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";

import { CareScreen, Picks } from "@/components/CareScreen";
import { Heading, Problem } from "@/components/FormScreen";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { dayWords, storedDay } from "@/lib/academy";
import { painWord, sendCare, stepName, type Recovery } from "@/lib/academy-care";
import { reasonOrSignal } from "@/lib/problem";

const body = "text-[17px] leading-[24px] text-foreground";
const small = "text-[15px] leading-[21px] text-muted-foreground";

function Plan({ playerId, recovery }: { playerId: string; recovery: Recovery }) {
  const router = useRouter();
  const toast = useToast();
  const [today] = useState(() => storedDay(new Date()));
  const logged = recovery.days.find((day) => day.day === today);
  const [done, setDone] = useState<"all" | "some" | "none" | null>(logged && logged.done !== "__unknown__" ? logged.done : null);
  const [pain, setPain] = useState<number | null>(logged?.pain ?? null);
  const [note, setNote] = useState(logged?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    if (done === null || pain === null) return;
    setBusy(true);
    setProblem(null);
    try {
      await sendCare(playerId, { kind: "recovery", injuryId: recovery.injuryId, day: today, done, pain, note });
      toast.show({ message: "Saved for the physio" });
      router.back();
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
      setBusy(false);
    }
  };
  return (
    <>
      <View accessible className="mt-group rounded-card bg-card p-inset">
        <Text className={small}>{`Step ${recovery.step + 1} of 6`}</Text>
        <Text className="font-display text-[26px] leading-[32px] text-foreground">{stepName(recovery.step, recovery.concussion)}</Text>
        <Text className={`mt-stack ${body}`}>{recovery.summary}</Text>
        {recovery.aim ? <Text className={`mt-stack ${body}`}>Working towards: {recovery.aim}</Text> : null}
        {recovery.nextOn ? <Text className={`mt-stack ${small}`}>{`Next appointment ${[dayWords(recovery.nextOn), recovery.nextTime, recovery.nextPlace].filter(Boolean).join(", ")}`}</Text> : null}
      </View>
      {recovery.contactPhone ? (
        <Button variant="tinted" className="mt-stack" onPress={() => void Linking.openURL(`tel:${(recovery.contactPhone ?? "").replace(/[^\d+]/g, "")}`)}>
          {`Call ${recovery.contactName ?? "the physio"}`}
        </Button>
      ) : null}
      {recovery.concussion ? (
        <View accessible className="mt-inset rounded-card bg-secondary p-inset">
          <Text className={body}>Call 999 for a headache that keeps getting worse, being sick again and again, a fit, unusual sleepiness, confusion, or weakness in an arm or leg. If symptoms come back, stop and tell the physio.</Text>
        </View>
      ) : null}
      {recovery.exercises.length > 0 ? <Heading>EXERCISES</Heading> : null}
      {recovery.exercises.map((entry) => (
        <View key={entry.id} className="py-stack">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{entry.name}</Text>
          {entry.how ? <Text className={`mt-inline ${body}`}>{entry.how}</Text> : null}
          {entry.link ? (
            <Text accessibilityRole="link" className="py-stack text-[17px] leading-[22px] text-primary" onPress={() => void Linking.openURL(entry.link ?? "")}>
              Watch how
            </Text>
          ) : null}
        </View>
      ))}
      <Heading>TODAY</Heading>
      <Text className={`mb-stack ${body}`}>Did you do the exercises?</Text>
      <Picks label="Did you do the exercises?" value={done} onChange={setDone} options={[{ value: "all", label: "All" }, { value: "some", label: "Some" }, { value: "none", label: "Not today" }]} />
      <Text className={`mb-stack mt-group ${body}`}>{`How much does it hurt, from 0 to 10?${pain === null ? "" : ` ${painWord(pain)}.`}`}</Text>
      <Picks label="How much does it hurt?" value={pain} onChange={setPain} options={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => ({ value, label: String(value), says: `Pain ${value}` }))} />
      <View className="mt-group">
        <Field label="Anything the physio should know?" value={note} maxLength={500} onChangeText={setNote} />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || done === null || pain === null} onPress={() => void send()}>
        {busy ? "Saving…" : logged ? "Update today" : "Save today"}
      </Button>
      <Text className="mt-item text-[13px] leading-[18px] text-muted-foreground">The physio reads this when they next open Origin. If it suddenly gets much worse, call them, or NHS 111.</Text>
    </>
  );
}

/** Getting back from injury: the physio's plan, and how today went. */
export default function RecoveryScreen() {
  const { playerId, injuryId } = useLocalSearchParams<{ playerId: string; injuryId: string }>();
  return (
    <CareScreen playerId={playerId} title="GETTING BACK">
      {(care) => {
        const recovery = care.recovery.find((entry) => entry.injuryId === injuryId);
        return recovery ? <Plan key={recovery.injuryId} playerId={playerId} recovery={recovery} /> : <Text className={`mt-group ${body}`}>This plan has finished.</Text>;
      }}
    </CareScreen>
  );
}
