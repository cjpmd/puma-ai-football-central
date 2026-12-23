import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ResultCard } from "@/components/ResultCard";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { listPastEvents, type ListPastEventsOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space, useThemeColors } from "@/lib/theme";

type Past = ListPastEventsOutput["events"][number];

function Separator() {
  return <View className="h-[8px]" />;
}

/** Every past match, training session and other event of the team, newest first; each opens its full details. */
export default function PastEventsScreen() {
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const { team } = useClub();
  const teamId = team?.id ?? null;
  const [events, setEvents] = useState<Past[] | null>(null);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [moreFailed, setMoreFailed] = useState(false);
  const loading = useRef(false);

  const load = useCallback(
    async (offset: number) => {
      if (!teamId || loading.current) return;
      loading.current = true;
      setMoreFailed(false);
      if (offset === 0) setFailed(null);
      try {
        const page = await listPastEvents({ teamId, offset });
        setEvents((before) => {
          if (offset === 0 || !before) return page.events;
          const have = new Set(before.map((event) => event.id));
          return [...before, ...page.events.filter((event) => !have.has(event.id))];
        });
        setMore(page.more);
      } catch (error) {
        if (offset === 0) setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
        else setMoreFailed(true);
      } finally {
        loading.current = false;
      }
    },
    [teamId],
  );
  useEffect(() => {
    void load(0);
  }, [load]);

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={events ?? []}
      keyExtractor={(event) => event.id}
      renderItem={({ item }) => (
        <View className="px-margin">
          <ResultCard event={item} />
        </View>
      )}
      ItemSeparatorComponent={Separator}
      onEndReachedThreshold={0.6}
      onEndReached={() => {
        if (more && events && !moreFailed) void load(events.length);
      }}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={
        <View className="mb-inset px-margin">
          <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
            PAST EVENTS
          </Text>
          {team ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{team.name}</Text> : null}
        </View>
      }
      ListEmptyComponent={
        events ? (
          <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">Matches and training appear here once they have been played.</Text>
        ) : failed ? (
          <LoadFailed what="past events" unavailable={failed === "unavailable"} onRetry={() => void load(0)} />
        ) : (
          <ListSkeleton hero={false} />
        )
      }
      ListFooterComponent={
        moreFailed ? (
          <View className="px-margin pt-inset">
            <Text className="text-[15px] leading-[20px] text-muted-foreground">Earlier events couldn't be loaded.</Text>
            <Button variant="tinted" className="mt-stack min-h-[48px]" onPress={() => void load(events?.length ?? 0)}>
              Try again
            </Button>
          </View>
        ) : more ? (
          <View className="py-inset">
            <ActivityIndicator color={c.primary} />
          </View>
        ) : undefined
      }
    />
  );
}
