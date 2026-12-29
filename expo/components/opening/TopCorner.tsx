import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useAnimatedProps, useAnimatedStyle, useDerivedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { Ball } from "./Ball";
import { DRAWN, mix, type OpeningProps, out, seg } from "./clock";
import { Shadow } from "./Shadow";
import { Words } from "./Words";

const HIT = 0.62;
export const TOP_CORNER = { length: 1.98, still: 1.05, knocks: [0.12, HIT] } as const;

// The goal, and where the ball meets the net, on the drawn screen.
const LEFT = 13;
const RIGHT = 377;
const BAR = 330;
const GROUND = 640;
const AT = { x: 318, y: 394 } as const;
// Few enough meshes for a slow phone to redraw sixty times a second.
const DOWN = 18;
const ACROSS = 14;
const BALL = 112;

const Net = Animated.createAnimatedComponent(Path);

// Phones held up in the crowd: the same places every time.
const CROWD = [0, 1].map((half) =>
  Array.from({ length: 85 }, (_, i) => {
    const spread = (n: number) => n - Math.floor(n);
    const seed = i * 2 + half + 1;
    return `M${(spread(Math.sin(seed * 127.1) * 43758.5) * 390).toFixed(1)} ${(90 + spread(Math.sin(seed * 311.7) * 24634.6) * 215).toFixed(1)}h0.1`;
  }).join(""),
);

/** The net as one line: pushed away from the ball, then swinging back until it hangs still. */
function net(t: number, sx: number, sy: number): string {
  "worklet";
  const s = t - HIT;
  const push = s < 0 ? 0 : s < 0.09 ? out(s / 0.09) : Math.exp(-(s - 0.09) * 3.2) * Math.cos((s - 0.09) * 13);
  const rows: string[] = [];
  const spots: string[][] = [];
  for (let j = 0; j <= ACROSS; j++) {
    const v = j / ACROSS;
    const row: string[] = [];
    for (let i = 0; i <= DOWN; i++) {
      const u = i / DOWN;
      let x = LEFT + (RIGHT - LEFT) * u;
      let y = BAR + (GROUND - BAR) * v + (Math.sin(Math.PI * u) * 0.6 + 0.4) * v * 5;
      if (s > 0) {
        const dx = x - AT.x;
        const dy = y - AT.y;
        const d = Math.hypot(dx, dy);
        // Tied to the posts, the bar and the ground.
        const free = Math.min(1, u * 9, (1 - u) * 9, v * 9);
        const here = push * Math.exp(-(d * d) / 9800) * free;
        const ripple = Math.sin(d * 0.055 - s * 24) * Math.exp(-s * 4) * Math.min(1, s * 9) * 5 * free;
        x += here * 20 - (dx / (d + 1)) * here * 4 + ripple * 0.5;
        y += (dy / (d + 1)) * here * 16 - here * 24 + ripple;
      }
      row.push(`${(x * sx).toFixed(1)} ${(y * sy).toFixed(1)}`);
    }
    spots.push(row);
    rows.push(`M${row.join("L")}`);
  }
  for (let i = 0; i <= DOWN; i++) {
    const column: string[] = [];
    for (let j = 0; j <= ACROSS; j++) column.push(spots[j]![i]!);
    rows.push(`M${column.join("L")}`);
  }
  return rows.join("");
}

