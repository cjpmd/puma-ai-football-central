import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getMatch, recordMatchEvent, removeMatchEvent, setMatchTimer } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { clockSeconds, clockText, eventWord, type Match, type MatchEvent, type MatchPlayer, sidesAfterSubstitutions } from "@/lib/match";
import { space } from "@/lib/theme";

const ACTIONS = [
  { type: "goal", label: "Goal" },
  { type: "assist", label: "Assist" },
  { type: "save", label: "Save" },
  { type: "yellow_card", label: "Yellow card" },
  { type: "red_card", label: "Red card" },
] as const;
type ActionType = (typeof ACTIONS)[number]["type"] | "substitution";

const chipOn = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4";
const chipOff = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15";

function Chip({ label, on, onPress, role = "button" }: { label: string; on?: boolean; onPress: () => void; role?: "button" | "tab" }) {
  return (
    <Pressable accessibilityRole={role} accessibilityState={role === "tab" ? { selected: !!on } : undefined} accessibilityLabel={label} onPress={onPress} className={on ? chipOn : chipOff}>
      <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{label}</Text>
    </Pressable>
  );
}

/** Game Day: the shared clock and what each player does, recorded as it happens by everyone on the touchline. */
export default function GameDayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [match, setMatch] = useState<Match | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "staff" | null>(null);
  const [teamIndex, setTeamIndex] = useState(0);
  const [periodIndex, setPeriodIndex] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // How far this phone's clock is from the server's, so every phone shows the same minute.
  const skew = useRef(0);
  const busy = useRef(false);

  const take = useCallback((next: Match) => {
    skew.current = new Date(next.serverTime).getTime() - Date.now();
    setMatch(next);
    setFailed(null);
    setNow(Date.now());
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await getMatch({ eventId: id });
      // An answer that set off before one of this phone's own changes would undo it on screen.
      if (!busy.current) take(next);
    } catch (error) {
      setMatch((current) => {
        if (!current) setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && error.status === 403 ? "staff" : "error");
        return current;
      });
    }
  }, [id, take]);

  // Others record the same match: while the screen is open it asks again every few seconds.
  useFocusEffect(
    useCallback(() => {
      void load();
      const poll = setInterval(() => void load(), 5000);
      return () => clearInterval(poll);
    }, [load]),
  );

  const running = match?.timer.running ?? false;
  useEffect(() => {
    if (!running) return;
    const second = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(second);
  }, [running]);

  const change = async (work: () => Promise<Match>, failure: string): Promise<boolean> => {
    busy.current = true;
    try {
      take(await work());
      return true;
    } catch (error) {
      toast.show({ message: error instanceof ApiError && error.status === 403 ? "Only staff listed on the team can record this match." : failure });
      return false;
    } finally {
      busy.current = false;
    }
  };

  if (!match) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed === "staff" ? (
          <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">Game Day is for the team's manager and coaches.</Text>
        ) : failed ? (
          <LoadFailed what="this match" unavailable={failed === "unavailable"} onRetry={() => void load()} />
        ) : (
          <ListSkeleton />
        )}
      </View>
    );
  }

  const team = match.teams[Math.min(teamIndex, match.teams.length - 1)];
  const period = team?.periods[Math.min(periodIndex, (team?.periods.length ?? 1) - 1)];
  const seconds = clockSeconds(match.timer, now + skew.current);
  const minute = Math.floor(seconds / 60);
  const sides = period ? sidesAfterSubstitutions(period, match.events) : { pitch: [], bench: [] };
  const inTeam = new Set((team?.periods ?? []).flatMap((p) => [...p.starters, ...p.substitutes].map((player) => player.id)));
  const timeline = [...match.events].filter((event) => inTeam.size === 0 || inTeam.has(event.playerId)).reverse();
  const tally = (playerId: string) => {
    const mine = match.events.filter((event) => event.playerId === playerId);
    const count = (type: string) => mine.filter((event) => event.type === type).length;
    return [
      count("goal") ? `${count("goal")} G` : null,
      count("assist") ? `${count("assist")} A` : null,
      count("save") ? `${count("save")} S` : null,
      count("red_card") ? "Red" : count("yellow_card") ? "Yellow" : null,
    ]
      .filter(Boolean)
      .join("  ");
  };

  const record = (player: MatchPlayer, type: ActionType, on?: MatchPlayer) => {
    setOpen(null);
    setSwapping(false);
    tick();
    void change(
      () => recordMatchEvent({ eventId: id, playerId: player.id, type, minute, ...(period ? { period: period.number } : {}), ...(on ? { playerOnId: on.id } : {}) }),
      "That wasn't recorded. Check your connection and try again.",
    ).then((saved) => {
      if (!saved) return;
      if (type === "goal") success();
      toast.show({ message: on ? `${on.name} on for ${player.name}, ${minute}'` : `${eventWord(type)}: ${player.name}, ${minute}'` });
    });
  };

  const takeBack = (event: MatchEvent) => {
    void change(() => removeMatchEvent({ id: event.id }), "That wasn't removed. Check your connection and try again.").then((removed) => {
      if (!removed) return;
      toast.show({
        message: `${eventWord(event.type)} removed`,
        action: {
          label: "Undo",
          onPress: () =>
            void change(
              () =>
                recordMatchEvent({
                  eventId: id,
                  playerId: event.playerId,
                  // A known kind goes back as it was; a kind this build does not know cannot be re-recorded from here.
                  type: (["goal", "assist", "save", "yellow_card", "red_card", "substitution"] as const).find((known) => known === event.type) ?? "goal",
                  ...(event.minute !== null ? { minute: event.minute } : {}),
                  ...(event.period !== null ? { period: event.period } : {}),
                  ...(event.playerOnId ? { playerOnId: event.playerOnId } : {}),
                }),
              "That wasn't put back. Check your connection.",
            ),
        },
      });
    });
  };

  const playerRow = (player: MatchPlayer, onPitch: boolean) => {
    const expanded = open === player.id;
    const marks = tally(player.id);
    return (
      <View key={player.id}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${player.name}, number ${player.squadNumber}${player.position ? `, ${player.position}` : ""}${marks ? `, ${marks}` : ""}`}
          onPress={() => {
            setOpen(expanded ? null : player.id);
            setSwapping(false);
          }}
          className="min-h-[52px] flex-row items-center gap-inset px-margin active:bg-secondary"
        >
          <Text className="w-[36px] text-right font-display text-[24px] leading-[28px] text-muted-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {player.squadNumber}
          </Text>
          <View className="flex-1">
            <Text className="text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
              {player.name}
            </Text>
            {player.position ? <Text className="text-[13px] leading-[16px] text-muted-foreground">{player.position}</Text> : null}
          </View>
          {marks ? <Text className="font-display-semi text-[15px] leading-[20px] text-primary">{marks}</Text> : null}
        </Pressable>
        {expanded ? (
          <View className="flex-row flex-wrap gap-stack px-margin pb-item pt-inline">
            {swapping
              ? [
                  ...(onPitch ? sides.bench : sides.pitch).map((other) => (
                    <Chip
                      key={other.id}
                      label={onPitch ? `${other.name} on` : `For ${other.name}`}
                      onPress={() => (onPitch ? record(player, "substitution", other) : record(other, "substitution", player))}
                    />
                  )),
                  <Chip key="back" label="Back" onPress={() => setSwapping(false)} />,
                ]
              : [
                  ...ACTIONS.map((action) => <Chip key={action.type} label={action.label} onPress={() => record(player, action.type)} />),
                  (onPitch ? sides.bench : sides.pitch).length > 0 ? (
                    <Chip key="sub" label={onPitch ? "Substitute off" : "Bring on"} onPress={() => setSwapping(true)} />
                  ) : null,
                ]}
          </View>
        ) : null}
      </View>
    );
  };

  const header = (
    <View>
      <View className="px-margin">
        <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground" numberOfLines={2}>
          {`V ${match.opponent.toUpperCase()}`}
        </Text>
        <View className="mt-stack flex-row items-end justify-between gap-item">
          <Text
            accessibilityRole="timer"
            accessibilityLabel={`Match clock ${minute} minutes ${seconds % 60} seconds, ${running ? "running" : "stopped"}`}
            className={running ? "font-display text-[84px] leading-[88px] text-primary" : "font-display text-[84px] leading-[88px] text-foreground"}
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {clockText(seconds)}
          </Text>
          {team && (team.scored !== null || team.conceded !== null) ? (
            <Text accessibilityLabel={`Score ${team.scored ?? 0} ${team.conceded ?? 0}`} className="pb-stack font-display text-[44px] leading-[48px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
              {team.scored ?? 0}–{team.conceded ?? 0}
            </Text>
          ) : null}
        </View>
        <View className="mt-item flex-row gap-stack">
          <Button
            className="min-h-[52px] flex-1"
            onPress={() => void change(() => setMatchTimer({ eventId: id, action: running ? "pause" : "start" }), "The clock didn't change. Check your connection.")}
          >
            {running ? "Pause" : seconds > 0 ? "Resume" : "Start"}
          </Button>
          {seconds > 0 && !running ? (
            <Button
              variant="tinted"
              className="min-h-[52px]"
              onPress={() => {
                if (!resetting) return setResetting(true);
                setResetting(false);
                void change(() => setMatchTimer({ eventId: id, action: "reset" }), "The clock didn't reset. Check your connection.");
              }}
            >
              {resetting ? "Reset to 0:00?" : "Reset"}
            </Button>
          ) : null}
        </View>
        <Button variant="tinted" className="mt-stack" onPress={() => router.push({ pathname: "/match/report", params: { id } })}>
          Match report
        </Button>

        {match.teams.length > 1 ? (
          <View className="mt-group flex-row flex-wrap gap-stack">
            {match.teams.map((option, index) => (
              <Chip
                key={option.number}
                role="tab"
                label={option.label}
                on={option === team}
                onPress={() => {
                  setTeamIndex(index);
                  setPeriodIndex(0);
                  setOpen(null);
                }}
              />
            ))}
          </View>
        ) : null}
        {team && team.periods.length > 1 ? (
          <View className="mt-item flex-row flex-wrap gap-stack">
            {team.periods.map((option, index) => (
              <Chip
                key={option.number}
                role="tab"
                label={`Period ${option.number}`}
                on={option === period}
                onPress={() => {
                  setPeriodIndex(index);
                  setOpen(null);
                }}
              />
            ))}
          </View>
        ) : null}
      </View>

      {period ? (
        <>
          <Text accessibilityRole="header" className="mb-inline mt-group px-margin font-display-semi text-[15px] leading-[20px] text-muted-foreground">
            {["ON THE PITCH", period.formation, period.minutes ? `${period.minutes} MIN` : null].filter(Boolean).join("  ·  ")}
          </Text>
          {sides.pitch.map((player) => playerRow(player, true))}
          {sides.bench.length > 0 ? (
            <Text accessibilityRole="header" className="mb-inline mt-group px-margin font-display-semi text-[15px] leading-[20px] text-muted-foreground">
              BENCH
            </Text>
          ) : null}
          {sides.bench.map((player) => playerRow(player, false))}
        </>
      ) : (
        <Text className="mt-group px-margin text-[17px] leading-[22px] text-muted-foreground">
          No team has been picked for this match yet. Pick the team first, then record the match here.
        </Text>
      )}

      {timeline.length > 0 ? (
        <Text accessibilityRole="header" className="mb-stack mt-pause px-margin font-display text-[22px] leading-[28px] text-foreground">
          RECORDED
        </Text>
      ) : null}
    </View>
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={timeline}
      keyExtractor={(event) => event.id}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={header}
      renderItem={({ item }) => (
        <View className="min-h-[52px] flex-row items-center gap-inset px-margin">
          <Text className="w-[44px] font-display text-[22px] leading-[28px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
            {item.minute !== null ? `${item.minute}'` : ""}
          </Text>
          <View className="flex-1">
            <Text className="text-[17px] leading-[22px] text-foreground" numberOfLines={1}>
              {item.type === "substitution" && item.playerOnName ? `${item.playerOnName} on for ${item.playerName}` : `${eventWord(item.type)}: ${item.playerName}`}
            </Text>
            {item.note || item.period !== null ? (
              <Text className="text-[13px] leading-[16px] text-muted-foreground" numberOfLines={1}>
                {[item.period !== null ? `Period ${item.period}` : null, item.note].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${eventWord(item.type)} for ${item.playerName}`}
            onPress={() => takeBack(item)}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-2 active:bg-secondary"
          >
            <Text className="text-[15px] text-muted-foreground">Remove</Text>
          </Pressable>
        </View>
      )}
    />
  );
}
