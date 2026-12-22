import { Platform, SectionList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { EmptyState } from "@/components/native";
import { readable } from "@/lib/layout";
import { me, record, squad, team, type Player, type Position } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { space, useThemeColors } from "@/lib/theme";

const ORDER: { position: Position; title: string }[] = [
  { position: "Goalkeeper", title: "GOALKEEPERS" },
  { position: "Defender", title: "DEFENDERS" },
  { position: "Midfielder", title: "MIDFIELDERS" },
  { position: "Forward", title: "FORWARDS" },
];

function PlayerRow({ player }: { player: Player }) {
  const mine = player.id === me.childId;
  return (
    <View
      accessible
      accessibilityLabel={`Number ${player.number}, ${player.name}${player.captain ? ", captain" : ""}`}
      className="min-h-[52px] flex-row items-center gap-inset px-margin"
    >
      <Text
        className={mine ? "w-[44px] text-right font-display text-[28px] leading-[32px] text-primary" : "w-[44px] text-right font-display text-[28px] leading-[32px] text-muted-foreground"}
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {player.number}
      </Text>
      <Text className={mine ? "flex-1 text-[17px] font-semibold leading-[22px] text-foreground" : "flex-1 text-[17px] leading-[22px] text-foreground"}>
        {player.name}
      </Text>
      {player.captain ? <Text className="font-display text-[17px] leading-[22px] text-primary">CAPTAIN</Text> : null}
    </View>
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
  const { example, results, setExample } = useStore();
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  if (!example) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top, paddingBottom: clearance }}>
        <EmptyState
          title="No squad yet"
          description="The players in your team appear here."
          action={{ label: "Show the example team", onPress: () => setExample(true) }}
        />
      </View>
    );
  }

  const sections = ORDER.map(({ position, title }) => ({ title, data: squad.filter((p) => p.position === position) }));
  const season = record(results);

  return (
    <SectionList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      sections={sections}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={false}
      renderItem={({ item }) => <PlayerRow player={item} />}
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" className="mb-inline mt-group px-margin font-display-semi text-[15px] leading-[20px] text-muted-foreground">
          {section.title}
        </Text>
      )}
      contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group }]}
      ListHeaderComponent={
        <View className="px-margin">
          <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
            {team.name.toUpperCase()}
          </Text>
          <View
            accessible
            accessibilityLabel={`This season: played ${season.played}, won ${season.won}, drawn ${season.drawn}, lost ${season.lost}, ${season.scored} goals for, ${season.conceded} against`}
            className="mt-inset flex-row rounded-card bg-card py-inset"
            style={{ borderWidth: 1, borderColor: c.border }}
          >
            <TableCell label="Played" value={season.played} />
            <TableCell label="Won" value={season.won} />
            <TableCell label="Drawn" value={season.drawn} />
            <TableCell label="Lost" value={season.lost} />
            <TableCell label="For" value={season.scored} />
            <TableCell label="Against" value={season.conceded} />
          </View>
        </View>
      }
    />
  );
}
