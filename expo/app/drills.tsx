import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DrillStill } from "@/components/DrillDrawing";
import { DrillFinder, drillLine } from "@/components/DrillFinder";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useClub } from "@/lib/club";
import { type Drill, filterDrills, loadDrills } from "@/lib/drills";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

/** The club's drill library, to search and watch. */
export default function DrillsScreen() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { team } = useClub();
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const some = !!drills?.some((drill) => drill.mine);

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

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={drills ? filterDrills(drills, search, tag, mineOnly) : []}
        keyExtractor={(drill) => drill.id}
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <View>
            <Text accessibilityRole="header" className="mb-inset px-margin font-display text-[40px] leading-[46px] text-foreground">
              DRILL LIBRARY
            </Text>
            {drills && team?.isStaff ? (
              <Button variant="tinted" className="mx-margin mb-item" onPress={() => router.push("/draw")}>
                Draw your own drill
              </Button>
            ) : null}
            {drills ? (
              <DrillFinder drills={drills} search={search} onSearch={setSearch} tag={tag} onTag={setTag} mine={team?.isStaff || some ? { on: mineOnly, onChange: setMineOnly } : undefined} />
            ) : failed ? (
              <LoadFailed what="the drill library" unavailable={failed === "unavailable"} onRetry={() => void load(true)} />
            ) : (
              <ListSkeleton hero={false} />
            )}
          </View>
        }
        ListEmptyComponent={
          drills ? (
            <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">
              {drills.length === 0 ? "The drill library is empty. Drills that coaches save appear here." : mineOnly && !some ? "You haven't saved any drills yet. Open one and make your own version, or draw a new one." : "No drill matches that search."}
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
            {item.board ? <DrillStill board={item.board} /> : null}
            <View className="flex-1">
              <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
                {item.name}
              </Text>
              <Text className="text-[13px] leading-[16px] text-muted-foreground" numberOfLines={1}>
                {drillLine(item)}
              </Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
          </Pressable>
        )}
      />
    </KeyboardAvoidingView>
  );
}
