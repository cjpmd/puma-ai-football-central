import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient as Shade, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { Shirt } from "@/components/Shirt";
import type { HungShirt } from "@/lib/opening";
import { drawShirt, MIRROR } from "@/lib/shirt";

import { DRAWN, type OpeningProps, seg } from "./clock";
import { Shadow } from "./Shadow";

export const LIGHTS_ON = { length: 2.05, still: 1.3, knocks: [0.14, 0.42] } as const;

const LEFT = 0.14;
const RIGHT = 0.42;
/** A lamp catches, dips, then holds. */
function lamp(t: number, from: number): number {
  "worklet";
  if (t < from) return 0;
  if (t < from + 0.05) return 0.75;
  if (t < from + 0.1) return 0.18;
  return Math.min(1, 0.55 + (t - from - 0.1) * 3.4);
}

const LAMPS = Array.from({ length: 12 }, (_, i) => ({ x: 74 + (i % 4) * 24, y: 57 + Math.floor(i / 4) * 23 }));

/** One bank of lamps, off, with the same bank lit and its beam laid over it. */
function Bank({ t, from, mirrored, across, down }: { t: SharedValue<number>; from: number; mirrored: boolean; across: number; down: number }) {
  const lit = useAnimatedStyle(() => ({ opacity: lamp(t.value, from) }));
  const id = mirrored ? "r" : "l";
  const place = { position: "absolute", left: 0, top: 0, width: DRAWN.width * across, height: 720 * down } as const;
  const drawing = { width: place.width, height: place.height, viewBox: `0 0 ${DRAWN.width} 720`, preserveAspectRatio: "none" } as const;
  const side = mirrored ? `translate(${DRAWN.width},0) scale(-1,1)` : undefined;
  return (
    <>
      <View style={place}>
        <Svg {...drawing}>
          <G transform={side}>
            <G transform="translate(-48,38) rotate(-11.5 110 80)">
              <Rect x={60} y={43} width={100} height={74} rx={7} fill="#1b1230" />
              <Rect x={105} y={117} width={10} height={60} fill="#150d26" />
              {LAMPS.map(({ x, y }) => (
                <Circle key={`${x}-${y}`} cx={x} cy={y} r={9} fill="#2a1f42" />
              ))}
            </G>
          </G>
        </Svg>
      </View>
      <Animated.View style={[place, lit]}>
        <Svg {...drawing}>
          <Defs>
            <Shade id={`${id}beam`} x1={62} y1={130} x2={225} y2={640} gradientUnits="userSpaceOnUse">
              <Stop offset={0} stopColor="#d6beff" stopOpacity={0.36} />
              <Stop offset={0.75} stopColor="#966edc" stopOpacity={0.08} />
              <Stop offset={1} stopColor="#966edc" stopOpacity={0} />
            </Shade>
            <RadialGradient id={`${id}glow`}>
              <Stop offset={0} stopColor="#ecdeff" stopOpacity={0.62} />
              <Stop offset={1} stopColor="#be96f5" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <G transform={side}>
            <Path d="M28 128H96L390 710H75Z" fill={`url(#${id}beam)`} />
            <G transform="translate(-48,38) rotate(-11.5 110 80)">
              {LAMPS.map(({ x, y }) => (
                <Circle key={`g${x}-${y}`} cx={x} cy={y} r={30} fill={`url(#${id}glow)`} />
              ))}
              {LAMPS.map(({ x, y }) => (
                <Circle key={`${x}-${y}`} cx={x} cy={y} r={9} fill="#ffffff" />
              ))}
            </G>
          </G>
        </Svg>
      </Animated.View>
    </>
  );
}

/** The shirt's outline in the dark, thinner towards the side a lamp has reached. */
function Dark({ shirt, width, from, to, id }: { shirt: HungShirt; width: number; from: number; to: number; id: string }) {
  const { body, sleeve } = drawShirt(shirt.design, "back");
  return (
    <Svg width={width} height={width * 1.2} viewBox="0 0 200 240">
      <Defs>
        <Shade id={id} x1={6} x2={194} y1={0} y2={0} gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor="#06030d" stopOpacity={from} />
          <Stop offset={1} stopColor="#06030d" stopOpacity={to} />
        </Shade>
      </Defs>
      <Path d={`${body}${sleeve}`} fill={`url(#${id})`} />
      {/* Turned round, its gradient turns with it: the far sleeve is as dark as that side. */}
      <Path d={sleeve} transform={MIRROR} fill="#06030d" fillOpacity={to} />
    </Svg>
  );
}

