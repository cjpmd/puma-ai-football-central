import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { PLAY_STYLE_GROUPS, StyleBadge } from "@/components/StyleBadge";
import { Button } from "@/components/ui/Button";
import { listPlayStyles, type ListPlayStylesOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

/** The play styles staff can give a player, by position group; a global admin adds, changes and removes them. */
export default function PlayStylesScreen() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [data, setData] = useState<ListPlayStylesOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setData(await listPlayStyles());
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, []);
  // Read again on return, so a style added or changed in the form shows.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <ScrollView className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}>
      <Text accessibilityRole="header" className="px-margin font-display text-[40px] leading-[46px] text-foreground">
        PLAY STYLES
      </Text>
      <Text className="mt-inline px-margin text-[15px] leading-[20px] text-muted-foreground">
        {data?.canManage ? "Staff give each player up to three of these. Tap one to change it." : "Staff give each player up to three of these."}
      </Text>
      {data ? undefined : failed ? (
        <View className="mt-item">
          <LoadFailed what="the play styles" unavailable={failed === "unavailable"} onRetry={() => void load()} />
        </View>
      ) : (
        <View className="mt-item">
          <ListSkeleton hero={false} />
        </View>
      )}
      {data && data.styles.length === 0 ? <Text className="mt-group px-margin text-[17px] leading-[22px] text-muted-foreground">There are no play styles yet.</Text> : null}
      {data
        ? PLAY_STYLE_GROUPS.map((group) => {
            const styles = data.styles.filter((style) => style.category === group.value);
            if (styles.length === 0) return null;
            return (
              <View key={group.value}>
                <Text accessibilityRole="header" className="mb-inline mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
                  {group.label.toUpperCase()}
                </Text>
                {styles.map((style) =>
                  data.canManage ? (
                    <Pressable
                      key={style.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${style.label}, change`}
                      onPress={() => router.push({ pathname: "/play-style", params: { id: style.id } })}
                      className="min-h-[52px] flex-row items-center gap-item px-margin py-stack active:bg-secondary"
                    >
                      <StyleBadge emoji={style.emoji} imageUrl={style.imageUrl} />
                      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{style.label}</Text>
                      <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
                    </Pressable>
                  ) : (
                    <View key={style.id} accessible accessibilityLabel={style.label} className="min-h-[52px] flex-row items-center gap-item px-margin py-stack">
                      <StyleBadge emoji={style.emoji} imageUrl={style.imageUrl} />
                      <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{style.label}</Text>
                    </View>
                  ),
                )}
              </View>
            );
          })
        : null}
      {data?.canManage ? (
        <View className="mt-group px-margin">
          <Button className="min-h-[52px]" onPress={() => router.push("/play-style")}>
            Add a play style
          </Button>
        </View>
      ) : null}
    </ScrollView>
  );
}
