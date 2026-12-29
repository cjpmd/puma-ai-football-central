import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { Easing, ReduceMotion, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { KICK_OFF, KickOff } from "@/components/opening/KickOff";
import { LIGHTS_ON, LightsOn } from "@/components/opening/LightsOn";
import { TOP_CORNER, TopCorner } from "@/components/opening/TopCorner";
import { storedDay } from "@/lib/academy";
import { useClub } from "@/lib/club";
import { impact } from "@/lib/haptics";
import { useReduceMotion } from "@/lib/motion";
import { beenAway, type HungShirt, nextOpening, type Opening, shirtToHang } from "@/lib/opening";
import { onSkipOpening, recall, remember, useOpeningReady } from "@/lib/opening-memory";

const TIMES = { kickoff: KICK_OFF, lights: LIGHTS_ON, corner: TOP_CORNER } as const;
const FADE = 220;
/** The longest to wait for what the phone saved about the person, before greeting them without it. */
const PATIENCE = 300;

interface Chosen {
  opening: Opening;
  shirt: HungShirt | null;
}

/**
 * Greets someone who signs in or comes back after a good while away, over the screen loading behind. Three openings take
 * turns, and match day is for the shirt. A tap skips it, and pressing an alert goes straight to its event.
 */
export function Splash() {
  const { signedIn, sessionLoading } = useClub();
  const ready = useOpeningReady();
  const [showing, setShowing] = useState(false);
  const was = useRef<boolean | null>(null);

  // Before anything is painted, so the screen behind never shows first.
  useLayoutEffect(() => {
    if (sessionLoading || !ready) return;
    const before = was.current;
    was.current = signedIn;
    if (!signedIn) return setShowing(false);
    if (before === false || (before === null && beenAway(recall().usedAt, Date.now()))) setShowing(true);
    remember({ usedAt: Date.now() });
  }, [signedIn, sessionLoading, ready]);

  useEffect(() => {
    if (!signedIn) return;
    // The minute counts as well as the leaving: a phone can stop an app without telling it.
    const using = setInterval(() => AppState.currentState === "active" && remember({ usedAt: Date.now() }), 60_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && beenAway(recall().usedAt, Date.now())) setShowing(true);
      if (state !== "inactive") remember({ usedAt: Date.now() });
    });
    return () => {
      clearInterval(using);
      sub.remove();
    };
  }, [signedIn]);
  useEffect(() => onSkipOpening(() => setShowing(false)), []);

  return showing && signedIn ? <Greeting onDone={() => setShowing(false)} /> : null;
}

function Greeting({ onDone }: { onDone: () => void }) {
  const { me, team, everyone } = useClub();
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const wait = setTimeout(() => setWaited(true), PATIENCE);
    return () => clearTimeout(wait);
  }, []);
  // Chosen once: what loads later doesn't change the greeting half way through.
  useEffect(() => {
    if (chosen || (!me && !waited)) return;
    const { last, turn } = recall();
    const { shirt, playing } = shirtToHang(me, everyone, storedDay(new Date()), turn, team?.id ?? null);
    const opening = nextOpening(last, shirt, playing);
    remember({ last: opening, ...(opening === "lights" ? { turn: turn + 1 } : {}) });
    setChosen({ opening, shirt });
  }, [chosen, me, team, everyone, waited]);

  if (!chosen) return <View style={[StyleSheet.absoluteFill, { zIndex: 100, backgroundColor: "#0b0614" }]} />;
  return <Playing {...chosen} name={me && !me.name.includes("@") ? (me.name.trim().split(/\s+/)[0] ?? null) : null} onDone={onDone} />;
}

function Playing({ opening, shirt, name, onDone }: Chosen & { name: string | null; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const still = useReduceMotion();
  const { length, still: pose, knocks } = TIMES[opening];
  const t = useSharedValue(still ? pose : 0);
  const cover = useSharedValue(1);
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  const leave = () => {
    cover.value = withTiming(0, { duration: FADE, reduceMotion: ReduceMotion.Never }, (finished) => {
      "worklet";
      if (finished) scheduleOnRN(finish);
    });
  };
  useEffect(() => {
    // One picture, held long enough to read, where someone has asked for less movement.
    if (still) {
      const wait = setTimeout(leave, 900);
      return () => clearTimeout(wait);
    }
    t.value = withTiming(length, { duration: length * 1000, easing: Easing.linear }, (finished) => {
      "worklet";
      if (finished) scheduleOnRN(finish);
    });
    // Whatever happens to the animation, nobody is left behind it.
    const stuck = setTimeout(finish, length * 1000 + 1500);
    return () => clearTimeout(stuck);
    // Played once, from the state it opened in.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Felt as it is seen: the watch reaching twelve and the kick, each floodlight, the shot and the net.
  useAnimatedReaction(
    () => knocks.filter((at) => t.value >= at).length,
    (now, before) => {
      if (before !== null && now > before && !still) scheduleOnRN(impact);
    },
  );
  const fade = useAnimatedStyle(() => ({ opacity: cover.value }));

  const said = opening === "lights" && shirt ? `${shirt.name} ${shirt.number ?? ""}`.trim() : name;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 100 }, fade]}>
      <Pressable accessibilityRole="button" accessibilityLabel={said ? `Welcome, ${said}` : "Welcome"} accessibilityHint="Goes straight to the app" onPress={leave} style={{ flex: 1 }}>
        {opening === "lights" && shirt ? (
          <LightsOn t={t} width={width} height={height} shirt={shirt} />
        ) : opening === "corner" ? (
          <TopCorner t={t} width={width} height={height} name={name} />
        ) : (
          <KickOff t={t} width={width} height={height} name={name} />
        )}
      </Pressable>
    </Animated.View>
  );
}