/** Two floodlights come on over the team's own shirt, and it comes forward into Home. */
export function LightsOn({ t, width, height, shirt }: Omit<OpeningProps, "name"> & { shirt: HungShirt }) {
  const across = width / DRAWN.width;
  const down = height / DRAWN.height;
  const wide = 300 * Math.min(across, down);
  const top = 292 * down - 14 * (wide / 200);
  const pivot = 440 * down;

  const goes = (at: number) => {
    "worklet";
    return seg(at, 1.5, 1.98) ** 2.4;
  };
  const scene = useAnimatedStyle(() => {
    const k = goes(t.value);
    return { opacity: 1 - seg(k, 0.45, 1), transform: [{ scale: 1 + k * 2.6 }] };
  });
  const both = useAnimatedStyle(() => ({ opacity: (lamp(t.value, LEFT) + lamp(t.value, RIGHT)) / 2 }));
  const neither = useAnimatedStyle(() => ({ opacity: 1 - lamp(t.value, LEFT) }));
  const farSide = useAnimatedStyle(() => ({ opacity: 1 - lamp(t.value, RIGHT) }));
  const hung = useAnimatedStyle(() => ({
    transform: [{ rotate: `${Math.sin(t.value * 7) * Math.exp(-t.value * 1.6) * 0.035}rad` }, { scale: 1 + 0.035 * Math.sin(seg(t.value, 0.42, 0.72) * Math.PI) }],
  }));
  const flash = useAnimatedStyle(() => {
    const k = goes(t.value);
    return { opacity: 0.5 * seg(k, 0.2, 0.7) * (1 - seg(k, 0.7, 1)) };
  });
  const over = { position: "absolute", left: 0, top: 0 } as const;

  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#07030f", transformOrigin: [width / 2, pivot, 0] }, scene]}>
        <Animated.View style={[StyleSheet.absoluteFill, both]}>
          <Svg width={width} height={height} viewBox={`0 0 ${DRAWN.width} ${DRAWN.height}`} preserveAspectRatio="none">
            <Defs>
              <RadialGradient id="haze" cx={195} cy={460} r={430} gradientUnits="userSpaceOnUse">
                <Stop offset={0} stopColor="#6842aa" stopOpacity={0.62} />
                <Stop offset={1} stopColor="#140a26" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width={DRAWN.width} height={DRAWN.height} fill="url(#haze)" />
          </Svg>
        </Animated.View>
        <Svg style={{ position: "absolute", left: 0, top: 612 * down }} width={width} height={80 * down} viewBox="0 0 390 80" preserveAspectRatio="none">
          <Path d="M0 30Q195 -10 390 30V80H0Z" fill="#160d28" />
        </Svg>
        <LinearGradient colors={["#0c2a1c", "#06130e"]} style={{ position: "absolute", left: 0, right: 0, top: 690 * down, bottom: 0 }} />
        <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 690 * down, bottom: 0 }, both]}>
          <LinearGradient colors={["#238049", "#0e3a26"]} style={{ flex: 1 }} />
        </Animated.View>
        <View style={{ position: "absolute", left: width / 2 - 120 * across, top: 709 * down }}>
          <Shadow width={240 * across} height={26 * down} colour="#00000055" />
        </View>

        <Bank t={t} from={LEFT} mirrored={false} across={across} down={down} />
        <Bank t={t} from={RIGHT} mirrored across={across} down={down} />

        <Animated.View style={[{ position: "absolute", left: (width - wide) / 2, top, width: wide, height: wide * 1.2, transformOrigin: "top" }, hung]}>
          <Svg style={{ position: "absolute", left: wide * 0.3, top: -wide * 0.06 }} width={wide * 0.4} height={wide * 0.17} viewBox="60 -12 80 34">
            <Path d="M74 19L100 4L126 19M100 4Q100 -7 106 -8" fill="none" stroke="#aa96cd" strokeWidth={2.2} strokeLinecap="round" />
          </Svg>
          <Shirt design={shirt.design} width={wide} number={shirt.number} name={shirt.name} />
          <Animated.View style={[over, farSide]}>
            <Dark shirt={shirt} width={wide} from={0} to={0.86} id="far" />
          </Animated.View>
          <Animated.View style={[over, neither]}>
            <Dark shirt={shirt} width={wide} from={0.95} to={0.95} id="all" />
          </Animated.View>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#e2d0ff" }, flash]} />
    </View>
  );
}
