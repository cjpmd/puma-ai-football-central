import { useRef, useState } from "react";
import { Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Boards, Grass, isKeeper, type LineupLook, type PitchPlayer, PitchSpot, spotWidth, WIDEST } from "@/components/Pitch";
import { Shirt } from "@/components/Shirt";
import { tick } from "@/lib/haptics";
import { CAPTION_HEIGHT, layoutPitch, PITCH_HEIGHT, PITCH_WIDTH } from "@/lib/pitch";
import type { Drop } from "@/lib/selection";
import { space, useThemeColors } from "@/lib/theme";

const BENCH_ROW = 88;
const BENCH_ACROSS = 5;
const BENCH_HEAD = 36;
/** Shirts smaller than this pitch gives them are too small to press. */
const NARROWEST = 300;
/** Held this long, a shirt lifts; a quicker drag still scrolls the page. A mouse has nothing to scroll, so it lifts at once. */
const LIFT = Platform.OS === "web" ? { minDistance: 6 } : { activateAfterLongPress: 160 };

export interface BenchPlayer {
  id: string;
  name: string;
  number: number | null;
  goalkeeper: boolean;
}

/** Someone who can be dragged or tapped: a position on the pitch, or a player on the bench. */
export type Held = { slot: number } | { benchPlayer: string };

interface Target {
  /** "s3" is position 3, "b0" the first on the bench. */
  key: string;
  x: number;
  y: number;
  reach: number;
}

/** What is under a point of the board: the nearest position or substitute within reach, else the bench below the pitch, else nothing. */
export function targetAt(targets: readonly Target[], benchTop: number, x: number, y: number): string {
  "worklet";
  let best = "";
  let nearest = Infinity;
  for (const target of targets) {
    const away = Math.hypot(target.x - x, target.y - y);
    if (away <= target.reach && away < nearest) {
      nearest = away;
      best = target.key;
    }
  }
  return best || (y >= benchTop ? "b" : "");
}

interface DragProps {
  children: React.ReactNode;
  itemKey: string;
  enabled: boolean;
  /** The middle of the shirt on the board. */
  x: number;
  y: number;
  at: { x: SharedValue<number>; y: SharedValue<number>; over: SharedValue<string> };
  targets: readonly Target[];
  benchTop: number;
  onLift: (key: string) => void;
  onOver: (key: string) => void;
  onDrop: (key: string, over: string) => void;
}

function Draggable({ children, itemKey, enabled, x, y, at, targets, benchTop, onLift, onOver, onDrop }: DragProps) {
  // Built before the hook: the worklets build step refuses a spread inside the hook's own object.
  const config = Object.assign({}, LIFT, {
    enabled,
    onActivate: () => {
      "worklet";
      at.x.value = x;
      at.y.value = y;
      at.over.value = itemKey;
      scheduleOnRN(onLift, itemKey);
    },
    onUpdate: (event: { translationX: number; translationY: number }) => {
      "worklet";
      at.x.value = x + event.translationX;
      at.y.value = y + event.translationY;
      const over = targetAt(targets, benchTop, at.x.value, at.y.value);
      if (over !== at.over.value) {
        at.over.value = over;
        scheduleOnRN(onOver, over);
      }
    },
    onDeactivate: (event: { canceled: boolean }) => {
      "worklet";
      // Taken away mid-drag, by a call or a second finger: nothing moves.
      scheduleOnRN(onDrop, itemKey, event.canceled ? "" : at.over.value);
    },
  });
  const pan = usePanGesture(config);
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false}>{children}</View>
    </GestureDetector>
  );
}

interface LineupBoardProps {
  look: LineupLook;
  players: PitchPlayer[];
  bench: BenchPlayer[];
  chosen: Held | null;
  onTap: (held: Held) => void;
  onMove: (from: Held, to: Drop) => void;
  /** True while a shirt is in the air, so the page under it can hold still. */
  onDragging: (dragging: boolean) => void;
  /** The most room there is for the pitch from top to bottom, so that the whole of it can be seen at once. */
  tallest?: number;
}

