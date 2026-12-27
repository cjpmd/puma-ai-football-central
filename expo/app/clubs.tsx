import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/native";
import { NationChoice, type ClubNation } from "@/components/NationChoice";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, listClubs, type ListClubsOutput, saveClub } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Level = "grassroots_junior" | "amateur_professional";
const LEVEL_WORD: Record<string, string> = { grassroots_junior: "Grassroots and junior", amateur_professional: "Amateur and professional" };

/** The clubs a person is part of, and starting a new one. */
export default function ClubsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const c = useThemeColors();
  const [data, setData] = useState<ListClubsOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  // Opened from "Start a club": the form is the point, so it is already open.
  const { start } = useLocalSearchParams<{ start?: string }>();
  const [creating, setCreating] = useState(start === "1");
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>("grassroots_junior");
  const [nation, setNation] = useState<ClubNation | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setData(await listClubs());
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const create = async () => {
    if (!name.trim()) return setProblem("Give the club a name.");
    if (!nation) return setProblem("Choose the nation the club plays in.");
    setBusy(true);
    setProblem(null);
    try {
      const { id } = await saveClub({ name, level, nation });
      toast.show({ message: `${name.trim()} created. You are its admin.` });
      setName("");
      setCreating(false);
      router.push({ pathname: "/club/[id]", params: { id } });
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 403 ? "Your account can't create a club." : "The club wasn't created. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        data={data?.clubs ?? []}
        keyExtractor={(club) => club.id}
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
        ListHeaderComponent={
          <View>
            <Text accessibilityRole="header" className="mb-item px-margin font-display text-[40px] leading-[46px] text-foreground">
              CLUBS
            </Text>
            {data ? undefined : failed ? <LoadFailed what="your clubs" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}
          </View>
        }
        ListEmptyComponent={data ? <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">You are not part of a club yet. A club groups its teams, and its admins see every team's players and staff.</Text> : undefined}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${item.teams} teams, ${item.role}`}
            onPress={() => router.push({ pathname: "/club/[id]", params: { id: item.id } })}
            className="min-h-[64px] flex-row items-center gap-item px-margin py-stack active:bg-secondary"
          >
            <View className="flex-1">
              <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
                {item.name}
              </Text>
              <Text className="text-[13px] leading-[16px] text-muted-foreground" numberOfLines={1}>
                {[`${item.teams} ${item.teams === 1 ? "team" : "teams"}`, item.role, LEVEL_WORD[item.level]].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
          </Pressable>
        )}
        ListFooterComponent={
          data ? (
            <View className="mt-group gap-stack px-margin">
              {creating ? (
                <>
                  <Input accessibilityLabel="Club name" value={name} onChangeText={setName} placeholder="Club name" autoCapitalize="words" />
                  <SegmentedControl
                    options={[
                      { label: "Grassroots", value: "grassroots_junior" },
                      { label: "Amateur and pro", value: "amateur_professional" },
                    ]}
                    value={level}
                    onChange={setLevel}
                  />
                  <Text className="text-[13px] leading-[16px] text-muted-foreground">Amateur and professional clubs can run an academy.</Text>
                  <NationChoice value={nation} onChange={setNation} />
                  {problem ? (
                    <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[20px] text-destructive">
                      {problem}
                    </Text>
                  ) : null}
                  <Button className="min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void create()}>
                    {busy ? "Creating…" : "Create club"}
                  </Button>
                  <Button variant="ghost" onPress={() => setCreating(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button variant="tinted" className="min-h-[52px]" onPress={() => setCreating(true)}>
                  Start a new club
                </Button>
              )}
              {data.globalAdmin ? (
                <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push("/users")}>
                  All accounts
                </Button>
              ) : null}
              {data.globalAdmin ? (
                <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push("/play-styles")}>
                  Play styles
                </Button>
              ) : null}
            </View>
          ) : undefined
        }
      />
    </KeyboardAvoidingView>
  );
}