/** A shot curls into the top corner, the net bulges, and the way into the app is through the goal. */
export function TopCorner({ t, width, height, name }: OpeningProps) {
  const sx = width / DRAWN.width;
  const sy = height / DRAWN.height;
  const goes = (at: number) => {
    "worklet";
    return seg(at, 1.42, 1.92) ** 2.2;
  };
  // Hanging still, the net isn't worked out again.
  const moving = useDerivedValue(() => (t.value < HIT ? HIT : Math.min(t.value, 1.7)));
  const mesh = useAnimatedProps(() => ({ d: net(moving.value, sx, sy) }));

  const scene = useAnimatedStyle(() => {
    const k = goes(t.value);
    const s = t.value - HIT;
    const shake = s > 0 ? Math.exp(-s * 11) * 7 : 0;
    return { opacity: 1 - seg(k, 0.62, 1), transform: [{ translateX: Math.sin(t.value * 95) * shake }, { translateY: Math.cos(t.value * 80) * shake * 0.6 }, { scale: 1 + k * 5 }] };
  });
  const mouth = useAnimatedStyle(() => ({ opacity: 1 - seg(goes(t.value), 0, 0.5) }));
  const fades = useAnimatedStyle(() => ({ opacity: 1 - seg(goes(t.value), 0.1, 0.7) }));
  const cheer = useAnimatedStyle(() => ({ opacity: 0.25 + (t.value > HIT ? Math.exp((HIT - t.value) * 2.4) * 0.75 : 0) }));
  const words = useAnimatedStyle(() => ({ opacity: 1 - seg(goes(t.value), 0, 0.35) }));

  const flight = useDerivedValue(() => 1 - (1 - seg(t.value, 0.12, HIT)) ** 1.7);
  const fall = useDerivedValue(() => seg(t.value, HIT + 0.12, HIT + 0.54));
  const rx = useDerivedValue(() => -(flight.value * 11 + fall.value * 4));
  const ry = useDerivedValue(() => flight.value * 6);
  const ball = useAnimatedStyle(() => {
    const f = flight.value;
    const s = t.value - HIT;
    let x: number;
    let y: number;
    let size: number;
    if (s < 0) {
      // Out to the right, then back in under the bar.
      x = (1 - f) ** 2 * 195 + 2 * f * (1 - f) * 372 + f * f * (AT.x + 8);
      y = (1 - f) ** 2 * 762 + 2 * f * (1 - f) * 600 + f * f * (AT.y - 18);
      size = mix(56, 20, f) * (1 - 0.1 * Math.sin(seg(t.value, 0, 0.12) * Math.PI));
    } else {
      const push = s < 0.09 ? out(s / 0.09) : Math.exp(-(s - 0.09) * 3.2) * Math.cos((s - 0.09) * 13);
      x = AT.x + 8 + push * 14 - fall.value * 22;
      y = Math.min(AT.y - 18 - push * 30 + fall.value ** 2 * 250, GROUND - 22);
      size = 20 - seg(s, 0, 0.2) * 1.5;
    }
    return { opacity: 1 - seg(goes(t.value), 0, 0.4), transform: [{ translateX: x * sx - BALL / 2 }, { translateY: y * sy - BALL / 2 }, { scale: (size * 2 * Math.min(sx, sy)) / BALL }] };
  });
  const shade = useAnimatedStyle(() => {
    const f = flight.value;
    return { opacity: t.value > HIT ? 0 : 0.45 * (1 - f) + 0.08, transform: [{ translateX: (mix(195, 300, f) - 50) * sx }, { translateY: (822 - f * 160 - 12) * sy }, { scale: mix(1, 0.32, f) }] };
  });

  const bar = { position: "absolute", backgroundColor: "#ffffff", borderRadius: 5.5 } as const;
  const mouthBox = { position: "absolute", left: LEFT * sx, top: BAR * sy, width: (RIGHT - LEFT) * sx, height: (GROUND - BAR) * sy } as const;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [width / 2, 440 * sy, 0] }, scene]}>
        {/* Everything but the goal's mouth, so Home shows through the net as it comes nearer. */}
        <LinearGradient colors={["#0b0614", "#22133a"]} style={{ position: "absolute", left: -12, right: -12, top: -12, height: BAR * sy + 12 }} />
        <LinearGradient colors={["#22133a", "#372058"]} style={{ position: "absolute", left: -12, width: LEFT * sx + 12, top: BAR * sy, height: (GROUND - BAR) * sy }} />
        <LinearGradient colors={["#22133a", "#372058"]} style={{ position: "absolute", right: -12, width: (DRAWN.width - RIGHT) * sx + 12, top: BAR * sy, height: (GROUND - BAR) * sy }} />
        <Animated.View style={[mouthBox, mouth]}>
          <LinearGradient colors={["#22133a", "#372058"]} style={{ flex: 1 }} />
        </Animated.View>
        {CROWD.map((lights, half) => (
          <Animated.View key={half} style={[{ position: "absolute", left: 0, top: 0 }, half === 0 ? cheer : { opacity: 0.3 }]}>
            <Svg width={width} height={BAR * sy} viewBox={`0 0 ${DRAWN.width} ${BAR}`} preserveAspectRatio="none">
              <Path d={lights} stroke="#d9c2f6" strokeWidth={half === 0 ? 3.4 : 2.4} strokeLinecap="round" />
            </Svg>
          </Animated.View>
        ))}
        <View style={{ position: "absolute", left: -12, right: -12, top: GROUND * sy, bottom: -12, backgroundColor: "#1c7040" }}>
          <View style={{ height: 11 * sy, backgroundColor: "#258a4f" }} />
          <View style={{ position: "absolute", left: 0, right: 0, top: 44 * sy, height: 55 * sy, backgroundColor: "#258a4f" }} />
          <View style={{ position: "absolute", left: 0, right: 0, top: 176 * sy, bottom: 0, backgroundColor: "#258a4f" }} />
          <LinearGradient colors={["#0b061400", "#0b0614b8"]} style={StyleSheet.absoluteFill} />
          <View style={{ height: 5, position: "absolute", left: 0, right: 0, top: 0, backgroundColor: "#ffffffc8" }} />
        </View>

        <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, fades]}>
          <Svg width={width} height={(GROUND + 12) * sy}>
            <Net animatedProps={mesh} fill="none" stroke="#e2d4fa" strokeOpacity={0.42} strokeWidth={1.2} strokeLinejoin="round" />
          </Svg>
        </Animated.View>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, shade]}>
          <Shadow width={100 * sx} height={24 * sy} colour="#05020b" />
        </Animated.View>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, ball]}>
          <Ball size={BALL} rx={rx} ry={ry} />
        </Animated.View>

        <View style={[bar, { left: LEFT * sx - 5.5, top: BAR * sy - 5.5, width: 11, height: (GROUND - BAR) * sy + 7, borderRightWidth: 2.5, borderRightColor: "#c9b8e4" }]} />
        <View style={[bar, { left: RIGHT * sx - 5.5, top: BAR * sy - 5.5, width: 11, height: (GROUND - BAR) * sy + 7, borderLeftWidth: 2.5, borderLeftColor: "#c9b8e4" }]} />
        <View style={[bar, { left: LEFT * sx - 5.5, top: BAR * sy - 5.5, width: (RIGHT - LEFT) * sx + 11, height: 11 }]} />
        <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 462 * sy }, words]}>
          <Words t={t} at={HIT + 0.04} name={name} tint="#e2d4fa" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
