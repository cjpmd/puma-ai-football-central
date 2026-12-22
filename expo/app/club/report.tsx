import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { ApiError, getClubReport, type GetClubReportOutput } from "@/lib/api.gen";
import { atTime, monthShort } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";

type View3 = "summary" | "kit" | "equipment";
type Row = { key: string; heading?: string; title?: string; detail?: string; value?: string };

/** A club in numbers: teams and players by age group, kit handed out and equipment across every team. */
export default function ClubReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [report, setReport] = useState<GetClubReportOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "member" | null>(null);
  const [view, setView] = useState<View3>("summary");

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setReport(await getClubReport({ clubId: id }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && (error.status === 403 || error.status === 404) ? "member" : "error");
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo<Row[]>(() => {
    if (!report) return [];
    if (view === "summary") {
      return report.summary.ageGroups.map((group) => ({
        key: group.ageGroup,
        title: group.ageGroup,
        detail: group.teams === 1 ? "1 team" : `${group.teams} teams`,
        value: group.players === 1 ? "1 player" : `${group.players} players`,
      }));
    }
    if (view === "kit") {
      return report.kit.teams.flatMap((team) => [
        { key: `team-${team.teamId}`, heading: team.teamName },
        ...team.issues.map((issue) => {
          const date = atTime(issue.date, null);
          return {
            key: issue.id,
            title: `${issue.itemName}${issue.size ? `, ${issue.size}` : ""}${issue.quantity > 1 ? ` × ${issue.quantity}` : ""}`,
            detail: [`${date.getDate()} ${monthShort(date)} ${date.getFullYear()}`, issue.coaching ? "Coaching kit" : null, issue.people.join(", ") || "Nobody named"].filter(Boolean).join(" · "),
          };
        }),
      ]);
    }
    return report.equipment.teams.flatMap((team) => [
      { key: `team-${team.teamId}`, heading: team.teamName },
      ...team.items.map((item) => ({ key: item.id, title: item.name, detail: item.condition.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase()), value: `× ${item.quantity}` })),
    ]);
  }, [report, view]);

  if (!report) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed === "member" ? (
          <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">This club is shown to the people who are part of it.</Text>
        ) : failed ? (
          <LoadFailed what="the club's report" unavailable={failed === "unavailable"} onRetry={() => void load()} />
        ) : (
          <ListSkeleton hero={false} />
        )}
      </View>
    );
  }

  const total =
    view === "summary"
      ? `${report.summary.teams} ${report.summary.teams === 1 ? "team" : "teams"} · ${report.summary.players} ${report.summary.players === 1 ? "player" : "players"}`
      : view === "kit"
        ? `${report.kit.handedOut} ${report.kit.handedOut === 1 ? "item" : "items"} handed out`
        : `${report.equipment.items} ${report.equipment.items === 1 ? "item" : "items"} of equipment`;
  const empty =
    view === "summary"
      ? "No team has joined this club yet."
      : view === "kit"
        ? "No team has recorded kit handed out. A team records it in its settings, under Kit handed out."
        : "No team has listed its equipment. A team lists it in its settings, under Equipment.";

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={rows}
      keyExtractor={(row) => row.key}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      ListHeaderComponent={
        <View className="mb-inset">
          <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
            {report.clubName.toUpperCase()}
          </Text>
          <View className="mt-item">
            <SegmentedControl
              options={[
                { label: "Summary", value: "summary" },
                { label: "Kit", value: "kit" },
                { label: "Equipment", value: "equipment" },
              ]}
              value={view}
              onChange={setView}
            />
          </View>
          <Text className="mt-group font-display text-[28px] leading-[32px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {total}
          </Text>
        </View>
      }
      ListEmptyComponent={<Text className="text-[17px] leading-[22px] text-muted-foreground">{empty}</Text>}
      renderItem={({ item }) =>
        item.heading ? (
          <Text accessibilityRole="header" className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">
            {item.heading.toUpperCase()}
          </Text>
        ) : (
          <View accessible className="min-h-[52px] flex-row items-center gap-item border-b border-border py-2">
            <View className="flex-1">
              <Text className="text-[17px] leading-[22px] text-foreground">{item.title}</Text>
              {item.detail ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{item.detail}</Text> : null}
            </View>
            {item.value ? (
              <Text className="text-[17px] leading-[22px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                {item.value}
              </Text>
            ) : null}
          </View>
        )
      }
    />
  );
}
