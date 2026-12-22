import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Input } from "@/components/ui/Input";
import { useClub } from "@/lib/club";
import { type Drill, filterDrills, loadDrills } from "@/lib/drills";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const chipOn = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4";
const chipOff = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15";

/** Training: each linked player's own plan, and the club's drill library to search and watch. */
export default function TrainingScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const { me } = useClub();
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  const load = useCallback(async (fresh = false) => {
    setFailed(null);
    try {
      setDrills(await loadDrills(fresh));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const tags = [...new Map((drills ?? []).flatMap((drill) => drill.tags).map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const shown = drills ? filterDrills(drills, search, tag) : [];

  const header = (
    <View>
      <Text accessibilityRole="header" className="px-margin font-display text-[40px] leading-[46px] text-foreground">
        TRAINING
      </Text>
      {(me?.players ?? []).map((player) => (
        <Pressable
          key={player.id}
          accessibilityRole="button"
          accessibilityLabel={`${player.name}'s training plan`}
          onPress={() => router.push({ pathname: "/training/[playerId]", params: { playerId: player.id } })}
          className="mx-margin mt-item min-h-[60px] flex-row items-center gap-item rounded-card bg-card px-inset active:bg-secondary"
          style={{ borderWidth: 1, borderColor: c.border }}
        >
          <View className="flex-1">
            <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{player.name}'s training plan</Text>
            <Text className="text-[13px] leading-[16px] text-muted-foreground">Sessions to do at home, and what's been done</Text>
          </View>
          <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
        </Pressable>
      ))}
      <Text accessibilityRole="header" className="mb-stack mt-group px-margin font-display text-[22px] leading-[28px] text-foreground">
        DRILL LIBRARY
      </Text>
      {!drills ? (
        failed ? (
          <LoadFailed what="the drill library" unavailable={failed === "unavailable"} onRetry={() => void load(true)} />
        ) : (
          <ListSkeleton hero={false} />
        )
      ) : (
        <View className="px-margin">
          <Input accessibilityLabel="Search drills" value={search} onChangeText={setSearch} placeholder="Search drills" returnKeyType="search" autoCorrect={false} />
          {tags.length > 0 ? (
            <View className="mb-stack mt-item flex-row flex-wrap gap-stack">
              {tags.map((entry) => {
                const on = tag === entry.id;
                return (
                  <Pressable key={entry.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setTag(on ? null : entry.id)} className={on ? chipOn : chipOff}>
                    <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{entry.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={shown}
        keyExtractor={(drill) => drill.id}
        contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
        ListHeaderComponent={header}
        ListEmptyComponent={
          drills ? (
            <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">
              {drills.length === 0 ? "The drill library is empty. Drills added on the website appear here." : "No drill matches that search."}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.name}${item.hasVideo ? ", with video" : ""}`}
            onPress={() => router.push({ pathname: "/drill/[id]", params: { id: item.id } })}
            className="min-h-[60px] flex-row items-center gap-item px-margin py-stack active:bg-secondary"
          >
            <View className="flex-1">
              <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
                {item.name}
              </Text>
              <Text className="text-[13px] leading-[16px] text-muted-foreground" numberOfLines={1}>
                {[item.minutes ? `${item.minutes} min` : null, item.hasVideo ? "Video" : null, ...item.tags.map((entry) => entry.name)].filter(Boolean).join(" · ") || "Drill"}
              </Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
          </Pressable>
        )}
      />
    </KeyboardAvoidingView>
  );
}
