import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Picks } from "@/components/CareScreen";
import { Heading, Problem } from "@/components/FormScreen";
import { GrowingScreen, type Sending } from "@/components/GrowingScreen";
import { DateField } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { dayWords, sessionMinutes, storedDay } from "@/lib/academy";
import { familyPlaces, kindWords, lastWeek, lengthWords, type Practice } from "@/lib/academy-growing";

const body = "text-[17px] leading-[24px] text-foreground";
const small = "text-[15px] leading-[21px] text-muted-foreground";

function Body({ rows, busy, problem, send }: { rows: Practice } & Sending) {
  const [where, setWhere] = useState<(typeof familyPlaces)[number]>("home");
  const [minutes, setMinutes] = useState("30");
  const [day, setDay] = useState(() => new Date());
  const [what, setWhat] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const week = lastWeek(rows, storedDay(new Date()));
  const add = async () => {
    const length = sessionMinutes(minutes);
    if (length === null) return setWrong("Minutes need to be between 1 and 300.");
    if (storedDay(day) > storedDay(new Date())) return setWrong("Choose today or an earlier day.");
    setWrong(null);
    if (await send({ kind: "practice", day: storedDay(day), where, minutes: length, what }, "Practice added")) setWhat("");
  };
  return (
    <>
      <View accessible className="mt-group rounded-card bg-card p-inset">
        <Text className="font-display text-[40px] leading-[46px] text-foreground">{lengthWords(week.minutes)}</Text>
        <Text className={body}>{week.days === 0 ? "of football logged in the last week" : `of football on ${week.days} ${week.days === 1 ? "day" : "days"} in the last week`}</Text>
      </View>
      <Text className={`mt-item ${small}`}>Coaches add club training, and matches come from the team sheet. Add everything else here. Days off count too: rest is part of getting better.</Text>
      <Heading>ADD PRACTICE</Heading>
      <Picks label="Where" value={where} onChange={setWhere} options={familyPlaces.map((value) => ({ value, label: kindWords[value] ?? value }))} />
      <View className="mt-group">
        <Field label="Minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" />
      </View>
      <View className="mt-item">
        <DateField label="Day" value={day} onChange={setDay} />
      </View>
      <View className="mt-item">
        <Field label="Doing what?" value={what} maxLength={120} onChangeText={setWhat} />
      </View>
      <Problem>{wrong ?? problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void add()}>
        {busy ? "Saving…" : "Add practice"}
      </Button>
      {rows.length > 0 ? <Heading>LAST FOUR WEEKS</Heading> : null}
      {rows.map((row) => (
        <View key={row.id} className="min-h-[52px] flex-row items-center justify-between gap-item py-stack">
          <View accessible className="flex-1">
            <Text className={body}>{`${kindWords[row.kind] ?? row.kind}, ${lengthWords(row.minutes)}`}</Text>
            <Text className={small}>{[dayWords(row.day), row.what].filter(Boolean).join(", ")}</Text>
          </View>
          {row.kind === "club" || row.kind === "match" ? null : (
            <Button variant="ghost" accessibilityLabel={`Remove ${kindWords[row.kind] ?? "practice"} on ${dayWords(row.day)}`} disabled={busy} onPress={() => void send({ kind: "removePractice", id: row.id }, "Removed")}>
              Remove
            </Button>
          )}
        </View>
      ))}
    </>
  );
}

/** Time on the ball: what the last week added up to, and adding practice outside the club. */
export default function PracticeScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  return (
    <GrowingScreen playerId={playerId} title="TIME ON THE BALL">
      {(growing, sending) => (growing.practice ? <Body rows={growing.practice} {...sending} /> : <Text className={`mt-group ${body}`}>This academy doesn't log practice.</Text>)}
    </GrowingScreen>
  );
}
