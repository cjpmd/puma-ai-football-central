import { Text, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";

import { fonts } from "@/lib/theme";

import { seg, snap } from "./clock";

/** One line of type that rises into place from behind its own baseline. */
function Line({ t, at, size, colour, children }: { t: SharedValue<number>; at: number; size: number; colour: string; children: string }) {
  const height = Math.round(size * 1.16);
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: height * (1 - snap(seg(t.value, at, at + 0.32))) }] }));
  return (
    <View style={{ height, overflow: "hidden" }}>
      <Animated.View style={up}>
        <Text numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false} style={{ fontFamily: fonts.display, fontSize: size, lineHeight: height, color: colour, textAlign: "center" }}>
          {children}
        </Text>
      </Animated.View>
    </View>
  );
}

/** "WELCOME" and the person's name; the one word on its own until the name is known. */
export function Words({ t, at, name, tint = "#e6daf8" }: { t: SharedValue<number>; at: number; name: string | null; tint?: string }) {
  return name ? (
    <View style={{ paddingHorizontal: 24 }}>
      <Line t={t} at={at} size={30} colour={tint}>
        WELCOME
      </Line>
      <Line t={t} at={at + 0.06} size={88} colour="#ffffff">
        {name.toUpperCase()}
      </Line>
    </View>
  ) : (
    <Line t={t} at={at} size={72} colour="#ffffff">
      WELCOME
    </Line>
  );
}
