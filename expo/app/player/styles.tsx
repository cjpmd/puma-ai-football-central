import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { PLAY_STYLE_GROUPS, StyleBadge } from "@/components/StyleBadge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { getPlayer, listPlayStyles, type ListPlayStylesOutput, setPlayerPlayStyles } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";

const MOST = 3;

/** Choosing the play styles a player carries: three at most. */
export default function PlayerStylesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [styles, setStyles] = useState<ListPlayStylesOutput["styles"] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const [all, player] = await Promise.all([listPlayStyles(), getPlayer({ id })]);
      setStyles(all.styles);
      setChosen(player.playStyles.map((style) => style.value));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await setPlayerPlayStyles({ playerId: id, values: chosen });
      toast.show({ message: "Play styles saved" });
      router.back();
    } catch {
      setProblem("That wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  const full = chosen.length >= MOST;
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        PLAY STYLES
      </Text>
      <Text accessibilityLiveRegion="polite" className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {`${chosen.length} of ${MOST} chosen`}
      </Text>
      {styles ? undefined : failed ? (
        <View className="-mx-margin mt-item">
          <LoadFailed what="the play styles" unavailable={failed === "unavailable"} onRetry={() => void load()} />
        </View>
      ) : (
        <View className="-mx-margin mt-item">
          <ListSkeleton hero={false} />
        </View>
      )}
      {styles
        ? PLAY_STYLE_GROUPS.map((group) => {
            const inGroup = styles.filter((style) => style.category === group.value);
            if (inGroup.length === 0) return null;
            return (
              <View key={group.value}>
                <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[15px] leading-[20px] text-muted-foreground">
                  {group.label.toUpperCase()}
                </Text>
                <View className="flex-row flex-wrap gap-stack">
                  {inGroup.map((style) => {
                    const on = chosen.includes(style.value);
                    const off = !on && full;
                    return (
                      <Pressable
                        key={style.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on, disabled: off }}
                        aria-checked={on}
                        accessibilityLabel={style.label}
                        disabled={off}
                        onPress={() => setChosen((before) => (on ? before.filter((value) => value !== style.value) : [...before, style.value]))}
                        style={{ opacity: off ? 0.4 : 1 }}
                        className={
                          on
                            ? "min-h-[44px] flex-row items-center gap-inline rounded-control bg-primary px-4"
                            : "min-h-[44px] flex-row items-center gap-inline rounded-control bg-secondary px-4 active:bg-primary/15"
                        }
                      >
                        <StyleBadge emoji={style.emoji} imageUrl={style.imageUrl} size={22} />
                        <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{style.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })
        : null}
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
          {problem}
        </Text>
      ) : null}
      {styles ? (
        <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
          {busy ? "Saving…" : "Save play styles"}
        </Button>
      ) : null}
    </ScrollView>
  );
}
