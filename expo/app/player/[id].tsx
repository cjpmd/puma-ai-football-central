import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { ApiError, getPlayer, type GetPlayerOutput } from "@/lib/api.gen";
import { atTime, monthShort } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space, useThemeColors } from "@/lib/theme";

type Game = GetPlayerOutput["games"][number];

const words = (text: string) => text.replace(/[_-]/g, " ").replace(/^./, (first) => first.toUpperCase());

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
      {children}
    </Text>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} className="w-1/3 py-stack">
      <Text className="font-display text-[34px] leading-[38px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
      <Text className="text-[13px] leading-[16px] text-muted-foreground">{label}</Text>
    </View>
  );
}

function Bar({ label, value, max, unit }: { label: string; value: number; max: number; unit: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value} ${unit}`} className="py-[6px]">
      <View className="flex-row items-baseline justify-between gap-item">
        <Text className="flex-1 text-[15px] leading-[20px] text-foreground" numberOfLines={1}>
          {label}
        </Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
          {value} {unit}
        </Text>
      </View>
      <View className="mt-inline h-[6px] overflow-hidden rounded-full bg-secondary">
        <View className="h-[6px] rounded-full bg-primary" style={{ width: `${max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0}%` }} />
      </View>
    </View>
  );
}

function GameRow({ game }: { game: Game }) {
  const date = game.date ? atTime(game.date, null) : null;
  const did = [
    game.goals > 0 ? `${game.goals} ${game.goals === 1 ? "goal" : "goals"}` : null,
    game.assists > 0 ? `${game.assists} ${game.assists === 1 ? "assist" : "assists"}` : null,
    game.saves > 0 ? `${game.saves} ${game.saves === 1 ? "save" : "saves"}` : null,
    game.captain ? "Captain" : null,
    game.playerOfTheMatch ? "Player of the match" : null,
    game.substitute ? "From the bench" : null,
  ].filter(Boolean);
  const where = game.positions.map((entry) => entry.position).join(", ");
  return (
    <View accessible className="min-h-[60px] flex-row items-center gap-inset px-margin py-stack">
      <View className="w-[44px] items-center">
        <Text className="font-display text-[24px] leading-[28px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
          {date ? date.getDate() : ""}
        </Text>
        <Text className="font-display-semi text-[13px] leading-[16px] text-muted-foreground">{date ? monthShort(date).toUpperCase() : ""}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
          {game.opponent ? `v ${game.opponent}` : "Match"}
        </Text>
        <Text className="text-[15px] leading-[20px] text-muted-foreground" numberOfLines={2}>
          {[where, ...did].filter(Boolean).join(" · ") || "Played"}
        </Text>
      </View>
      <Text className="font-display text-[22px] leading-[28px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
        {game.minutes}'
      </Text>
    </View>
  );
}

/** A player's profile: what they have done in matches, where they play, and what the coaches have set and said. */
export default function PlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const c = useThemeColors();
  const [player, setPlayer] = useState<GetPlayerOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "private" | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setPlayer(await getPlayer({ id }));
    } catch (error) {
      setFailed(
        error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && (error.status === 403 || error.status === 404) ? "private" : "error",
      );
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!player) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed === "private" ? (
          <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">
            This player's profile is only shared with the team's staff and the player's own family.
          </Text>
        ) : failed ? (
          <LoadFailed what="this player" unavailable={failed === "unavailable"} onRetry={() => void load()} />
        ) : (
          <ListSkeleton hero={false} />
        )}
      </View>
    );
  }

  const totals = player.totals;
  const mostMinutes = Math.max(0, ...player.positions.map((entry) => entry.minutes));
  const groups = [...new Set(player.attributes.map((attribute) => attribute.group))];
  const fitness = player.fitness === "red" ? "Not available" : player.fitness === "amber" ? "Doubtful" : null;

  const header = (
    <View className="px-margin">
      <View className="flex-row items-center gap-inset">
        {player.photoUrl ? (
          <Image
            source={{ uri: player.photoUrl }}
            accessibilityLabel={`Photo of ${player.name}`}
            contentFit="cover"
            style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.secondary }}
          />
        ) : null}
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-display text-[40px] leading-[44px] text-foreground">
            {player.name.toUpperCase()}
          </Text>
          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
            {[`Number ${player.squadNumber}`, player.goalkeeper ? "Goalkeeper" : "Outfield", fitness].filter(Boolean).join("  ·  ")}
          </Text>
        </View>
      </View>

      {totals ? (
        <>
          <Heading>MATCH RECORD</Heading>
          <View className="flex-row flex-wrap">
            <Count label="Games" value={totals.games} />
            <Count label="Minutes" value={totals.minutes} />
            <Count label="Goals" value={totals.goals} />
            <Count label="Assists" value={totals.assists} />
            <Count label="Saves" value={totals.saves} />
            <Count label="Captain" value={totals.captain} />
            <Count label="Player of match" value={totals.playerOfTheMatch} />
            <Count label="Yellow cards" value={totals.yellowCards} />
            <Count label="Red cards" value={totals.redCards} />
          </View>
        </>
      ) : (
        <Text className="mt-group text-[17px] leading-[22px] text-muted-foreground">This team keeps match numbers with its staff.</Text>
      )}

      {player.positions.length > 0 ? (
        <>
          <Heading>MINUTES BY POSITION</Heading>
          {player.positions.map((entry) => (
            <Bar key={entry.position} label={entry.position} value={entry.minutes} max={mostMinutes} unit="min" />
          ))}
        </>
      ) : null}

      {player.games.length > 0 ? <Heading>RECENT GAMES</Heading> : null}
    </View>
  );

  const footer = (
    <View className="px-margin">
      {groups.map((group) => (
        <View key={group}>
          <Heading>{`${words(group).toUpperCase()} ATTRIBUTES`}</Heading>
          {player.attributes
            .filter((attribute) => attribute.group === group)
            .map((attribute) => (
              <Bar key={attribute.name} label={attribute.name} value={attribute.value} max={10} unit="of 10" />
            ))}
        </View>
      ))}

      {player.objectives.length > 0 ? <Heading>OBJECTIVES</Heading> : null}
      {player.objectives.map((objective, index) => (
        <View key={`${objective.title}-${index}`} accessible className="py-stack">
          <View className="flex-row items-baseline justify-between gap-item">
            <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{objective.title}</Text>
            {objective.status ? (
              <Text className={objective.status === "complete" ? "text-[15px] leading-[20px] text-success" : "text-[15px] leading-[20px] text-primary"}>
                {words(objective.status)}
              </Text>
            ) : null}
          </View>
          {objective.description ? <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">{objective.description}</Text> : null}
        </View>
      ))}

      {player.comments.length > 0 ? <Heading>COACH COMMENTS</Heading> : null}
      {player.comments.map((comment, index) => {
        const when = comment.date ? new Date(comment.date) : null;
        const stamp = when && !Number.isNaN(when.getTime()) ? `${when.getDate()} ${monthShort(when)} ${when.getFullYear()}` : null;
        return (
          <View key={`${comment.text}-${index}`} accessible className="py-stack">
            <Text className="text-[17px] leading-[24px] text-foreground">{comment.text}</Text>
            <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
              {[comment.by && comment.by !== "Current User" ? comment.by : null, stamp].filter(Boolean).join(", ")}
            </Text>
          </View>
        );
      })}

      {player.medical ? (
        <>
          <Heading>MEDICAL</Heading>
          {player.medical.conditions ? (
            <View accessible className="py-stack">
              <Text className="text-[13px] leading-[16px] text-muted-foreground">Conditions</Text>
              <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{player.medical.conditions}</Text>
            </View>
          ) : null}
          {player.medical.treatment ? (
            <View accessible className="py-stack">
              <Text className="text-[13px] leading-[16px] text-muted-foreground">Treatment</Text>
              <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{player.medical.treatment}</Text>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={player.games}
      keyExtractor={(game, index) => `${game.id}-${index}`}
      renderItem={({ item }) => <GameRow game={item} />}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
    />
  );
}
