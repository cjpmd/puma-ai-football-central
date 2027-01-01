import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { InviteByEmail } from "@/components/InviteByEmail";
import { MenuButton } from "@/components/native";
import { PlayerCard } from "@/components/PlayerCard";
import { PlainProfile } from "@/components/PlainProfile";
import { StyleBadge } from "@/components/StyleBadge";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changePlayerRecord, getPlayer, type GetPlayerOutput, removePlayerFromTeam } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { atTime, monthShort } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";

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

  // Read again on return, so a change made on another screen shows.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const router = useRouter();
  const toast = useToast();
  const { me } = useClub();
  const [leaving, setLeaving] = useState<"ask" | "busy" | null>(null);
  const change = (work: Parameters<typeof changePlayerRecord>[0]["change"], done: string, after?: () => void) => {
    void changePlayerRecord({ playerId: id, change: work })
      .then(() => {
        toast.show({ message: done });
        if (after) after();
        else void load();
      })
      .catch((error: unknown) =>
        toast.show({ message: error instanceof ApiError && error.status === 403 ? "Only the manager and coaches of both teams can do this." : "That wasn't saved. Check your connection and try again." }),
      );
  };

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
      {player.card.shown ? <PlayerCard player={player} onChanged={() => void load()} /> : <PlainProfile player={player} onChanged={() => void load()} />}
      {fitness ? <Text className={`mt-item text-[17px] font-semibold leading-[22px] text-destructive ${player.card.shown ? "text-center" : ""}`}>{fitness}</Text> : null}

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

  const manage = player.manage;
  const staff = manage !== null;
  const otherTeams = manage ? (me?.teams ?? []).filter((option) => option.isStaff && option.id !== manage.teamId) : [];
  const expires = manage?.parentCodeExpires ? new Date(manage.parentCodeExpires) : null;

  const footer = (
    <View className="px-margin">
      {player.playStyles.length > 0 ? <Heading>PLAY STYLES</Heading> : null}
      {player.playStyles.length > 0 ? (
        <View className="flex-row flex-wrap gap-stack">
          {player.playStyles.map((style) => (
            <View key={style.value} accessible accessibilityLabel={style.label} className="min-h-[40px] flex-row items-center gap-inline rounded-control bg-secondary px-4">
              <StyleBadge value={style.value} emoji={style.emoji} imageUrl={style.imageUrl} size={22} />
              <Text className="text-[15px] leading-[20px] text-foreground">{style.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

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
        <Pressable
          key={`${objective.title}-${index}`}
          accessible
          accessibilityRole={staff ? "button" : undefined}
          accessibilityHint={staff ? "Opens the objective to change it" : undefined}
          disabled={!staff}
          onPress={() => router.push({ pathname: "/player/note", params: { id, kind: "objective", objective: objective.id } })}
          className="py-stack active:bg-secondary"
        >
          <View className="flex-row items-baseline justify-between gap-item">
            <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{objective.title}</Text>
            {objective.status ? (
              <Text className={objective.status === "complete" ? "text-[15px] leading-[20px] text-success" : "text-[15px] leading-[20px] text-primary"}>
                {words(objective.status)}
              </Text>
            ) : null}
          </View>
          {objective.description ? <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">{objective.description}</Text> : null}
        </Pressable>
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

      {player.academyPlan ? (
        <Button className="mt-pause min-h-[52px]" onPress={() => router.push({ pathname: "/academy/plan", params: { playerId: id } })}>
          Academy plan
        </Button>
      ) : player.oldPassport ? (
        <Button className="mt-pause min-h-[52px]" onPress={() => router.push({ pathname: "/academy/passport", params: { playerId: id } })}>
          Development passport
        </Button>
      ) : null}
      <Button variant="tinted" className={player.academyPlan || player.oldPassport ? "mt-stack min-h-[52px]" : "mt-pause min-h-[52px]"} onPress={() => router.push({ pathname: "/training/[playerId]", params: { playerId: id } })}>
        Individual training
      </Button>

      {player.parents.length > 0 || staff ? <Heading>PARENTS AND GUARDIANS</Heading> : null}
      {player.parents.map((parent, index) => (
        <View key={`${parent.name}-${index}`} accessible className="py-stack">
          <Text className="text-[17px] leading-[22px] text-foreground">{parent.name}</Text>
          <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
            {[parent.linked ? "Has an account" : "No account yet", parent.email, parent.phone].filter(Boolean).join(" · ")}
          </Text>
        </View>
      ))}
      {staff && player.parents.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">No parent has linked their account yet. Give them the parent code below, or invite them by email.</Text> : null}

      {manage ? (
        <>
          <Heading>CODES</Heading>
          <View accessible className="py-stack">
            <Text className="text-[13px] leading-[16px] text-muted-foreground">Parent code</Text>
            <Text selectable className="mt-inline font-display text-[28px] leading-[32px] text-foreground">
              {manage.parentCode ?? "None yet"}
            </Text>
            {expires ? (
              <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
                {expires.getTime() < Date.now() ? "Expired" : "Works until"} {expires.getDate()} {monthShort(expires)} {expires.getFullYear()}
              </Text>
            ) : null}
          </View>
          <Button variant="tinted" onPress={() => change({ kind: "renewParentCode" }, "New parent code made. The old one no longer works.")}>
            New parent code
          </Button>
          <InviteByEmail label="Invite a parent or the player by email" roles={[{ label: "Parent", value: "parent" }, { label: "Player", value: "player" }]} to={me?.teams.find((entry) => entry.id === manage.teamId)?.name ?? "the team"} playerId={id} />
          <View accessible className="mt-item py-stack">
            <Text className="text-[13px] leading-[16px] text-muted-foreground">Player code</Text>
            <Text selectable className="mt-inline text-[17px] leading-[22px] text-foreground">
              {manage.playerCode ?? "None yet"}
            </Text>
          </View>
          <Button variant="tinted" onPress={() => change({ kind: "renewPlayerCode" }, "New player code made. The old one no longer works.")}>
            New player code
          </Button>

          <Heading>MANAGE</Heading>
          <View className="gap-stack">
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/player/edit", params: { id } })}>
              Edit details
            </Button>
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/player/attributes", params: { id } })}>
              Rate attributes
            </Button>
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/player/styles", params: { id } })}>
              Choose play styles
            </Button>
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/player/note", params: { id, kind: "objective" } })}>
              Add objective
            </Button>
            <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/player/note", params: { id, kind: "comment" } })}>
              Add coach comment
            </Button>
            {otherTeams.length > 0 ? (
              <View className="min-h-[44px] justify-center" style={{ zIndex: 1 }}>
                <MenuButton
                  label="Move to another team"
                  actions={otherTeams.map((option) => ({
                    label: option.name,
                    onPress: () => change({ kind: "transfer", toTeamId: option.id }, `${player.shownName} moved to ${option.name}`, () => router.back()),
                  }))}
                />
              </View>
            ) : null}
            {leaving ? (
              <View className="gap-stack rounded-card bg-card p-inset">
                <Text className="text-[17px] leading-[22px] text-foreground">
                  Mark {player.shownName} as having left the team? They come off the squad list; their match record stays with the club.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={leaving === "busy"}
                  onPress={() => {
                    setLeaving("busy");
                    void removePlayerFromTeam({ id })
                      .then(() => {
                        toast.show({ message: `${player.shownName} has left the team` });
                        router.back();
                      })
                      .catch(() => {
                        setLeaving(null);
                        toast.show({ message: "That wasn't saved. Check your connection and try again." });
                      });
                  }}
                  className="min-h-[52px] items-center justify-center rounded-control bg-destructive px-4 active:bg-destructive/90"
                >
                  <Text className="text-[17px] font-semibold text-destructive-foreground">{leaving === "busy" ? "Saving…" : "Player has left"}</Text>
                </Pressable>
                <Button variant="ghost" disabled={leaving === "busy"} onPress={() => setLeaving(null)}>
                  Keep in the squad
                </Button>
              </View>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setLeaving("ask")} className="min-h-[52px] items-center justify-center rounded-control px-4 active:bg-secondary">
                <Text className="text-[17px] text-destructive">Player has left the team</Text>
              </Pressable>
            )}
          </View>
        </>
      ) : null}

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
      ) : player.medicalHidden ? (
        <>
          <Heading>MEDICAL</Heading>
          <Text className="py-stack text-[15px] leading-[20px] text-muted-foreground">Only staff who look after this player can read medical notes.</Text>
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
