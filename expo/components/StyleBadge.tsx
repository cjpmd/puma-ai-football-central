import { Image } from "expo-image";
import { Text, View } from "react-native";

import { hasMark, PlayStyleMark } from "@/components/PlayStyleMark";

/** A play style's badge: the mark the app draws for its own styles, else the picture or emoji its admin set. */
export function StyleBadge({ value, emoji, imageUrl, size = 28 }: { value?: string; emoji: string | null; imageUrl: string | null; size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {value && hasMark(value) ? (
        <PlayStyleMark value={value} size={size} />
      ) : imageUrl ? (
        <Image source={{ uri: imageUrl }} style={{ width: size, height: size }} contentFit="contain" />
      ) : (
        <Text style={{ fontSize: size * 0.75, lineHeight: size }}>{emoji ?? ""}</Text>
      )}
    </View>
  );
}

export const PLAY_STYLE_GROUPS = [
  { value: "attacker", label: "Attackers", short: "Attack" },
  { value: "midfielder", label: "Midfielders", short: "Midfield" },
  { value: "defender", label: "Defenders", short: "Defence" },
  { value: "goalkeeper", label: "Goalkeepers", short: "Keeper" },
] as const;
export type PlayStyleGroup = (typeof PLAY_STYLE_GROUPS)[number]["value"];