/** The team being picked: the pitch with its bench below. Hold a shirt and drag it, or tap one and then where it goes. */
export function LineupBoard({ look, players, bench, chosen, onTap, onMove, onDragging, tallest = Infinity }: LineupBoardProps) {
  const c = useThemeColors();
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [over, setOver] = useState("");
  const droppedAt = useRef(0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const under = useSharedValue("");

  const width = Math.min(measured ?? window.width, WIDEST, Math.max(NARROWEST, (tallest * PITCH_WIDTH) / PITCH_HEIGHT));
  const scale = width / PITCH_WIDTH;
  const { width: shirt, spots } = layoutPitch(players, look.gameFormat);
  const shirtHigh = shirt * 1.2 * scale;
  const pitchHigh = PITCH_HEIGHT * scale;
  const cell = width / BENCH_ACROSS;
  const rows = Math.max(1, Math.ceil(bench.length / BENCH_ACROSS));
  const benchAt = (index: number) => ({ left: (index % BENCH_ACROSS) * cell, top: pitchHigh + BENCH_HEAD + Math.floor(index / BENCH_ACROSS) * BENCH_ROW });
  const BENCH_SHIRT = 46;

  const targets: Target[] = [
    ...spots.map((spot, index) => ({ key: `s${index}`, x: spot.x * scale, y: spot.top * scale + shirtHigh / 2, reach: ((shirt + CAPTION_HEIGHT) * scale) / 1.6 })),
    ...bench.map((_, index) => ({ key: `b${index}`, x: benchAt(index).left + cell / 2, y: benchAt(index).top + 28, reach: 36 })),
  ];
  const heldOf = (key: string): Held | null => {
    const index = Number(key.slice(1));
    if (key.startsWith("s")) return { slot: index };
    const player = bench[index];
    return player ? { benchPlayer: player.id } : null;
  };

  const lift = (key: string) => {
    tick();
    setLifted(key);
    setOver(key);
    onDragging(true);
  };
  const pass = (key: string) => {
    if (key) tick();
    setOver(key);
  };
  const drop = (key: string, onto: string) => {
    droppedAt.current = Date.now();
    setLifted(null);
    setOver("");
    onDragging(false);
    const from = heldOf(key);
    if (!from || !onto || onto === key) return;
    tick();
    onMove(from, onto === "b" ? "bench" : (heldOf(onto) ?? "bench"));
  };
  // Letting go of a drag also ends a press on some phones; that is not a tap.
  const tap = (held: Held) => {
    if (Date.now() - droppedAt.current > 250) onTap(held);
  };

  const drag = (key: string, enabled: boolean) => {
    const target = targets.find((one) => one.key === key)!;
    return { itemKey: key, enabled, x: target.x, y: target.y, at: { x, y, over: under }, targets, benchTop: pitchHigh, onLift: lift, onOver: pass, onDrop: drop };
  };
  const floating = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 1.15 }] }));

  const liftedSpot = lifted?.startsWith("s") ? players[Number(lifted.slice(1))] : undefined;
  const liftedBench = lifted?.startsWith("b") ? bench[Number(lifted.slice(1))] : undefined;
  const flying = liftedSpot?.player
    ? { number: liftedSpot.player.number, keeper: isKeeper(liftedSpot.position), wide: shirt * scale }
    : liftedBench
      ? { number: liftedBench.number, keeper: liftedBench.goalkeeper, wide: Math.max(BENCH_SHIRT, shirt * scale) }
      : null;
  const target = lifted && over && over !== lifted ? over : "";
  const benchLit = target === "b";

  return (
    <View onLayout={(event) => setMeasured(event.nativeEvent.layout.width)} style={{ marginHorizontal: -space.margin, alignItems: "center" }}>
      <View style={{ width, height: pitchHigh + BENCH_HEAD + rows * BENCH_ROW }}>
        <View style={{ position: "absolute", left: 0, top: 0, width, height: pitchHigh }}>
          <Grass />
          <Boards name={look.teamName} scale={scale} />
        </View>
        <View
          style={{
            position: "absolute",
            left: 0,
            top: pitchHigh,
            width,
            height: BENCH_HEAD + rows * BENCH_ROW,
            backgroundColor: benchLit ? `${c.primary}33` : c.card,
            borderBottomLeftRadius: 12,
            borderBottomRightRadius: 12,
          }}
        >
          <View className="flex-row items-center justify-between px-margin" style={{ height: BENCH_HEAD }}>
            <Text maxFontSizeMultiplier={1.3} className="font-display-semi text-[15px] leading-[20px] text-foreground">
              BENCH · {bench.length}
            </Text>
            <Text maxFontSizeMultiplier={1.3} className="text-[13px] leading-[16px] text-muted-foreground">
              Hold and drag to swap
            </Text>
          </View>
          {bench.length === 0 ? <Text className="px-margin text-[15px] leading-[20px] text-muted-foreground">Nobody yet. Tap a player in the squad below.</Text> : null}
        </View>

        {players.map((spot, index) => {
          const at = spots[index]!;
          const wide = spotWidth(at, shirt);
          const key = `s${index}`;
          const on = (chosen !== null && "slot" in chosen && chosen.slot === index) || target === key;
          return (
            <View key={spot.key} style={{ position: "absolute", left: (at.x - wide / 2) * scale, top: at.top * scale, width: wide * scale, opacity: lifted === key ? 0.3 : 1 }}>
              <Draggable {...drag(key, spot.player !== null)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${spot.position}, ${spot.player ? `${spot.player.name}${spot.player.captain ? ", captain" : ""}` : "empty"}`}
                  accessibilityHint={spot.player ? "Tap, then tap who or where to swap with" : "Tap, then tap who plays here"}
                  onPress={() => tap({ slot: index })}
                  style={{ alignItems: "center" }}
                >
                  <PitchSpot spot={spot} at={at} shirt={shirt} scale={scale} look={look} on={on} />
                </Pressable>
              </Draggable>
            </View>
          );
        })}

        {bench.map((player, index) => {
          const key = `b${index}`;
          const on = (chosen !== null && "benchPlayer" in chosen && chosen.benchPlayer === player.id) || target === key;
          return (
            <View key={player.id} style={{ position: "absolute", ...benchAt(index), width: cell, opacity: lifted === key ? 0.3 : 1 }}>
              <Draggable {...drag(key, true)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${player.name}, on the bench`}
                  accessibilityHint="Tap, then tap a position to bring them on"
                  onPress={() => tap({ benchPlayer: player.id })}
                  style={{ alignItems: "center", height: BENCH_ROW }}
                >
                  <Shirt design={player.goalkeeper ? look.keeperKit : look.kit} width={BENCH_SHIRT} number={player.number} />
                  <View style={on ? { backgroundColor: c.primary, borderRadius: 6, paddingHorizontal: 6 } : { paddingHorizontal: 2 }}>
                    <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", color: on ? c.primaryForeground : c.foreground }}>
                      {player.name}
                    </Text>
                  </View>
                </Pressable>
              </Draggable>
            </View>
          );
        })}

        {flying ? (
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, zIndex: 10 }, floating]}>
            <View style={{ marginLeft: -flying.wide / 2, marginTop: -flying.wide * 0.6 }}>
              <Shirt design={flying.keeper ? look.keeperKit : look.kit} width={flying.wide} number={flying.number} />
            </View>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}
