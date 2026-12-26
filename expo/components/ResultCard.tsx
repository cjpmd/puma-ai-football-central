import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { fixtureHeadline } from "@/components/FixtureHero";
import type { Fixture } from "@/lib/club";
import { fixtureStart, monthShort } from "@/lib/format";
import { eventOutcome, OUTCOME, type Outcome, outcomeOf } from "@/lib/results";

const BAR: Record<Outcome, string> = { win: "bg-success", draw: "bg-muted-foreground", loss: "bg-destructive" };
const BADGE: Record<Outcome, string> = { win: "bg-success", draw: "bg-muted-foreground", loss: "bg-destructive" };

/** The day an event stands on, as a calendar leaf: the month over the number. */
export function DayBlock({ date }: { date: Date }) {
  return (
    <View className="w-[44px] items-center justify-center">
      <Text maxFontSizeMultiplier={1.3} className="font-display-semi text-[13px] leading-[16px] text-muted-foreground">
        {monthShort(date).toUpperCase()}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className="font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
        {date.getDate()}
      </Text>
    </View>
  );
}

/** One past event on its own card: its day, a bar in the colour of the result, and every team's score with it. */
export function ResultCard({ event, team = null }: { event: Fixture; /** Named where several teams are listed together. */ team?: string | null }) {
  const date = fixtureStart(event);
  const outcome = eventOutcome(event.scores);
  const title = fixtureHeadline(event);
  const side = event.isMatch ? (event.home === true ? "Home" : event.home === false ? "Away" : null) : null;
  const spoken = event.scores.map((score) => `${score.label ? `${score.label} ` : ""}${OUTCOME[outcomeOf(score)].word.toLowerCase()} ${score.scored} ${score.conceded}`).join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${date.getDate()} ${monthShort(date)}${spoken ? `, ${spoken}` : ""}. Open`}
      onPress={() => router.push({ pathname: "/event/[id]", params: { id: event.id } })}
      className="flex-row gap-item rounded-control bg-card px-item py-item active:bg-secondary"
    >
      <DayBlock date={date} />
      <View className={`w-[4px] self-stretch rounded-full ${outcome ? BAR[outcome] : event.isMatch ? "bg-primary" : "bg-border"}`} />
      <View className="flex-1 justify-center">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
          {[team, event.typeLabel, side].filter(Boolean).join(" · ")}
        </Text>
        {event.scores.length > 1 ? <View className="mt-stack h-hairline bg-border" /> : null}
        {event.scores.length > 1
          ? event.scores.map((score, index) => (
              <View key={index} className="mt-stack flex-row items-center justify-between gap-item">
                <Text className="flex-1 text-[15px] leading-[20px] text-foreground" numberOfLines={1}>
                  {score.label ?? `Team ${index + 1}`}
                </Text>
                <ScoreMark score={score} />
              </View>
            ))
          : null}
      </View>
      {event.scores.length === 1 ? (
        <View className="justify-center">
          <ScoreMark score={event.scores[0]!} large />
        </View>
      ) : null}
    </Pressable>
  );
}

function ScoreMark({ score, large = false }: { score: Fixture["scores"][number]; large?: boolean }) {
  const outcome = outcomeOf(score);
  return (
    <View className="flex-row items-center gap-stack">
      <Text className={large ? "font-display text-[28px] leading-[32px] text-foreground" : "font-display text-[20px] leading-[24px] text-foreground"} style={{ fontVariant: ["tabular-nums"] }}>
        {score.scored}–{score.conceded}
      </Text>
      <View className={`h-[24px] w-[24px] items-center justify-center rounded-[6px] ${BADGE[outcome]}`}>
        <Text allowFontScaling={false} className="font-display text-[15px] leading-[18px] text-primary-foreground">
          {OUTCOME[outcome].letter}
        </Text>
      </View>
    </View>
  );
}
