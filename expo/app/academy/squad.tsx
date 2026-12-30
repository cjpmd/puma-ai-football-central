import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SectionView, useDo } from "@/components/academy/Parts";
import { Heading, Problem } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { dayWords, storedDay } from "@/lib/academy";
import { getAcademySquad, type GetAcademySquadOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";

/** What a coach needs on the grass: what the session covers, whose training is changed, and what each player is working on. */
export default function AcademySquadScreen() {
  const { teamId } = useLocalSearchParams<{ teamId: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [squad, setSquad] = useState<GetAcademySquadOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setSquad(await getAcademySquad({ teamId, today: storedDay(new Date()) }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [teamId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const { press, busy, problem } = useDo(squad?.academyId ?? "", load);

  // Changed training first: it is what a coach must not miss.
  const players = [...(squad?.players ?? [])].sort((a, b) => Number(b.change !== null) - Number(a.change !== null));
  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={players}
      keyExtractor={(player) => player.id}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={
        <View>
          <Text accessibilityRole="header" className="mb-item px-margin font-display text-[40px] leading-[46px] text-foreground">
            BEFORE TRAINING
          </Text>
          {failed && squad ? <Text className="mb-item px-margin text-[15px] leading-[20px] text-destructive">This may be out of date. The latest couldn't be loaded.</Text> : null}
          {squad ? null : failed ? <LoadFailed what="the squad" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}
          {squad?.training ? (
            <View className="px-margin">
              <SectionView section={squad.training} busy={busy} press={press} />
              <Problem>{problem}</Problem>
              <Heading>PLAYERS</Heading>
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={squad ? <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">This squad has no players yet.</Text> : undefined}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Writes a note about this player"
          onPress={() => router.push({ pathname: "/academy/note", params: { playerId: item.id, teamId } })}
          className="px-margin py-item active:bg-secondary"
        >
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{item.name}</Text>
          {item.change ? (
            <Text className="mt-inline text-[17px] font-semibold leading-[24px] text-primary">
              {item.change.what}, until {dayWords(item.change.until)}
            </Text>
          ) : null}
          <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">{item.goals.map((goal) => goal.title).join(", ") || "No goals yet"}</Text>
        </Pressable>
      )}
      ListFooterComponent={
        squad?.concernsOpen ? (
          <Button variant="ghost" className="mx-margin mt-group min-h-[52px]" onPress={() => router.push({ pathname: "/academy/concern", params: { academyId: squad.academyId } })}>
            Raise a wellbeing concern
          </Button>
        ) : undefined
      }
    />
  );
}
