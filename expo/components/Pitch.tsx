import { useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Svg, { ClipPath, Defs, Ellipse, G, Path, Rect } from "react-native-svg";

import { Shirt } from "@/components/Shirt";
import type { GetFixtureOutput } from "@/lib/api.gen";
import { layoutPitch, PITCH_HEIGHT, PITCH_WIDTH, type Spot, underName } from "@/lib/pitch";
import type { ShirtDesign } from "@/lib/shirt";
import { fonts, space, useThemeColors } from "@/lib/theme";

export type LineupPeriod = GetFixtureOutput["lineups"][number]["periods"][number];
export type LineupLook = NonNullable<GetFixtureOutput["lineupLook"]>;

/** The widest the pitch is drawn, so a tablet does not get shirts the size of plates. */
export const WIDEST = 480;
// The grass, its markings and the boards are a picture, the same in every theme.
const GRASS = ["#14703b", "#187a42"] as const;
const BOARD = "#2c1a4d";
const ON_GRASS = "#ffffff";
/** Shirts smaller than this pitch gives them are too small to press. */
export const NARROWEST = 300;
/** Labels on the pitch have a set place: they grow a little with the reader's text size, not without end. */
const MOST = 1.2;

export const isKeeper = (position: string) => /^gk$|keeper/i.test(position);

export function Grass() {
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${PITCH_WIDTH} ${PITCH_HEIGHT}`} style={{ position: "absolute" }} pointerEvents="none">
      <Defs>
        <ClipPath id="pitch-edge">
          <Path d="M52 36H338L390 170V624H0V170Z" />
        </ClipPath>
      </Defs>
      <Path d="M52 8q0 -6 6 -6H332q6 0 6 6V38H52Z" fill={BOARD} />
      <G clipPath="url(#pitch-edge)">
        {Array.from({ length: 10 }, (_, i) => (
          <Rect key={i} x={0} y={36 + i * 60} width={PITCH_WIDTH} height={60} fill={GRASS[i % 2]} />
        ))}
      </G>
      <G fill="none" stroke={ON_GRASS} strokeOpacity={0.45} strokeWidth={2}>
        <Path d="M6 614V178L60 46H330L384 178V614Z" />
        <Path d="M118 46L96 108H294L272 46" />
        <Path d="M152 46L143 72H247L238 46" />
        <Path d="M150 108Q195 130 240 108" />
        <Path d="M6 306H384" />
        <Ellipse cx={195} cy={306} rx={66} ry={46} />
        <Path d="M82 614L88 512H302L308 614" />
        <Path d="M146 512Q195 486 244 512" />
      </G>
      <Path d="M162 22H228M162 32H228M172 14V44M184 14V44M196 14V44M208 14V44M219 14V44" stroke={ON_GRASS} strokeOpacity={0.3} strokeWidth={1} />
      <Path d="M160 44V12H230V44" fill="none" stroke={ON_GRASS} strokeWidth={3} />
    </Svg>
  );
}

/** The team's name on the board either side of the goal: one line when it is short, two smaller ones when it is not. */
export function Boards({ name, scale }: { name: string; scale: number }) {
  const c = useThemeColors();
  const short = name.length <= 14;
  // In capitals, but a year group keeps its small s: "2014s".
  const shown = name.toUpperCase().replace(/(\d)S\b/g, "$1s");
  const board = (side: "left" | "right") => (
    <View style={{ position: "absolute", [side]: 56 * scale, top: 2 * scale, width: 100 * scale, height: 34 * scale, alignItems: "center", justifyContent: "center" }}>
      <Text
        allowFontScaling={false}
        numberOfLines={short ? 1 : 2}
        style={{ fontFamily: fonts.display, fontSize: (short ? 15 : 12) * scale, lineHeight: (short ? 20 : 14) * scale, color: c.primary, textAlign: "center" }}
      >
        {shown}
      </Text>
    </View>
  );
  return (
    <>
      {board("left")}
      {board("right")}
    </>
  );
}

export interface PitchPlayer {
  key: string;
  x: number;
  y: number;
  position: string;
  /** Null for a position nobody has been picked for. */
  player: { name: string; number: number | null; captain: boolean; /** Who they have just come on for. */ replaced?: string | null; /** What they have done so far: "1 goal". */ marks?: string } | null;
}

/** A position in words. */
export const spotLabel = ({ position, player }: PitchPlayer): string =>
  player ? [position, player.name, player.captain ? "captain" : null, player.replaced ? `on for ${player.replaced}` : null, player.marks || null].filter(Boolean).join(", ") : `${position}, empty`;

/** How far across its spot takes up, in the picture's units: the shirt or the name under it, whichever is wider. */
export const spotWidth = (at: Spot, shirt: number) => Math.max(shirt, at.caption);

/** One position as it stands on the grass: the shirt, the captain's mark, the name and the position. */
export function PitchSpot({ spot, at, shirt, scale, look, on = false }: { spot: PitchPlayer; at: Spot; shirt: number; scale: number; look: LineupLook; on?: boolean }) {
  const c = useThemeColors();
  const design: ShirtDesign = isKeeper(spot.position) ? look.keeperKit : look.kit;
  return (
    <>
      <View style={{ width: shirt * scale, opacity: spot.player ? 1 : 0.35 }}>
        <Shirt design={design} width={shirt * scale} number={spot.player?.number ?? null} />
        {spot.player?.captain ? (
          <View style={{ position: "absolute", left: -2, top: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: c.background, alignItems: "center", justifyContent: "center" }}>
            <Text allowFontScaling={false} style={{ color: ON_GRASS, fontSize: 12, lineHeight: 16, fontWeight: "700" }}>
              C
            </Text>
          </View>
        ) : null}
        {spot.player?.marks ? (
          <View style={{ position: "absolute", right: -8, top: -4, borderRadius: 9, paddingHorizontal: 6, backgroundColor: c.background }}>
            <Text allowFontScaling={false} style={{ color: ON_GRASS, fontSize: 12, lineHeight: 18, fontWeight: "700" }}>
              {spot.player.marks}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[{ maxWidth: at.caption * scale }, on ? { backgroundColor: c.primary, borderRadius: 6, paddingHorizontal: 6 } : null]}>
        <Text
          maxFontSizeMultiplier={MOST}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={{ marginTop: 1, fontSize: Math.max(12, 13 * scale), lineHeight: Math.max(14, 17 * scale), fontWeight: "700", color: on ? c.primaryForeground : ON_GRASS, textAlign: "center" }}
        >
          {spot.player ? spot.player.name : spot.position}
        </Text>
        {spot.player ? (
          <Text
            maxFontSizeMultiplier={MOST}
            numberOfLines={1}
            style={{ fontSize: Math.max(10, 11 * scale), lineHeight: Math.max(11, 13 * scale), fontWeight: "500", color: on ? c.primaryForeground : ON_GRASS, textAlign: "center" }}
          >
            {underName(spot.position, spot.player.replaced, at.caption)}
          </Text>
        ) : null}
      </View>
    </>
  );
}

interface PitchBoardProps {
  look: LineupLook;
  players: PitchPlayer[];
  /** The whole pitch in words, where it is only looked at. */
  label?: string;
  /** Each shirt becomes a button. */
  onPress?: (index: number) => void;
  chosen?: number | null;
  /** The most room there is from top to bottom, so that the whole of it can be seen at once. */
  tallest?: number;
}

/** A team on the pitch from behind its own goal, in its own shirts, the team's name on the boards at the far end. */
export function PitchBoard({ look, players, label, onPress, chosen = null, tallest = Infinity }: PitchBoardProps) {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const width = Math.min(measured ?? window.width, WIDEST, Math.max(NARROWEST, (tallest * PITCH_WIDTH) / PITCH_HEIGHT));
  const scale = width / PITCH_WIDTH;
  const { width: shirt, spots } = layoutPitch(players, look.gameFormat);
  return (
    <View
      accessible={!onPress}
      accessibilityLabel={label}
      onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
      // The grass runs to the edges of the screen, past the page's margins.
      style={{ marginHorizontal: -space.margin, alignItems: "center" }}
    >
      <View style={{ width, height: PITCH_HEIGHT * scale }}>
        <Grass />
        <Boards name={look.teamName} scale={scale} />
        {players.map((spot, index) => {
          const at = spots[index]!;
          const wide = spotWidth(at, shirt);
          const place = { position: "absolute", left: (at.x - wide / 2) * scale, top: at.top * scale, width: wide * scale, alignItems: "center" } as const;
          const drawn = <PitchSpot spot={spot} at={at} shirt={shirt} scale={scale} look={look} on={chosen === index} />;
          return onPress ? (
            <Pressable
              key={spot.key}
              accessibilityRole="button"
              accessibilityState={{ selected: chosen === index }}
              accessibilityLabel={spotLabel(spot)}
              onPress={() => onPress(index)}
              style={place}
            >
              {drawn}
            </Pressable>
          ) : (
            <View key={spot.key} style={place}>
              {drawn}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** One period's team on the pitch, as the staff placed it: own goal at the bottom, the captain marked. */
export function Pitch({ period, look }: { period: LineupPeriod; look: LineupLook }) {
  return (
    <PitchBoard
      look={look}
      label={`Starting line-up: ${period.starters.map((p) => `${p.position} ${p.name}${p.captain ? ", captain" : ""}${p.replaced ? `, on for ${p.replaced}` : ""}`).join("; ")}`}
      players={period.starters.map((player, index) => ({
        key: `${player.name}-${index}`,
        x: player.x,
        y: player.y,
        position: player.position,
        player: { name: player.name, number: player.squadNumber, captain: player.captain, replaced: player.replaced },
      }))}
    />
  );
}

/** The bench under the pitch, each in the shirt they will wear. */
export function Bench({ players, look }: { players: LineupPeriod["substitutes"]; look: LineupLook }) {
  return (
    <View accessible accessibilityLabel={`Substitutes: ${players.map((player) => player.name).join(", ")}`} className="mt-inset">
      <Text className="mb-stack font-display-semi text-[15px] leading-[20px] text-muted-foreground">SUBSTITUTES</Text>
      <View className="flex-row flex-wrap gap-y-item">
        {players.map((player, index) => (
          <View key={`${player.name}-${index}`} style={{ width: "25%", alignItems: "center" }}>
            <Shirt design={player.goalkeeper ? look.keeperKit : look.kit} width={56} number={player.squadNumber} />
            <Text className="text-[13px] font-semibold leading-[17px] text-foreground" numberOfLines={1}>
              {player.name}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
