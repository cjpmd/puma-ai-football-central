import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";

import { Picks } from "@/components/CareScreen";
import { Heading, Problem } from "@/components/FormScreen";
import { GrowingScreen } from "@/components/GrowingScreen";
import { Button } from "@/components/ui/Button";
import { dayWords, storedDay } from "@/lib/academy";
import { skillWords } from "@/lib/academy-growing";

const body = "text-[17px] leading-[24px] text-foreground";
const helped = { yes: "It helped", a_bit: "A bit", not_yet: "Not yet" } as const;
type Helped = keyof typeof helped;

/** One mind skill to practise, and whether it helped. */
export default function MindScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const [today] = useState(() => storedDay(new Date()));
  return (
    <GrowingScreen playerId={playerId} title="MIND SKILL">
      {({ mind }, { busy, problem, send }) => {
        if (!mind) return <Text className={`mt-group ${body}`}>Nothing to practise just now.</Text>;
        const now = mind.tries.find((row) => row.day === today)?.helped;
        const before = mind.tries.filter((row) => row.day !== today).slice(0, 7);
        return (
          <>
            <View accessible className="mt-group rounded-card bg-card p-inset">
              <Text className="font-display text-[26px] leading-[32px] text-foreground">{skillWords[mind.skill] ?? "This skill"}</Text>
              <Text className={`mt-stack ${body}`}>{mind.practice}</Text>
              <Text className="mt-stack text-[15px] leading-[21px] text-muted-foreground">{`Set by ${mind.setBy}`}</Text>
            </View>
            <Heading>TRIED IT TODAY?</Heading>
            <Picks<Helped> label="Did it help?" value={now && now !== "__unknown__" ? now : null} onChange={(value) => (busy ? undefined : void send({ kind: "mind", focusId: mind.id, day: today, helped: value }, "Saved"))} options={(Object.keys(helped) as Helped[]).map((value) => ({ value, label: helped[value] }))} />
            <Problem>{problem}</Problem>
            {before.length > 0 ? <Heading>BEFORE</Heading> : null}
            {before.map((row) => (
              <Text key={row.day} className={`py-stack ${body}`}>{`${dayWords(row.day)}: ${row.helped === "__unknown__" ? "" : helped[row.helped].toLowerCase()}`}</Text>
            ))}
            <Text className="mt-group text-[13px] leading-[18px] text-muted-foreground">The coaches and the sport psychologist can see your answer. If something is worrying you, talk to an adult you trust.</Text>
            <Button variant="ghost" onPress={() => void Linking.openURL("tel:08001111")}>
              Call Childline free, 0800 1111
            </Button>
          </>
        );
      }}
    </GrowingScreen>
  );
}
