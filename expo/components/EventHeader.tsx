import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { fixtureHeadline, fixturePlace } from "@/components/FixtureHero";
import { Shirt } from "@/components/Shirt";
import { DisplayText } from "@/components/ui/DisplayText";
import type { GetFixtureOutput } from "@/lib/api.gen";
import { type Fixture, useClub } from "@/lib/club";
import { fixtureStart, longDay, whenText } from "@/lib/format";
import { symbolProps } from "@/lib/symbols";
import { fonts, useThemeColors } from "@/lib/theme";

function Time({ label, time, main = false }: { label: string; time: string; main?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label} ${time}`}>
      <Text maxFontSizeMultiplier={1.5} className="text-[13px] leading-[18px] text-muted-foreground">
        {label}
      </Text>
      <Text maxFontSizeMultiplier={1.3} className={`font-display text-[32px] leading-[38px] ${main ? "text-primary" : "text-foreground"}`} style={{ fontVariant: ["tabular-nums"] }}>
        {time}
      </Text>
    </View>
  );
}

interface EventHeaderProps {
  fixture: Fixture;
  /** One line for everyone, or a line for each team when they play at different times. */
  times: GetFixtureOutput["times"];
  /** The team's own shirt for this match, when it has set one. */
  shirt: GetFixtureOutput["kitLook"];
  onMap: () => void;
}

/** Everything someone needs to turn up: what it is, who, when to meet, start and finish, the shirt to wear, and where. */
export function EventHeader({ fixture, times, shirt, onMap }: EventHeaderProps) {
  const c = useThemeColors();
  const { now } = useClub();
  const start = fixtureStart(fixture);
  const place = fixturePlace(fixture);
  const begins = fixture.isMatch ? "Kick-off" : "Start";
  const named = times.some((time) => time.label !== null);
  return (
    <View>
      <View className="flex-row items-baseline justify-between gap-item">
        <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">
          {fixture.isMatch || fixture.title !== fixture.typeLabel ? <Text className="font-semibold text-foreground">{`${fixture.typeLabel}  ·  `}</Text> : null}
          {longDay(start, now)}
        </Text>
        <Text className="font-display-semi text-[17px] leading-[22px] text-primary">{whenText(fixture, now).toUpperCase()}</Text>
      </View>
      <View accessible accessibilityRole="header" accessibilityLabel={fixtureHeadline(fixture)} className="mt-inline">
        <DisplayText size={84} fit weight="400" family={fonts.display} letterSpacing={-1} style={{ color: c.foreground, lineHeight: 96 }}>
          {fixtureHeadline(fixture).toUpperCase()}
        </DisplayText>
      </View>

      <View className="mt-inline flex-row items-center gap-item">
        <View className="flex-1 gap-stack">
          {times.map((time, index) => (
            <View key={index}>
              {time.label ? <Text className="text-[15px] font-semibold leading-[20px] text-foreground">{time.label}</Text> : null}
              <View className="flex-row flex-wrap gap-x-inset">
                {time.meetTime ? <Time label="Meet" time={time.meetTime} /> : null}
                {time.startTime ? <Time label={begins} time={time.startTime} main /> : <Text className="text-[17px] leading-[24px] text-foreground">Time to be confirmed</Text>}
                {fixture.endTime && !named ? <Time label="Finish" time={fixture.endTime} /> : null}
              </View>
            </View>
          ))}
          {fixture.endTime && named ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{`All finished by ${fixture.endTime}`}</Text> : null}
        </View>
        {shirt && fixture.kit ? (
          <View accessible accessibilityRole="image" accessibilityLabel={fixture.kit}>
            <Shirt design={shirt} width={58} side="front" />
          </View>
        ) : null}
      </View>

      {place && fixture.place ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`${place}. Open in Maps`} onPress={onMap} className="-mx-item mt-stack min-h-[48px] flex-row items-center gap-stack rounded-control px-item active:bg-secondary">
          <SymbolView {...symbolProps("mappin.and.ellipse")} size={20} tintColor={c.primary} />
          <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{place}</Text>
          <Text className="text-[15px] font-semibold leading-[20px] text-primary">Maps</Text>
        </Pressable>
      ) : place ? (
        <Text className="mt-stack text-[17px] leading-[22px] text-foreground">{place}</Text>
      ) : null}
    </View>
  );
}
