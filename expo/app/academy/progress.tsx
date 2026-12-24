import { useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import { Heading } from "@/components/FormScreen";
import { GrowingScreen } from "@/components/GrowingScreen";
import { dayWords } from "@/lib/academy";
import { byTest, stepWords } from "@/lib/academy-growing";

const body = "text-[17px] leading-[24px] text-foreground";
const small = "text-[15px] leading-[21px] text-muted-foreground";

const Line = ({ title, detail }: { title: string; detail: string }) => (
  <View accessible className="py-stack">
    <Text className={body}>{title}</Text>
    <Text className={small}>{detail}</Text>
  </View>
);

/** Steps towards the first team, fitness tests against the player's own first result, and workshops. */
export default function ProgressScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  return (
    <GrowingScreen playerId={playerId} title="PROGRESS">
      {({ milestones, tests, workshops }) => (
        <>
          {milestones.length + tests.length + workshops.length === 0 ? <Text className={`mt-group ${body}`}>Steps, tests and workshops will show here.</Text> : null}
          {milestones.length > 0 ? <Heading>STEPS</Heading> : null}
          {milestones.map((step) => (
            <Line key={step.id} title={stepWords[step.kind] ?? "A step forward"} detail={[dayWords(step.day), step.detail, step.until ? `until ${dayWords(step.until)}` : null].filter(Boolean).join(", ")} />
          ))}
          {tests.length > 0 ? <Heading>FITNESS TESTS</Heading> : null}
          {byTest(tests).map(({ test, first, last }) => (
            <Line key={test} title={`${test}: ${last.value} ${last.unit ?? ""}`.trim()} detail={first.day === last.day ? dayWords(last.day) : `${dayWords(last.day)}. ${first.value} ${first.unit ?? ""} on ${dayWords(first.day)}`} />
          ))}
          {workshops.length > 0 ? <Heading>WORKSHOPS</Heading> : null}
          {workshops.map((shop) => (
            <Line key={shop.id} title={shop.title} detail={dayWords(shop.day)} />
          ))}
        </>
      )}
    </GrowingScreen>
  );
}
