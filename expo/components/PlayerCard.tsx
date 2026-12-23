import { Image } from "expo-image";
import { type Href, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import { CardArt } from "@/components/CardArt";
import { StyleBadge } from "@/components/StyleBadge";
import { useToast } from "@/components/ui/Toast";
import { ApiError, type GetPlayerOutput, savePlayerCard } from "@/lib/api.gen";
import { initials } from "@/lib/format";
import { tick } from "@/lib/haptics";
import { useReduceMotion } from "@/lib/motion";
import { CARD_LOOKS, cardLook, RATING_NAMES, ratingFrom } from "@/lib/playerCard";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** The card is a picture with set places for its words: they grow a little with the reader's text size, not without end. */
const MOST = 1.15;
const ON_CARD = "#ffffff";

function Mark({ symbol, count, label }: { symbol: Parameters<typeof symbolProps>[0] | null; count: number; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label} ${count} times`} className="min-h-[26px] flex-row items-center gap-inline rounded-full px-2" style={{ backgroundColor: "rgba(0,0,0,0.55)" }}>
      {symbol ? (
        <SymbolView {...symbolProps(symbol)} size={15} tintColor={ON_CARD} />
      ) : (
        <Text allowFontScaling={false} className="font-display text-[15px] leading-[18px]" style={{ color: ON_CARD }}>
          C
        </Text>
      )}
      <Text allowFontScaling={false} className="text-[13px] font-bold leading-[16px]" style={{ color: ON_CARD, fontVariant: ["tabular-nums"] }}>
        {count}
      </Text>
    </View>
  );
}

function Rating({ entry, onSave }: { entry: { key: string; value: number | null }; onSave: (key: string, value: number | null) => void }) {
  const c = useThemeColors();
  const [text, setText] = useState(entry.value === null ? "" : String(entry.value));
  return (
    <View className="flex-1 items-center">
      <Text allowFontScaling={false} className="text-[11px] font-semibold leading-[16px] text-muted-foreground">
        {entry.key}
      </Text>
      <TextInput
        accessibilityLabel={`${RATING_NAMES[entry.key] ?? entry.key}, 1 to 99`}
        value={text}
        onChangeText={(next) => setText(next.replace(/\D/g, "").slice(0, 2))}
        onBlur={() => {
          const value = ratingFrom(text);
          setText(value === null ? "" : String(value));
          if (value !== entry.value) onSave(entry.key, value);
        }}
        keyboardType="number-pad"
        returnKeyType="done"
        placeholder="–"
        placeholderTextColor={c.mutedForeground}
        maxFontSizeMultiplier={MOST}
        selectTextOnFocus
        className="h-[44px] w-full rounded-control bg-secondary text-center font-display text-[20px] text-foreground"
      />
    </View>
  );
}

interface PlayerCardProps {
  player: GetPlayerOutput;
  /** The card was changed: the profile under it reads itself again. */
  onChanged: () => void;
}

/** A player as a collector's card: their face, number, ratings and styles in front, everything that changes them behind. */
export function PlayerCard({ player, onChanged }: PlayerCardProps) {
  const router = useRouter();
  const toast = useToast();
  const window = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [back, setBack] = useState(false);
  // Shown at once; put back if it can't be saved.
  const [picked, setPicked] = useState<string | null>(null);
  const turn = useSharedValue(0);
  const { card, totals } = player;
  const look = cardLook(picked ?? card.design);
  const width = Math.min(window.width - 40, 350);
  const height = Math.max(width * 1.42, 486);
  const face = Math.round(width * 0.56);
  const staff = player.manage !== null;

  const flip = (to: boolean) => {
    tick();
    setBack(to);
    turn.value = reduceMotion ? (to ? 180 : 0) : withSpring(to ? 180 : 0, { dampingRatio: 1, duration: 520 });
  };
  const front = useAnimatedStyle(() => ({ opacity: turn.value < 90 ? 1 : 0, transform: [{ perspective: 1000 }, { rotateY: `${turn.value}deg` }] }));
  const behind = useAnimatedStyle(() => ({ opacity: turn.value >= 90 ? 1 : 0, transform: [{ perspective: 1000 }, { rotateY: `${turn.value - 180}deg` }] }));

  const save = (change: Omit<Parameters<typeof savePlayerCard>[0], "playerId">) => {
    void savePlayerCard({ playerId: player.id, ...change })
      .then(onChanged)
      .catch((error: unknown) => {
        setPicked(null);
        toast.show({ message: error instanceof ApiError && error.status === 403 ? "You can't change this player's card." : "That wasn't saved. Check your connection and try again." });
      });
  };

  const id = player.id;
  const actions: { symbol: Parameters<typeof symbolProps>[0]; label: string; to: Href }[] = staff
    ? [
        { symbol: "pencil", label: "Details", to: { pathname: "/player/edit", params: { id } } },
        { symbol: "slider.horizontal.3", label: "Attributes", to: { pathname: "/player/attributes", params: { id } } },
        { symbol: "star", label: "Play styles", to: { pathname: "/player/styles", params: { id } } },
        { symbol: "flag", label: "Objective", to: { pathname: "/player/note", params: { id, kind: "objective" } } },
        { symbol: "message", label: "Comment", to: { pathname: "/player/note", params: { id, kind: "comment" } } },
        { symbol: "figure.run", label: "Training", to: { pathname: "/training/[playerId]", params: { playerId: id } } },
      ]
    : [
        { symbol: "star", label: "Play styles", to: { pathname: "/player/styles", params: { id } } },
        { symbol: "figure.run", label: "Training", to: { pathname: "/training/[playerId]", params: { playerId: id } } },
      ];
  const places = player.positions.filter((entry) => entry.position !== "SUB" && entry.position !== "TBD").slice(0, 2);
  const ratings = card.ratings.map((entry) => `${RATING_NAMES[entry.key] ?? entry.key} ${entry.value ?? "not set"}`).join(", ");

  return (
    <View style={{ width, height, alignSelf: "center" }}>
      <Animated.View style={[{ position: "absolute", width, height, backfaceVisibility: "hidden" }, front]} pointerEvents={back ? "none" : "auto"} accessibilityElementsHidden={back} importantForAccessibility={back ? "no-hide-descendants" : "auto"}>
        <CardArt look={look} />
        <View className="flex-1 px-6 pb-5 pt-5">
          <View className="flex-row items-start justify-between">
            <View accessible accessibilityLabel={`Number ${player.squadNumber}${places.length > 0 ? `, plays ${places.map((entry) => entry.position).join(" and ")}` : ""}`}>
              <Text allowFontScaling={false} className="font-display text-[52px] leading-[54px]" style={{ color: ON_CARD, fontVariant: ["tabular-nums"] }}>
                {player.squadNumber}
              </Text>
              {places.map((entry) => (
                <Text key={entry.position} allowFontScaling={false} className="font-display-semi text-[17px] leading-[21px]" style={{ color: look.light }}>
                  {entry.position}
                </Text>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={staff ? "Turn the card over to manage this player" : "Turn the card over to change it"}
              onPress={() => flip(true)}
              className="h-[44px] w-[44px] items-center justify-center rounded-full active:opacity-60"
              style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
            >
              <SymbolView {...symbolProps("gearshape")} size={22} tintColor={ON_CARD} />
            </Pressable>
          </View>

          <View className="absolute left-0 right-0 items-center" style={{ top: 38 }} pointerEvents="none">
            {player.photoUrl ? (
              <Image source={{ uri: player.photoUrl }} accessibilityLabel={`Photo of ${player.shownName}`} contentFit="cover" style={{ width: face, height: face, borderRadius: face / 2, borderWidth: 3, borderColor: look.light }} />
            ) : (
              <View style={{ width: face, height: face, borderRadius: face / 2, borderWidth: 3, borderColor: look.light, backgroundColor: "rgba(0,0,0,0.35)" }} className="items-center justify-center">
                <Text allowFontScaling={false} className="font-display text-[84px] leading-[92px]" style={{ color: ON_CARD }}>
                  {initials(player.shownName)}
                </Text>
              </View>
            )}
            <View className="mt-[-13px] flex-row gap-inline">
              {totals && totals.captain > 0 ? <Mark symbol={null} count={totals.captain} label="Captain" /> : null}
              {totals && totals.playerOfTheMatch > 0 ? <Mark symbol="trophy" count={totals.playerOfTheMatch} label="Player of the match" /> : null}
            </View>
          </View>

          <View className="flex-1 justify-end">
            <Text accessibilityRole="header" maxFontSizeMultiplier={MOST} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} className="text-center font-display text-[40px] leading-[46px]" style={{ color: ON_CARD }}>
              {player.shownName.toUpperCase()}
            </Text>
            <View className="my-stack h-px" style={{ backgroundColor: look.light, opacity: 0.6 }} />
            <View accessible accessibilityLabel={ratings} className="flex-row">
              {card.ratings.map((entry) => (
                <View key={entry.key} className="flex-1 items-center">
                  <Text allowFontScaling={false} className="text-[12px] font-semibold leading-[16px]" style={{ color: look.light }}>
                    {entry.key}
                  </Text>
                  <Text allowFontScaling={false} className="font-display text-[28px] leading-[32px]" style={{ color: ON_CARD, fontVariant: ["tabular-nums"] }}>
                    {entry.value ?? "–"}
                  </Text>
                </View>
              ))}
            </View>
            <View className="mt-stack min-h-[34px] flex-row items-center justify-center gap-stack">
              {player.playStyles.map((style) => (
                <View key={style.value} accessible accessibilityLabel={style.label}>
                  <StyleBadge value={style.value} emoji={style.emoji} imageUrl={style.imageUrl} size={34} />
                </View>
              ))}
            </View>
            <View className="mt-stack flex-row justify-between px-1">
              <Text allowFontScaling={false} className="text-[13px] font-semibold leading-[18px]" style={{ color: ON_CARD }}>
                {card.age === null ? " " : `Age ${card.age}`}
              </Text>
              <Text allowFontScaling={false} className="text-[13px] font-semibold leading-[18px]" style={{ color: ON_CARD }}>
                {player.goalkeeper ? "Goalkeeper" : "Outfield"}
              </Text>
            </View>
          </View>
        </View>
      </Animated.View>

      <Animated.View
        style={[{ position: "absolute", width, height, backfaceVisibility: "hidden" }, behind]}
        pointerEvents={back ? "auto" : "none"}
        accessibilityElementsHidden={!back}
        importantForAccessibility={back ? "auto" : "no-hide-descendants"}
      >
        <View className="flex-1 bg-card px-inset pb-inset pt-stack" style={{ borderWidth: 2, borderColor: look.metal, borderRadius: 24 }}>
        <View className="flex-row items-center justify-between">
          <Text maxFontSizeMultiplier={MOST} numberOfLines={1} className="flex-1 font-display text-[22px] leading-[28px] text-foreground">
            {player.shownName.toUpperCase()}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Turn the card back" onPress={() => flip(false)} className="h-[44px] min-w-[64px] items-end justify-center active:opacity-60">
            <Text maxFontSizeMultiplier={MOST} className="text-[17px] font-semibold text-primary">
              Done
            </Text>
          </Pressable>
        </View>
        {/* Drawn only while it faces the reader, so its boxes start from what is saved. */}
        {back ? (
          <View className="flex-1 justify-between">
            <View className="flex-row flex-wrap" style={{ marginHorizontal: -3 }}>
              {actions.map((action) => (
                <View key={action.label} style={{ width: staff ? "33.33%" : "50%", padding: 3 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={() => router.push(action.to)} className="min-h-[58px] items-center justify-center rounded-control bg-secondary active:bg-border">
                    <SymbolView {...symbolProps(action.symbol)} size={22} tintColor={look.metal} />
                    <Text allowFontScaling={false} className="mt-[2px] text-[12px] font-semibold leading-[16px] text-foreground">
                      {action.label}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
            <View>
              <Text allowFontScaling={false} className="mb-inline font-display-semi text-[13px] leading-[16px] text-muted-foreground">
                RATINGS
              </Text>
              <View className="flex-row gap-[6px]">
                {card.ratings.map((entry) => (
                  <Rating key={`${entry.key}${entry.value}`} entry={entry} onSave={(key, value) => save({ ratings: [{ key: key as "PAC", value }] })} />
                ))}
              </View>
            </View>
            <View>
              <Text allowFontScaling={false} className="mb-inline font-display-semi text-[13px] leading-[16px] text-muted-foreground">
                CARD · {look.name.toUpperCase()}
              </Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Card design" className="flex-row gap-[6px]">
                {CARD_LOOKS.map((option) => {
                  const on = option.id === look.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      aria-checked={on}
                      accessibilityLabel={option.name}
                      onPress={() => {
                        if (on) return;
                        tick();
                        setPicked(option.id);
                        save({ design: option.id });
                      }}
                      className="flex-1 rounded-[8px] p-[2px]"
                      style={{ height: 72, borderWidth: 2, borderColor: on ? option.light : "transparent" }}
                    >
                      <View className="flex-1">
                        <CardArt look={option} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {card.missing.length > 0 ? (
              <Text maxFontSizeMultiplier={MOST} numberOfLines={2} className="text-[13px] leading-[17px] text-muted-foreground">
                Still to add: {card.missing.join(", ")}.
              </Text>
            ) : null}
          </View>
        ) : null}
        </View>
      </Animated.View>
    </View>
  );
}
