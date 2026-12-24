import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Heading, Problem } from "@/components/FormScreen";
import { GrowingScreen, type Sending } from "@/components/GrowingScreen";
import { DateField } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { dayWords, storedDay } from "@/lib/academy";
import type { Growing } from "@/lib/academy-growing";

const body = "text-[17px] leading-[24px] text-foreground";

function Body({ exams, busy, problem, send }: { exams: NonNullable<Growing["exams"]> } & Sending) {
  const [what, setWhat] = useState("");
  const [from, setFrom] = useState(() => new Date());
  const [to, setTo] = useState(() => new Date());
  const [wrong, setWrong] = useState<string | null>(null);
  const add = async () => {
    if (storedDay(to) < storedDay(from)) return setWrong("The last day needs to be on or after the first.");
    setWrong(null);
    if (await send({ kind: "exam", what, from: storedDay(from), to: storedDay(to) }, "The coaches can see it")) setWhat("");
  };
  return (
    <>
      <Text className={`mt-group ${body}`}>Tell the coaches when exams are, so they can ease training.</Text>
      {exams.length > 0 ? <Heading>COMING UP</Heading> : null}
      {exams.map((exam) => (
        <View key={exam.id} className="min-h-[52px] flex-row items-center justify-between gap-item py-stack">
          <View accessible className="flex-1">
            <Text className={body}>{exam.what}</Text>
            <Text className="text-[15px] leading-[21px] text-muted-foreground">{exam.from === exam.to ? dayWords(exam.from) : `${dayWords(exam.from)} to ${dayWords(exam.to)}`}</Text>
          </View>
          <Button variant="ghost" accessibilityLabel={`Remove ${exam.what}`} disabled={busy} onPress={() => void send({ kind: "removeExam", id: exam.id }, "Removed")}>
            Remove
          </Button>
        </View>
      ))}
      <Heading>ADD EXAMS</Heading>
      <Field label="What" value={what} maxLength={120} onChangeText={setWhat} />
      <View className="mt-item">
        <DateField label="First day" value={from} onChange={(day) => { setFrom(day); if (storedDay(to) < storedDay(day)) setTo(day); }} />
      </View>
      <View className="mt-item">
        <DateField label="Last day" value={to} onChange={setTo} />
      </View>
      <Problem>{wrong ?? problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || !what.trim()} onPress={() => void add()}>
        {busy ? "Saving…" : "Tell the coaches"}
      </Button>
    </>
  );
}

/** Exam dates, for the coaches to plan around. */
export default function ExamsScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  return (
    <GrowingScreen playerId={playerId} title="EXAMS">
      {(growing, sending) => (growing.exams ? <Body exams={growing.exams} {...sending} /> : <Text className={`mt-group ${body}`}>This academy doesn't use exam dates.</Text>)}
    </GrowingScreen>
  );
}
