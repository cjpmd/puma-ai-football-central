import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, SectionList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { getSquad, type GetSquadOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Player = GetSquadOutput["players"][number];

function PlayerRow({ player, mine }: { player: Player; mine: boolean }) {
  const c = useThemeColors();
  // A profile opens for the team's staff and for the player's own family; the rest of the squad is a list of names.
  const Row = player.profile ? Pressable : View;
  return (
    <Row
      accessible
      accessibilityRole={player.profile ? "button" : undefined}
      accessibilityLabel={`Number ${player.squadNumber}, ${player.name}`}
      accessibilityHint={player.profile ? "Opens the player's profile" : undefined}
      onPress={player.profile ? () => router.push({ pathname: "/player/[id]", params: { id: player.id } }) : undefined}
      className={player.profile ? "min-h-[52px] flex-row items-center gap-inset px-margin active:bg-secondary" : "min-h-[52px] flex-row items-center gap-inset px-margin"}
    >
      <Text
        className={
          mine
            ? "w-[44px] text-right font-display text-[28px] leading-[32px] text-primary"
            : "w-[44px] text-right font-display text-[28px] leading-[32px] text-muted-foreground"
        }
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {player.squadNumber}
      </Text>
      <Text
        className={mine ? "flex-1 text-[17px] font-semibold leading-[22px] text-foreground" : "flex-1 text-[17px] leading-[22px] text-foreground"}
        numberOfLines={1}
      >
        {player.name}
      </Text>
      {player.profile ? <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} /> : null}
    </Row>
  );
}

function TableCell({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-1 items-center">
      <Text className="font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
      <Text className="text-[13px] leading-[16px] text-muted-foreground">{label}</Text>
    </View>
  );
}

export default function SquadScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const { me, team, status } = useClub();
  const teamId = team?.id ?? null;
  const [squad, setSquad] = useState<{ teamId: string; data: GetSquadOutput } | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const run = useRef(0);
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  const load = useCallback(async () => {
    if (!teamId) return;
    const id = ++run.current;
    try {
      const data = await getSquad({ teamId });
      if (id !== run.current) return;
      setSquad({ teamId, data });
      setFailed(null);
    } catch (error) {
      if (id === run.current) setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [teamId]);

  useEffect(() => {
    void load();
  }, [load]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const current = squad && squad.teamId === teamId ? squad.data : null;
  const mine = new Set((me?.players ?? []).map((player) => player.id));
  const sections = current
    ? [
        { title: "GOALKEEPERS", data: current.players.filter((player) => player.goalkeeper) },
        { title: "OUTFIELD PLAYERS", data: current.players.filter((player) => !player.goalkeeper) },
      ].filter((section) => section.data.length > 0)
    : [];
  const record = current?.record ?? null;

  let header;
  if (!team) {
    header =
      status === "loading" ? (
        <ListSkeleton hero={false} />
      ) : (
        <View className="gap-item px-margin">
          <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
            NO SQUAD YET
          </Text>
          <Text className="text-[17px] leading-[22px] text-muted-foreground">The players in your team appear here.</Text>
        </View>
      );
  } else if (!current) {
    header = failed ? (
      <LoadFailed what="the squad" unavailable={failed === "unavailable"} onRetry={() => void load()} />
    ) : (
      <ListSkeleton hero={false} />
    );
  } else {
    header = (
      <View className="px-margin">
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          {team.name.toUpperCase()}
        </Text>
        {record ? (
          <View
            accessible
            accessibilityLabel={`This season: played ${record.played}, won ${record.won}, drawn ${record.drawn}, lost ${record.lost}, ${record.scored} goals for, ${record.conceded} against`}
            className="mt-inset flex-row rounded-card bg-card py-inset"
            style={{ borderWidth: 1, borderColor: c.border }}
          >
            <TableCell label="Played" value={record.played} />
            <TableCell label="Won" value={record.won} />
            <TableCell label="Drawn" value={record.drawn} />
            <TableCell label="Lost" value={record.lost} />
            <TableCell label="For" value={record.scored} />
            <TableCell label="Against" value={record.conceded} />
          </View>
        ) : null}
        {team.isStaff ? (
          <View className="mt-inset flex-row gap-stack">
            <Button variant="tinted" className="flex-1" onPress={() => router.push("/player/edit")}>
              Add player
            </Button>
            <Button variant="tinted" className="flex-1" onPress={() => router.push("/medical")}>
              Medical
            </Button>
          </View>
        ) : null}
        {team.isStaff ? (
          <View className="mt-stack flex-row gap-stack">
            <Button variant="tinted" className="flex-1" onPress={() => router.push("/staff")}>
              Staff
            </Button>
            <Button variant="tinted" className="flex-1" onPress={() => router.push("/analytics")}>
              Analytics
            </Button>
          </View>
        ) : null}
        {current.academy ? (
          <Button variant="tinted" className="mt-stack" onPress={() => router.push({ pathname: "/academy/squad", params: { teamId: team.id } })}>
            Before training
          </Button>
        ) : null}
        {current.players.length === 0 ? (
          <Text className="mt-group text-[17px] leading-[22px] text-muted-foreground">This team has no players yet.</Text>
        ) : null}
      </View>
    );
  }

  return (
    <SectionList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      renderItem={({ item }) => <PlayerRow player={item} mine={mine.has(item.id)} />}
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" className="mb-inline mt-group px-margin font-display-semi text-[15px] leading-[20px] text-muted-foreground">
          {section.title}
        </Text>
      )}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={c.primary}
          onRefresh={() => {
            setRefreshing(true);
            void load().finally(() => setRefreshing(false));
          }}
        />
      }
      contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
      ListHeaderComponent={header}
    />
  );
}
