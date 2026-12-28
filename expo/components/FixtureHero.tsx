import { Text, View } from "react-native";

import { DisplayText } from "@/components/ui/DisplayText";
import { type Fixture, useClub } from "@/lib/club";
import { fixtureStart, longDay, untilText } from "@/lib/format";
import { fonts, useThemeColors } from "@/lib/theme";

export function fixtureHeadline(fixture: Fixture): string {
  return fixture.isMatch ? `v ${fixture.title}` : fixture.title;
}

export function fixturePlace(fixture: Fixture): string | null {
  if (!fixture.isMatch) return fixture.place ? `At ${fixture.place}` : null;
  const side = fixture.home === true ? "Home" : fixture.home === false ? "Away" : null;
  if (side && fixture.place) return `${side} at ${fixture.place}`;
  return side ?? (fixture.place ? `At ${fixture.place}` : null);
}

/** A fixture set like a scoreboard line: who, in the largest type the width takes, then the time it starts. */
export function FixtureHero({ fixture }: { fixture: Fixture }) {
  const c = useThemeColors();
  const { now } = useClub();
  const start = fixtureStart(fixture);
  const place = fixturePlace(fixture);
  const time = fixture.startTime ?? "Time to be confirmed";

  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={`${fixture.isMatch ? `${fixture.typeLabel} against ${fixture.title}` : fixture.title}, ${fixture.squad ? `called up to ${fixture.squad}, ` : ""}${longDay(start, now)}, ${time}${place ? `, ${place}` : ""}`}
    >
      <View className="flex-row items-baseline justify-between gap-item">
        <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{longDay(start, now)}</Text>
        <Text className="font-display-semi text-[17px] leading-[22px] text-primary">
          {untilText(start, now, fixture.startTime !== null).toUpperCase()}
        </Text>
      </View>
      <View className="mt-inline">
        <DisplayText size={84} fit weight="400" family={fonts.display} letterSpacing={-1} style={{ color: c.foreground, lineHeight: 96 }}>
          {fixtureHeadline(fixture).toUpperCase()}
        </DisplayText>
      </View>
      {fixture.squad ? <Text className="text-[17px] font-semibold leading-[22px] text-foreground">Called up to {fixture.squad}</Text> : null}
      <View className="flex-row items-baseline gap-item">
        {fixture.startTime ? (
          <Text className="font-display text-[44px] leading-[52px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
            {fixture.startTime}
          </Text>
        ) : null}
        <Text className="flex-1 text-[17px] leading-[22px] text-foreground">
          {fixture.startTime ? (place ?? fixture.typeLabel) : [time, place].filter(Boolean).join(". ")}
        </Text>
      </View>
    </View>
  );
}
