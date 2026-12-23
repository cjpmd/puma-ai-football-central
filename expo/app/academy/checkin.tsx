import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";

import { CareScreen, Picks } from "@/components/CareScreen";
import { Problem } from "@/components/FormScreen";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { storedDay } from "@/lib/academy";
import { questions, sendCare, type Care, type CareChange } from "@/lib/academy-care";
import { reasonOrSignal } from "@/lib/problem";

const body = "text-[17px] leading-[24px] text-foreground";
const small = "text-[13px] leading-[18px] text-muted-foreground";
type Talk = "none" | "coach" | "physio" | "officer";

function Form({ playerId, checkin, reload }: { playerId: string; checkin: NonNullable<Care["checkin"]>; reload: () => Promise<void> }) {
  const router = useRouter();
  const toast = useToast();
  const [today] = useState(() => storedDay(new Date()));
  const latest = checkin.latest?.day === today ? checkin.latest : null;
  const [answers, setAnswers] = useState<Partial<Record<(typeof questions)[number]["key"], number>>>(latest ? { sleep: latest.sleep, energy: latest.energy, body: latest.body, mood: latest.mood } : {});
  const [talk, setTalk] = useState<Talk>(latest?.talkTo && latest.talkTo !== "__unknown__" ? latest.talkTo : "none");
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async (change: CareChange, done: string, leave: boolean) => {
    setBusy(true);
    setProblem(null);
    try {
      await sendCare(playerId, change);
      toast.show({ message: done });
      if (leave) router.back();
      else await reload();
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
    } finally {
      setBusy(false);
    }
  };
  if (!checkin.agreed) {
    return (
      <>
        <Text className={`mt-group ${body}`}>Four quick questions about sleep, energy, soreness and mood. The academy's physio reads the answers. A coach or the wellbeing officer sees only a request to talk to them. Everything is deleted after 28 days.</Text>
        {checkin.mayAgree ? (
          <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void send({ kind: "agree", agree: true }, "Check-ins are on", false)}>
            I agree, switch it on
          </Button>
        ) : (
          <Text className={`mt-inset ${body}`}>A parent or guardian needs to switch this on.</Text>
        )}
        <Problem>{problem}</Problem>
      </>
    );
  }
  const { sleep, energy, body: feels, mood } = answers;
  const ready = sleep !== undefined && energy !== undefined && feels !== undefined && mood !== undefined;
  return (
    <>
      {questions.map((question) => (
        <View key={question.key} className="mt-group">
          <Text className={`mb-stack ${body}`}>{question.ask}</Text>
          <Picks
            label={question.ask}
            value={answers[question.key] ?? null}
            onChange={(value) => setAnswers((now) => ({ ...now, [question.key]: value }))}
            options={[1, 2, 3, 4, 5].map((value) => ({ value, label: String(value), says: `${value} of 5${value === 1 ? `, ${question.low}` : value === 5 ? `, ${question.high}` : ""}` }))}
          />
          <View className="mt-inline flex-row justify-between" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text className={small}>{question.low}</Text>
            <Text className={small}>{question.high}</Text>
          </View>
        </View>
      ))}
      <Text className={`mb-stack mt-group ${body}`}>Would you like a word with someone?</Text>
      <Picks<Talk> label="Would you like a word with someone?" value={talk} onChange={setTalk} options={[{ value: "none", label: "No thanks" }, { value: "coach", label: "A coach" }, { value: "physio", label: "The physio" }, { value: "officer", label: "Wellbeing officer" }]} />
      {latest?.talkTo && latest.seenBy ? <Text className={`mt-item ${body}`}>{latest.seenBy} has seen that you'd like to talk.</Text> : null}
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || !ready} onPress={() => ready && void send({ kind: "checkin", day: today, sleep, energy, body: feels, mood, talkTo: talk === "none" ? null : talk }, "Thanks. Saved", true)}>
        {busy ? "Saving…" : latest ? "Update" : "Save"}
      </Button>
      <Text className={`mt-item ${small}`}>Nobody is alerted straight away. If you need help now, tell an adult you trust, or call 999 in an emergency.</Text>
      <Button variant="ghost" onPress={() => void Linking.openURL("tel:08001111")}>
        Call Childline free, 0800 1111
      </Button>
      {checkin.mayAgree ? (
        <Button variant="ghost" className="mt-group" disabled={busy} onPress={() => (stopping ? void send({ kind: "agree", agree: false }, "Check-ins are off", true) : setStopping(true))}>
          {stopping ? "Yes, stop and delete past answers" : "Stop check-ins"}
        </Button>
      ) : null}
    </>
  );
}

/** Four questions a day, once a parent has agreed. */
export default function CheckinScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  return (
    <CareScreen playerId={playerId} title="HOW ARE YOU TODAY?">
      {(care, reload) => (care.checkin ? <Form key={String(care.checkin.agreed)} playerId={playerId} checkin={care.checkin} reload={reload} /> : <Text className={`mt-group ${body}`}>This academy doesn't use check-ins.</Text>)}
    </CareScreen>
  );
}
