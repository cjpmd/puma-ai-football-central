import { SymbolView } from "expo-symbols";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { ApiError, getTeamAnalytics, type GetTeamAnalyticsOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type Player = GetTeamAnalyticsOutput["players"][number];

/** A box that opens on a tap; every box starts closed, so the screen opens as a short list of what is inside. */
function Box({ title, summary, open, onToggle, children }: { title: string; summary: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const c = useThemeColors();
  return (
    <View className="mx-margin mt-item overflow-hidden rounded-card bg-card" style={{ borderWidth: 1, borderColor: c.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${summary}`}
        onPress={onToggle}
        className="min-h-[60px] flex-row items-center gap-item px-inset active:bg-secondary"
      >
        <View className="flex-1">
          <Text className="font-display text-[22px] leading-[28px] text-foreground">{title}</Text>
          <Text className="text-[13px] leading-[16px] text-muted-foreground">{summary}</Text>
        </View>
        <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={18} tintColor={c.mutedForeground} />
      </Pressable>
      {open ? <View className="px-inset pb-inset">{children}</View> : null}
    </View>
  );
}

function Line({ label, value, share }: { label: string; value: string; share?: number }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} className="py-[6px]">
      <View className="flex-row items-baseline justify-between gap-item">
        <Text className="flex-1 text-[15px] leading-[20px] text-foreground" numberOfLines={1}>
          {label}
        </Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
          {value}
        </Text>
      </View>
      {share !== undefined ? (
        <View className="mt-inline h-[6px] overflow-hidden rounded-full bg-secondary">
          <View className="h-[6px] rounded-full bg-primary" style={{ width: `${Math.max(2, Math.min(100, share))}%` }} />
        </View>
      ) : null}
    </View>
  );
}

function PlayerLine({ player }: { player: Player }) {
  const [open, setOpen] = useState(false);
  const did = player.recorded.map((entry) => `${entry.count} ${entry.label.toLowerCase()}`).join(", ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${player.name}, ${player.appearances} attended, ${player.minutes} minutes, captain ${player.captain} times${did ? `, ${did}` : ""}`}
      onPress={() => setOpen((was) => !was)}
      className="min-h-[52px] justify-center px-margin py-stack active:bg-secondary"
    >
      <View className="flex-row items-center gap-item">
        <Text className="flex-1 text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
          {player.name}
        </Text>
        <Text className="font-display text-[22px] leading-[28px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
          {player.appearances}
        </Text>
      </View>
      <Text className="text-[13px] leading-[16px] text-muted-foreground">
        {[`${player.minutes} min`, player.captain > 0 ? `Captain ${player.captain}` : null, did || null].filter(Boolean).join(" · ")}
      </Text>
      {open && player.positions.length > 0 ? (
        <View className="mt-stack">
          {player.positions.map((entry) => (
            <Line key={entry.position} label={entry.position} value={`${entry.minutes} min`} share={player.minutes > 0 ? (entry.minutes / player.minutes) * 100 : 0} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

/** The team's season in numbers, for its staff. */
export default function AnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const { team } = useClub();
  const teamId = team?.id ?? null;
  const [data, setData] = useState<GetTeamAnalyticsOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "staff" | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (key: string) => setOpen((before) => ({ ...before, [key]: !before[key] }));

  const load = useCallback(async () => {
    if (!teamId) return;
    setFailed(null);
    try {
      setData(await getTeamAnalytics({ teamId }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && error.status === 403 ? "staff" : "error");
    }
  }, [teamId]);
  useEffect(() => {
    void load();
  }, [load]);

  const record = data?.record;
  const header = (
    <View>
      <Text accessibilityRole="header" className="px-margin font-display text-[40px] leading-[46px] text-foreground">
        TEAM ANALYTICS
      </Text>
      {team ? <Text className="mt-inline px-margin text-[15px] leading-[20px] text-muted-foreground">{team.name} · this season</Text> : null}
      {!data ? (
        <View className="mt-group">
          {failed === "staff" ? (
            <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">Team analytics are for the team's manager and coaches.</Text>
          ) : failed ? (
            <LoadFailed what="the team's analytics" unavailable={failed === "unavailable"} onRetry={() => void load()} />
          ) : (
            <ListSkeleton hero={false} />
          )}
        </View>
      ) : (
        <View className="mt-inset">
          <Box
            title="RESULTS"
            summary={record ? `Played ${record.played}: won ${record.won}, drew ${record.drawn}, lost ${record.lost}` : "No results recorded yet"}
            open={!!open["results"]}
            onToggle={() => toggle("results")}
          >
            {record ? (
              <>
                <Line label="Won" value={String(record.won)} share={record.played > 0 ? (record.won / record.played) * 100 : 0} />
                <Line label="Drawn" value={String(record.drawn)} share={record.played > 0 ? (record.drawn / record.played) * 100 : 0} />
                <Line label="Lost" value={String(record.lost)} share={record.played > 0 ? (record.lost / record.played) * 100 : 0} />
                <Line label="Goals for" value={String(record.scored)} />
                <Line label="Goals against" value={String(record.conceded)} />
              </>
            ) : (
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Results appear here once a match report has a score.</Text>
            )}
          </Box>
          <Box title="ATTENDANCE" summary={`${data.attendance.total} attended across ${data.events} events`} open={!!open["attendance"]} onToggle={() => toggle("attendance")}>
            {data.attendance.byType.length > 0 ? (
              data.attendance.byType.map((row) => <Line key={row.type} label={row.label} value={`${row.count}  ·  ${row.percent}%`} share={row.percent} />)
            ) : (
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Nobody has confirmed for an event or been picked yet.</Text>
            )}
            <Line label="Times a player was captain" value={String(data.attendance.captain)} />
          </Box>
          <Box
            title="GAME DAY STATS"
            summary={data.gameDay.length > 0 ? data.gameDay.map((row) => `${row.count} ${row.label.toLowerCase()}`).join(", ") : "Nothing recorded yet"}
            open={!!open["gameday"]}
            onToggle={() => toggle("gameday")}
          >
            {data.gameDay.length > 0 ? (
              data.gameDay.map((row) => <Line key={row.type} label={row.label} value={String(row.count)} />)
            ) : (
              <Text className="text-[15px] leading-[20px] text-muted-foreground">Goals, assists, saves and cards recorded in Game Day appear here.</Text>
            )}
          </Box>
          <Box title="MOST APPEARANCES" summary={`${data.players.length} players, with minutes and positions`} open={!!open["players"]} onToggle={() => toggle("players")}>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              {data.players.length > 0 ? "Listed below. Tap a player for their minutes by position." : "No appearances yet this season."}
            </Text>
          </Box>
        </View>
      )}
    </View>
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={data && open["players"] ? data.players : []}
      keyExtractor={(player) => player.id}
      renderItem={({ item }) => <PlayerLine player={item} />}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={header}
    />
  );
}
