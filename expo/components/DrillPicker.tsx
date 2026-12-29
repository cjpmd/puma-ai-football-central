import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DrillStill } from "@/components/DrillDrawing";
import { DrillFinder, drillLine } from "@/components/DrillFinder";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { type Drill, filterDrills, loadDrills } from "@/lib/drills";
import { tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

interface DrillPickerProps {
  open: boolean;
  onClose: () => void;
  /** The drills already in the session. */
  picked: readonly string[];
  onToggle: (drill: Drill) => void;
  /** Offered when a search finds nothing in the library: the words typed become a drill of the coach's own. */
  onOwn?: (name: string) => void;
}

/** The drill library over the form that needs it: find, tap to add, tap again to take out, and Done. */
export function DrillPicker({ open, onClose, picked, onToggle, onOwn }: DrillPickerProps) {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [drills, setDrills] = useState<Drill[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);

  const load = () => {
    setFailed(false);
    loadDrills()
      .then(setDrills)
      .catch(() => setFailed(true));
  };
  useEffect(() => {
    if (!open) return;
    setSearch("");
    setTag(null);
    setMineOnly(false);
    load();
  }, [open]);

  const shown = drills ? filterDrills(drills, search, tag, mineOnly) : [];
  const own = search.trim();
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View className="flex-row items-center justify-between px-margin" style={{ paddingTop: Platform.OS === "ios" ? space.inset : insets.top + space.stack, paddingBottom: space.item }}>
          <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px] text-foreground">
            ADD DRILLS
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} className="min-h-[44px] min-w-[64px] items-end justify-center active:opacity-60">
            <Text className="text-[17px] font-semibold leading-[22px] text-primary">Done{picked.length > 0 ? ` (${picked.length})` : ""}</Text>
          </Pressable>
        </View>
        {!drills ? (
          failed ? (
            <LoadFailed what="the drill library" unavailable={false} onRetry={load} />
          ) : (
            <ListSkeleton hero={false} />
          )
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(drill) => drill.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + space.group }}
            ListHeaderComponent={<DrillFinder drills={drills} search={search} onSearch={setSearch} tag={tag} onTag={setTag} mine={drills.some((drill) => drill.mine) ? { on: mineOnly, onChange: setMineOnly } : undefined} />}
            ListEmptyComponent={own && onOwn ? <View /> : <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">{drills.length === 0 ? "The drill library is empty." : "No drill matches that search."}</Text>}
            ListFooterComponent={
              own && onOwn ? (
                <Button
                  variant="tinted"
                  className="mx-margin mt-item"
                  onPress={() => {
                    onOwn(own);
                    setSearch("");
                  }}
                >
                  {`Add "${own}" as your own drill`}
                </Button>
              ) : undefined
            }
            renderItem={({ item }) => {
              const on = picked.includes(item.id);
              return (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={item.name}
                  onPress={() => {
                    tick();
                    onToggle(item);
                  }}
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
                  <SymbolView key={on ? "in" : "out"} {...symbolProps(on ? "checkmark.circle.fill" : "plus")} size={26} tintColor={on ? c.success : c.primary} />
                </Pressable>
              );
            }}
          />
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}
