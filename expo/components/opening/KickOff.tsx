import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { type SharedValue, useAnimatedStyle, useDerivedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as Metal, Rect, Stop } from "react-native-svg";

import { Ball } from "./Ball";
import { io, mix, type OpeningProps, out, seg } from "./clock";
import { Shadow } from "./Shadow";
import { Words } from "./Words";

/** When the watch reaches twelve, when the ball is struck, and when Home is all there is. */
export const KICK_OFF = { length: 1.8, still: 1.1, knocks: [0.34, 1.16] } as const;

const WATCH = 72;
const CIRCLE = 106;
const BAND = 56;
const BALL = 76;

// A pitch mown in rings about its centre circle, darker away from the lights.
const TURF = ["#23864b", "#1d7341", "#217c46", "#1a673a", "#1b6b3d", "#155733", "#175a35", "#114829", "#134b2c", "#0f3f25", "#113f27", "#0d351f"] as const;

function Band({ index, t, reach }: { index: number; t: SharedValue<number>; reach: number }) {
  const outer = CIRCLE - 1 + (index + 1) * BAND;
  // They light up outwards, one after another.
  const lit = useAnimatedStyle(() => ({ opacity: seg(t.value, 0.42 + index * 0.028, 0.54 + index * 0.028) }));
  return (
    <Animated.View
      style={[
        { position: "absolute", left: reach - outer, top: reach - outer, width: outer * 2, height: outer * 2, borderRadius: outer, borderWidth: BAND + 1, borderColor: TURF[Math.min(index + 1, TURF.length - 1)] },
        lit,
      ]}
    />
  );
}

