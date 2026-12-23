import { useEffect, useLayoutEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, G, Line, LinearGradient as Metal, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

import { useClub } from "@/lib/club";
import { useReduceMotion } from "@/lib/motion";

const Ring = Animated.createAnimatedComponent(Circle);
const Hand = Animated.createAnimatedComponent(Line);
const AROUND = 2 * Math.PI * 76;
/** From the first frame to the last: long enough to see the hand reach the top, short enough not to wait for. */
const SHOWN = 1250;
const FADE = 250;

// Once each time the app is opened, or someone signs in.
let shownFor: string | null = null;

/** The stopwatch that greets someone as the app opens, over the screen loading behind it. A tap skips it. */
export function Splash() {
  const { signedIn, sessionLoading, me } = useClub();
  const key = signedIn ? "in" : null;
  const [showing, setShowing] = useState(false);
  // Before anything is painted, so the screen behind never shows first.
  useLayoutEffect(() => {
    if (sessionLoading) return;
    if (key && shownFor !== key) setShowing(true);
    shownFor = key;
  }, [key, sessionLoading]);
  if (!showing || !signedIn) return null;
  return <Greeting name={me && !me.name.includes("@") ? me.name.split(" ")[0]! : null} onDone={() => setShowing(false)} />;
}

function Greeting({ name, onDone }: { name: string | null; onDone: () => void }) {
  const still = useReduceMotion();
  const ring = useSharedValue(still ? 1 : 0);
  const hand = useSharedValue(still ? 1 : 0);
  const words = useSharedValue(still ? 1 : 0);
  const ground = useSharedValue(1);

  const leave = () => {
    ground.value = withTiming(0, { duration: FADE }, (finished) => {
      "worklet";
      if (finished) scheduleOnRN(onDone);
    });
  };
  useEffect(() => {
    if (!still) {
      ring.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.quad) });
      hand.value = withDelay(250, withTiming(1, { duration: 650, easing: Easing.inOut(Easing.cubic) }));
      words.value = withDelay(350, withTiming(1, { duration: 300 }));
    }
    // A clock of its own: with Reduce Motion on, an animation's delay is skipped along with its movement.
    const wait = setTimeout(leave, still ? 700 : SHOWN);
    return () => {
      clearTimeout(wait);
      cancelAnimation(ground);
    };
    // Played once, from the state it opened in.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drawn = useAnimatedProps(() => ({ strokeDashoffset: AROUND * (1 - ring.value) }));
  // The hand sweeps the last quarter, from nine o'clock to twelve.
  const swept = useAnimatedProps(() => {
    const angle = Math.PI * (1 - hand.value * 0.5);
    return { x2: 110 + 60 * Math.cos(angle), y2: 124 - 60 * Math.sin(angle) };
  });
  const said = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: 12 * (1 - words.value) }] }));
  const fade = useAnimatedStyle(() => ({ opacity: ground.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 100 }, fade]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name ? `Welcome, ${name}` : "Welcome"}
        accessibilityHint="Goes straight to the app"
        onPress={leave}
        style={{ flex: 1 }}
      >
        <LinearGradient colors={["#0b0614", "#3b2160"]} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Svg width={160} height={160} viewBox="0 0 220 220">
            <Defs>
              <Metal id="splash" x1="0" y1="0" x2="1" y2="1">
                <Stop offset={0} stopColor="#d9c2f6" />
                <Stop offset={1} stopColor="#8b5bd1" />
              </Metal>
            </Defs>
            <G fill="url(#splash)">
              <Rect x={98} y={20} width={24} height={14} rx={4} />
              <Rect x={103} y={10} width={14} height={12} rx={2} />
              <Rect x={108} y={58} width={4} height={12} rx={1.5} />
              <Rect x={164} y={122} width={12} height={4} rx={1.5} />
              <Rect x={108} y={178} width={4} height={12} rx={1.5} />
              <Rect x={44} y={122} width={12} height={4} rx={1.5} />
            </G>
            <Ring cx={110} cy={124} r={76} stroke="url(#splash)" strokeWidth={12} fill="none" strokeDasharray={AROUND} animatedProps={drawn} />
            <Hand x1={110} y1={124} stroke="#ffffff" strokeWidth={6} strokeLinecap="round" animatedProps={swept} />
            <Circle cx={110} cy={124} r={8} fill="#ffffff" />
          </Svg>
          <Animated.View style={[{ marginTop: 32, minHeight: 44 }, said]}>
            <Text className="text-center font-display text-[34px] leading-[40px] text-foreground">{name ? `WELCOME, ${name.toUpperCase()}` : "WELCOME"}</Text>
          </Animated.View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}
