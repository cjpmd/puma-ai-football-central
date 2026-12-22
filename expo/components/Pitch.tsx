import { Text, View } from "react-native";

import type { GetFixtureOutput } from "@/lib/api.gen";
import { useThemeColors } from "@/lib/theme";

export type LineupPeriod = GetFixtureOutput["lineups"][number]["periods"][number];

const TOKEN = 38;
const surname = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;

/** One period's team on the pitch, as the staff placed it: own goal at the bottom, the captain marked. */
export function Pitch({ period }: { period: LineupPeriod }) {
  const c = useThemeColors();
  const line = { borderColor: c.success, opacity: 0.35 } as const;
  return (
    <View
      accessible
      accessibilityLabel={`Starting line-up: ${period.starters.map((p) => `${p.position} ${p.name}${p.captain ? ", captain" : ""}`).join("; ")}`}
      className="overflow-hidden rounded-card bg-card"
      style={{ aspectRatio: 0.78, borderWidth: 1, borderColor: c.border }}
    >
      <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.success, opacity: 0.12 }} />
      <View pointerEvents="none" style={[line, { position: "absolute", left: 0, right: 0, top: "50%", borderTopWidth: 1 }]} />
      <View
        pointerEvents="none"
        style={[line, { position: "absolute", left: "50%", top: "50%", width: 84, height: 84, marginLeft: -42, marginTop: -42, borderRadius: 42, borderWidth: 1 }]}
      />
      <View pointerEvents="none" style={[line, { position: "absolute", left: "25%", right: "25%", top: -1, height: "13%", borderWidth: 1 }]} />
      <View pointerEvents="none" style={[line, { position: "absolute", left: "25%", right: "25%", bottom: -1, height: "13%", borderWidth: 1 }]} />
      {period.starters.map((player, index) => (
        <View
          key={`${player.name}-${index}`}
          style={{
            position: "absolute",
            left: `${Math.min(88, Math.max(12, player.x))}%`,
            top: `${Math.min(90, Math.max(8, player.y))}%`,
            width: 84,
            marginLeft: -42,
            marginTop: -TOKEN / 2 - 8,
            alignItems: "center",
          }}
        >
          <View className="items-center justify-center bg-primary" style={{ width: TOKEN, height: TOKEN, borderRadius: TOKEN / 2 }}>
            <Text className="font-display text-[20px] leading-[24px] text-primary-foreground" style={{ fontVariant: ["tabular-nums"] }}>
              {player.squadNumber ?? ""}
            </Text>
          </View>
          <Text className="mt-[2px] text-[12px] font-semibold leading-[15px] text-foreground" numberOfLines={1}>
            {surname(player.name)}
            {player.captain ? " (C)" : ""}
          </Text>
          <Text className="text-[11px] leading-[13px] text-muted-foreground" numberOfLines={1}>
            {player.position}
          </Text>
        </View>
      ))}
    </View>
  );
}