/** The app's own stopwatch reaches twelve and becomes the centre circle; the ball is struck, and the circle opens onto Home. */
export function KickOff({ t, width, height, name }: OpeningProps) {
  const x = width / 2;
  const y = height * 0.474;
  const far = Math.hypot(x, Math.max(y, height - y));
  const bands = Math.ceil((far - CIRCLE) / BAND) + 1;
  const reach = CIRCLE + bands * BAND + 1;
  const middle = { position: "absolute", left: x - reach, top: y - reach, width: reach * 2, height: reach * 2 } as const;

  const night = useAnimatedStyle(() => ({ opacity: t.value < 1.1 ? 1 : 0 }));
  const opens = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (far / CIRCLE) * seg(t.value, 1.2, 1.72) ** 3 }] }));
  const spot = useAnimatedStyle(() => ({ opacity: seg(t.value, 0.4, 0.5) * (1 - seg(t.value, 1.19, 1.27)) }));
  const chalk = useAnimatedStyle(() => ({ opacity: seg(t.value, 0.42, 0.62), transform: [{ scale: mix(WATCH / CIRCLE, 1, out(seg(t.value, 0.42, 0.78))) }] }));
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: out(seg(t.value, 0.52, 0.86)) }] }));

  const rim = useAnimatedStyle(() => ({ opacity: 1 - seg(t.value, 0.44, 0.62), transform: [{ scale: mix(1, CIRCLE / WATCH, out(seg(t.value, 0.42, 0.78))) }] }));
  const crown = useAnimatedStyle(() => {
    const pressed = seg(t.value, 0.3, 0.36) - out(seg(t.value, 0.36, 0.46));
    const gone = out(seg(t.value, 0.42, 0.6));
    return { opacity: 1 - gone, transform: [{ translateY: pressed * 7 - gone * 46 }] };
  });
  // From where it points on the app's icon, round to twelve.
  const hand = useAnimatedStyle(() => ({
    opacity: t.value < 0.52 ? 1 : 0,
    transform: [{ rotate: `${mix(50, 360, io(seg(t.value, 0.02, 0.34)))}deg` }, { scaleY: 1 - out(seg(t.value, 0.4, 0.54)) * 0.98 }],
  }));
  const click = useAnimatedStyle(() => {
    const k = out(seg(t.value, 0.34, 0.8));
    return { opacity: t.value < 0.34 ? 0 : (1 - k) * 0.7, transform: [{ scale: mix(0.36, 1, k) }] };
  });
  const hub = useAnimatedStyle(() => ({ opacity: t.value < 0.46 ? 1 : 0 }));

  const rx = useDerivedValue(() => 0.3 + seg(t.value, 1.14, 1.5) ** 1.5 * 13);
  const ry = useDerivedValue(() => 0.25);
  const ball = useAnimatedStyle(() => {
    const away = seg(t.value, 1.14, 1.5) ** 1.5;
    return {
      opacity: t.value < 0.44 ? 0 : 1,
      transform: [{ translateX: Math.sin(away * 2.4) * 34 }, { translateY: -away * (y + BALL) }, { scale: (mix(15, 38, out(seg(t.value, 0.44, 0.66))) / BALL) * (1 + away * 0.9) }],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: 0.34 * seg(t.value, 0.46, 0.66) * (1 - seg(t.value, 1.14, 1.24)) }));
  const words = useAnimatedStyle(() => {
    const k = seg(t.value, 1.24, 1.4);
    return { opacity: 1 - k, transform: [{ translateY: k * 40 }] };
  });

  const side = reach - CIRCLE;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Animated.View style={[StyleSheet.absoluteFill, night]}>
        <LinearGradient colors={["#0b0614", "#2c1849"]} style={StyleSheet.absoluteFill} />
      </Animated.View>

      <Animated.View style={[middle, opens]}>
        {Array.from({ length: bands }, (_, index) => (
          <Band key={index} index={index} t={t} reach={reach} />
        ))}
        <Animated.View style={[{ position: "absolute", left: side, top: side, width: CIRCLE * 2, height: CIRCLE * 2, borderRadius: CIRCLE, backgroundColor: TURF[0] }, spot]} />
        <Animated.View style={[{ position: "absolute", left: 0, top: reach - 1.75, width: side, height: 3.5, backgroundColor: "#ffffffe0", transformOrigin: "right" }, line]} />
        <Animated.View style={[{ position: "absolute", right: 0, top: reach - 1.75, width: side, height: 3.5, backgroundColor: "#ffffffe0", transformOrigin: "left" }, line]} />
        <Animated.View style={[{ position: "absolute", left: side - 1.75, top: side - 1.75, width: CIRCLE * 2 + 3.5, height: CIRCLE * 2 + 3.5, borderRadius: CIRCLE + 2, borderWidth: 3.5, borderColor: "#ffffff" }, chalk]} />
      </Animated.View>

      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: y + height * 0.2 }, words]}>
        <Words t={t} at={0.72} name={name} />
      </Animated.View>

      <Animated.View style={[{ position: "absolute", left: x - 210, top: y - 210, width: 420, height: 420, borderRadius: 210, borderWidth: 4, borderColor: "#d9c2f6" }, click]} />
      <Animated.View style={[{ position: "absolute", left: x - 80, top: y - 80 }, rim]}>
        <Svg width={160} height={160} viewBox="-80 -80 160 160">
          <Defs>
            <Metal id="rim" x1="0" y1="0" x2="1" y2="1">
              <Stop offset={0} stopColor="#d9c2f6" />
              <Stop offset={1} stopColor="#8b5bd1" />
            </Metal>
          </Defs>
          <Circle r={WATCH} fill="none" stroke="url(#rim)" strokeWidth={11.5} />
          <Rect x={-2.2} y={-62} width={4.4} height={11} rx={2} fill="#c3a4ee" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: x - 14, top: y - 112 }, crown]}>
        <Svg width={28} height={28} viewBox="0 0 28 28">
          <Rect x={2.5} y={11} width={23} height={14} rx={4} fill="#b892ea" />
          <Rect x={7} y={2} width={14} height={13} rx={3} fill="#cbabf1" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: x - 3.2, top: y - 54, width: 6.4, height: 54, borderRadius: 3.2, backgroundColor: "#ffffff", transformOrigin: "bottom" }, hand]} />
      <Animated.View style={[{ position: "absolute", left: x - 7.5, top: y - 7.5, width: 15, height: 15, borderRadius: 7.5, backgroundColor: "#ffffff" }, hub]} />
      <Animated.View style={[{ position: "absolute", left: x - 13, top: y + 8 }, shade]}>
        <Shadow width={36} height={17} colour="#05020b" />
      </Animated.View>
      <Animated.View style={[{ position: "absolute", left: x - BALL / 2, top: y - BALL / 2 }, ball]}>
        <Ball size={BALL} rx={rx} ry={ry} />
      </Animated.View>
    </View>
  );
}
