import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PeriodBar } from "@/components/PeriodBar";
import { PitchBoard } from "@/components/Pitch";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Shirt } from "@/components/Shirt";
import { Button } from "@/components/ui/Button";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, getMatch, recordMatchEvent, removeMatchEvent, setMatchTimer } from "@/lib/api.gen";
import { success, tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { cameOnFor, changesBetween, clockSeconds, clockText, endsOf, eventWord, type Match, type MatchEvent, type MatchPlayer, periodAt, sidesAfterSubstitutions } from "@/lib/match";
import { hairline, space } from "@/lib/theme";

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

/** The bar with the way back, and the periods at the foot with a line above them: what the pitch has to fit between. */
const BAR = 52;
const DOCK = 100;

/** Game Day: the shared clock and what each player does, recorded as it happens by everyone on the touchline. */
export default function GameDayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [match, setMatch] = useState<Match | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "staff" | null>(null);
  const [teamIndex, setTeamIndex] = useState(0);
  // Null follows the clock from one period to the next; a period someone chose stays until they go back to the clock's.
  const [picked, setPicked] = useState<number | null>(null);
  const window = useWindowDimensions();
  const [dock, setDock] = useState(0);
  useToastClearance(dock - insets.bottom);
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
  const seconds = clockSeconds(match.timer, now + skew.current);
  const minute = Math.floor(seconds / 60);
  const periods = team?.periods ?? [];
  const live = periodAt(periods, minute);
  const periodIndex = Math.min(picked ?? live, Math.max(0, periods.length - 1));
  const period = periods[periodIndex];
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

  const everyone = new Map(periods.flatMap((one) => [...one.starters, ...one.substitutes]).map((player) => [player.id, player]));
  const nameOf = (playerId: string) => everyone.get(playerId)?.name ?? "Player";
  const onFor = cameOnFor(periods, periodIndex, match.events);
  const chosen = [...sides.pitch, ...sides.bench].find((player) => player.id === open);
  const chosenOnPitch = sides.pitch.some((player) => player.id === open);
  const choose = (player: MatchPlayer) => {
    tick();
    setSwapping(false);
    setOpen(open === player.id ? null : player.id);
  };
  const next = periods[periodIndex + 1];
  const changes = next ? [...changesBetween(sides.pitch, next.starters)].map(([on, off]) => `${nameOf(on)} for ${nameOf(off)}`) : [];

  const header = (
    <View className="px-margin">
      <Text accessibilityRole="header" className="font-display text-[28px] leading-[34px] text-foreground" numberOfLines={1}>
        {`V ${match.opponent.toUpperCase()}`}
      </Text>
      <View className="flex-row items-center gap-item">
        <Text
          accessibilityRole="timer"
          accessibilityLabel={`Match clock ${minute} minutes ${seconds % 60} seconds, ${running ? "running" : "stopped"}`}
          className={running ? "font-display text-[56px] leading-[62px] text-primary" : "font-display text-[56px] leading-[62px] text-foreground"}
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {clockText(seconds)}
        </Text>
        <View className="flex-1 flex-row justify-end gap-stack">
          {seconds > 0 && !running ? (
            <Button
              variant="tinted"
              className="min-h-[48px]"
              onPress={() => {
                if (!resetting) return setResetting(true);
                setResetting(false);
                void change(() => setMatchTimer({ eventId: id, action: "reset" }), "The clock didn't reset. Check your connection.");
              }}
            >
              {resetting ? "To 0:00?" : "Reset"}
            </Button>
          ) : null}
          <Button
            className="min-h-[48px]"
            onPress={() => {
              setResetting(false);
              void change(() => setMatchTimer({ eventId: id, action: running ? "pause" : "start" }), "The clock didn't change. Check your connection.");
            }}
          >
            {running ? "Pause" : seconds > 0 ? "Resume" : "Start"}
          </Button>
        </View>
      </View>
      <View className="mb-stack min-h-[44px] flex-row items-center gap-item">
        {match.teams.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" className="flex-1" contentContainerStyle={{ gap: space.stack }}>
            {match.teams.map((option, index) => (
              <Chip
                key={option.number}
                role="tab"
                label={option.label}
                on={option === team}
                onPress={() => {
                  setTeamIndex(index);
                  setPicked(null);
                  setOpen(null);
                }}
              />
            ))}
          </ScrollView>
        ) : (
          <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{period?.formation ?? ""}</Text>
        )}
        {team && (team.scored !== null || team.conceded !== null) ? (
          <Text accessibilityLabel={`Score ${team.scored ?? 0} ${team.conceded ?? 0}`} className="font-display text-[34px] leading-[40px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
            {team.scored ?? 0}–{team.conceded ?? 0}
          </Text>
        ) : null}
      </View>

      {period ? (
        <>
          <PitchBoard
            look={match.look}
            tallest={window.height - insets.top - BAR - DOCK - insets.bottom}
            chosen={sides.pitch.findIndex((player) => player.id === open)}
            onPress={(index) => choose(sides.pitch[index]!)}
            players={sides.pitch.map((player) => ({
              key: player.id,
              x: player.x,
              y: player.y,
              position: player.position,
              player: { name: player.name, number: player.squadNumber, captain: period.captainId === player.id, replaced: onFor.has(player.id) ? nameOf(onFor.get(player.id)!) : null, marks: tally(player.id) },
            }))}
          />
          {sides.bench.length > 0 ? (
            <View className="bg-card pb-stack pt-stack" style={{ marginHorizontal: -space.margin, paddingHorizontal: space.stack }}>
              <Text accessibilityRole="header" className="px-stack font-display-semi text-[15px] leading-[20px] text-foreground">
                {`BENCH · ${sides.bench.length}`}
              </Text>
              <View className="flex-row flex-wrap">
                {sides.bench.map((player) => {
                  const on = open === player.id;
                  const marks = tally(player.id);
                  return (
                    <Pressable
                      key={player.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={[player.name, "on the bench", marks].filter(Boolean).join(", ")}
                      onPress={() => choose(player)}
                      style={{ width: "20%", alignItems: "center", paddingTop: space.stack }}
                    >
                      <Shirt design={player.goalkeeper ? match.look.keeperKit : match.look.kit} width={46} number={player.squadNumber} />
                      <Text numberOfLines={1} className={`mt-px overflow-hidden rounded-[6px] px-1 text-[12px] font-semibold leading-[17px] ${on ? "bg-primary text-primary-foreground" : "text-foreground"}`}>
                        {player.name}
                      </Text>
                      {marks ? <Text className="text-[11px] leading-[14px] text-primary">{marks}</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </>
      ) : (
        <Text className="mt-item text-[17px] leading-[22px] text-muted-foreground">No team has been picked for this match yet. Pick the team first, then record the match here.</Text>
      )}

      <Button variant="tinted" className="mt-group" onPress={() => router.push({ pathname: "/match/report", params: { id } })}>
        Match report
      </Button>
      {timeline.length > 0 ? (
        <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[22px] leading-[28px] text-foreground">
          RECORDED
        </Text>
      ) : null}
    </View>
  );

  // What to do with the player just pressed, or else the periods and who to get ready: always under the thumb, never over the pitch's players.
  const foot = !period ? null : (
    <View
      onLayout={(event) => setDock(event.nativeEvent.layout.height)}
      className="border-border bg-card"
      style={{ borderTopWidth: hairline, paddingTop: space.stack, paddingBottom: Math.max(insets.bottom, space.stack) + space.stack }}
    >
      <View style={[readable, { paddingHorizontal: space.margin }]}>
        {chosen ? (
          <>
            <View className="min-h-[44px] flex-row items-center justify-between gap-item">
              <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
                {swapping ? (chosenOnPitch ? `Who comes on for ${chosen.name}?` : `Who goes off for ${chosen.name}?`) : `${chosen.name}, ${minute}'`}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => (swapping ? setSwapping(false) : setOpen(null))}
                className="min-h-[44px] justify-center px-2 active:opacity-60"
              >
                <Text className="text-[15px] font-semibold text-primary">{swapping ? "Back" : "Close"}</Text>
              </Pressable>
            </View>
            <View className="flex-row flex-wrap gap-stack pb-inline">
              {swapping
                ? (chosenOnPitch ? sides.bench : sides.pitch).map((other) => (
                    <Chip key={other.id} label={other.name} onPress={() => (chosenOnPitch ? record(chosen, "substitution", other) : record(other, "substitution", chosen))} />
                  ))
                : [
                    ...ACTIONS.map((action) => <Chip key={action.type} label={action.label} onPress={() => record(chosen, action.type)} />),
                    (chosenOnPitch ? sides.bench : sides.pitch).length > 0 ? <Chip key="sub" label={chosenOnPitch ? "Take off" : "Bring on"} onPress={() => setSwapping(true)} /> : null,
                  ]}
            </View>
          </>
        ) : (
          <>
            {changes.length > 0 ? (
              <Text className="mb-stack text-[13px] leading-[18px] text-muted-foreground" numberOfLines={2}>
                <Text className="font-semibold text-foreground">{`At ${endsOf(periods)[periodIndex]}': `}</Text>
                {changes.join(", ")}
              </Text>
            ) : null}
            {periods.length > 1 ? (
              <PeriodBar
                periods={periods.map(({ number, minutes }) => ({ number, minutes: minutes ?? 0 }))}
                index={periodIndex}
                onChange={(index) => {
                  setPicked(index === live ? null : index);
                  setOpen(null);
                }}
              />
            ) : null}
          </>
        )}
      </View>
    </View>
  );

  return (
    <View className="flex-1 bg-background">
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={timeline}
      keyExtractor={(event) => event.id}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: (period ? 0 : insets.bottom) + space.group }]}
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
      {foot}
    </View>
  );
}
