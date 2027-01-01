import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { ApiError, getMedicalSummary, type GetMedicalSummaryOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";

/** Every player in the team with something medical on record, on one screen for the touchline. */
export default function MedicalScreen() {
  const insets = useSafeAreaInsets();
  const { team } = useClub();
  const teamId = team?.id ?? null;
  const [players, setPlayers] = useState<GetMedicalSummaryOutput["players"] | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "private" | null>(null);

  const load = useCallback(async () => {
    if (!teamId) return;
    setFailed(null);
    try {
      setPlayers((await getMedicalSummary({ teamId })).players);
    } catch (error) {
      setFailed(error instanceof ApiError && error.status === 403 ? "private" : error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [teamId]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={players ?? []}
      keyExtractor={(player) => player.id}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={
        <View>
          <Text accessibilityRole="header" className="mb-item px-margin font-display text-[40px] leading-[46px] text-foreground">
            MEDICAL
          </Text>
          {players ? undefined : failed === "private" ? <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">Only staff who look after this squad can read medical notes.</Text> : failed ? <LoadFailed what="the medical summary" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}
        </View>
      }
      ListEmptyComponent={players ? <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">No player in this team has a medical condition or treatment recorded.</Text> : undefined}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens the player's profile"
          onPress={() => router.push({ pathname: "/player/[id]", params: { id: item.id } })}
          className="px-margin py-item active:bg-secondary"
        >
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">
            {item.squadNumber}  {item.name}
          </Text>
          {item.conditions ? <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{item.conditions}</Text> : null}
          {item.treatment ? <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">Treatment: {item.treatment}</Text> : null}
        </Pressable>
      )}
    />
  );
}
