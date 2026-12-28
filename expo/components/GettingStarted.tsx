import { type Href, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { useClub } from "@/lib/club";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const WAYS: { symbol: "person.2" | "plus" | "house"; label: string; detail: string; to: Href }[] = [
  { symbol: "person.2", label: "Join a team", detail: "With a code from the coach", to: "/join" },
  { symbol: "plus", label: "Start a new team", detail: "You run it and invite others", to: "/new-team" },
  { symbol: "house", label: "Start a club", detail: "Several teams, run together", to: { pathname: "/clubs", params: { start: "1" } } },
];

/** The first thing a new account sees: the three ways in, and any request still waiting for an answer. */
export function GettingStarted({ onCheck }: { onCheck: () => void }) {
  const router = useRouter();
  const c = useThemeColors();
  const { me } = useClub();
  // Saved by an app that didn't know about requests yet, this can be missing.
  const waiting = (me as Partial<NonNullable<typeof me>> | null)?.waitingFor ?? [];
  const first = me && !me.name.includes("@") ? me.name.split(" ")[0] : null;

  return (
    <View className="px-margin">
      <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
        {first ? `HELLO, ${first.toUpperCase()}` : "WELCOME"}
      </Text>
      {waiting.length > 0 ? (
        <View className="mt-inset rounded-control bg-card p-inset">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">Waiting for {waiting.map((team) => team.name).join(" and ")}</Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">The team's staff have your request. It opens here once they approve you.</Text>
          <Button variant="tinted" className="mt-item" onPress={onCheck}>
            Check again
          </Button>
        </View>
      ) : null}
      <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground" style={waiting.length > 0 ? { marginTop: 24 } : undefined}>
        {waiting.length > 0 ? "Or do something else meanwhile." : "What would you like to do?"}
      </Text>
      <View className="mt-inset gap-item">
        {WAYS.map((way) => (
          <Pressable
            key={way.label}
            accessibilityRole="button"
            accessibilityLabel={`${way.label}. ${way.detail}`}
            onPress={() => router.push(way.to)}
            className="min-h-[76px] flex-row items-center gap-inset rounded-control bg-card px-inset py-item active:bg-secondary"
          >
            <SymbolView {...symbolProps(way.symbol)} size={26} tintColor={c.primary} />
            <View className="flex-1">
              <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{way.label}</Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">{way.detail}</Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
          </Pressable>
        ))}
      </View>
      <Text className="mt-inset text-[15px] leading-[20px] text-muted-foreground">Helping to run a club that's already here? Ask its admin to invite you by email.</Text>
    </View>
  );
}
