import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MenuButton, Stepper } from "@/components/native";
import { type Held, LineupBoard } from "@/components/LineupBoard";
import { PeriodBar } from "@/components/PeriodBar";
import { ListSkeleton } from "@/components/ScreenStates";
import { StaffPicks } from "@/components/StaffPicks";
import { Button } from "@/components/ui/Button";
import { useToast, useToastClearance } from "@/components/ui/Toast";
import { ApiError, getSelection, saveSelection } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { replacedBy } from "@/lib/pitch";
import { type Drop, dropPlayer, minutesOf, type PickedPeriod, type PickedTeam, placeOf, type Selection, toggleBench, withFormation, withoutPeriod, withPeriod } from "@/lib/selection";
import { hairline, space } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

const chipOn = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4";
const chipOff = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15";

/** The bar with the way back, at the top of the screen. */
const BAR = 52;

/** Picking the team for an event: the shape, who plays where in each period, the bench and the captain. */
export default function SelectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const router = useRouter();
  const toast = useToast();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [teams, setTeams] = useState<PickedTeam[]>([]);
  const [teamIndex, setTeamIndex] = useState(0);
  const [periodIndex, setPeriodIndex] = useState(0);
  const [held, setHeld] = useState<Held | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The message offering a removed period back. */
  const undo = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (undo.current !== null) toast.dismiss(undo.current);
    },
    [toast],
  );
  // The timeline stays at the foot of the screen, by the thumb, with the whole pitch above it.
  const dock = 48 + space.stack * 2 + Math.max(insets.bottom, space.stack);
  useToastClearance(dock - insets.bottom);

  useEffect(() => {
    let live = true;
    getSelection({ eventId: id })
      .then((found) => {
        if (!live) return;
        const first = found.formations[0];
        setSelection(found);
        setTeams(
          found.teams.length > 0 && found.teams.every((team) => team.periods.length > 0)
            ? found.teams
            : [{ number: 1, categoryId: null, captainId: null, staff: [], periods: [{ number: 1, formation: first?.id ?? "", minutes: found.defaultMinutes, starters: [], substitutes: [] }] }],
        );
      })
      .catch((error: unknown) => {
        if (live) setProblem(error instanceof ApiError && error.status === 403 ? "Picking the team is for its manager and coaches." : "The selection couldn't be opened. Check your connection and go back to try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  const team = teams[Math.min(teamIndex, teams.length - 1)];
  const period = team?.periods[Math.min(periodIndex, (team?.periods.length ?? 1) - 1)];
  const formation = selection?.formations.find((option) => option.id === period?.formation) ?? selection?.formations[0];

  if (!selection || !team || !period || !formation) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {problem ? <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">{problem}</Text> : <ListSkeleton hero={false} />}
      </View>
    );
  }

  const editTeam = (patch: (current: PickedTeam) => PickedTeam) => setTeams((before) => before.map((entry) => (entry.number === team.number ? patch(entry) : entry)));
  const editPeriod = (patch: (current: PickedPeriod) => PickedPeriod) =>
    editTeam((current) => ({ ...current, periods: current.periods.map((entry) => (entry.number === period.number ? patch(entry) : entry)) }));
  const nameOf = (playerId: string) => selection.squad.find((player) => player.id === playerId)?.name ?? "Player";
  const captainChoices = [...new Set(team.periods.flatMap((entry) => [...entry.starters.map((starter) => starter.playerId), ...entry.substitutes]))];
  // A player picked for another team in this event is marked, so nobody is picked twice by accident.
  const elsewhere = new Map<string, number>();
  for (const other of teams) {
    if (other.number === team.number) continue;
    for (const entry of other.periods) for (const playerId of [...entry.starters.map((starter) => starter.playerId), ...entry.substitutes]) elsewhere.set(playerId, other.number);
  }

  const minutes = minutesOf(team);
  const length = team.periods.reduce((sum, entry) => sum + entry.minutes, 0);
  const whoIs = (one: Held) => ("slot" in one ? period.starters.find((entry) => entry.slot === one.slot)?.playerId : one.benchPlayer);
  const move = (from: Held, to: Drop) => {
    const playerId = whoIs(from);
    if (playerId) editPeriod((current) => dropPlayer(current, playerId, to));
    setHeld(null);
  };
  /** The first tap picks up, the second puts down; the same shirt again lets go of it. */
  const tapped = (one: Held) => {
    tick();
    if (!held) return setHeld(one);
    const before = whoIs(held);
    const now = whoIs(one);
    if (before && before === now) return setHeld(null);
    if (before && ("slot" in held || "slot" in one)) return move(held, one);
    // An empty position was waiting for someone.
    if (now && "slot" in held) return move(one, held);
    setHeld(one);
  };

  const addTeam = () => {
    const number = Math.max(...teams.map((entry) => entry.number)) + 1;
    setTeams((before) => [...before, { number, categoryId: null, captainId: null, staff: [], periods: [{ number: 1, formation: formation.id, minutes: selection.defaultMinutes, starters: [], substitutes: [] }] }]);
    setTeamIndex(teams.length);
    setPeriodIndex(0);
    setHeld(null);
  };
  const addPeriod = () => {
    const last = team.periods[team.periods.length - 1] ?? period;
    // The next period starts as a copy of the last one: most of the team stays where it was.
    editTeam((current) => ({ ...current, periods: [...current.periods, { ...last, number: last.number + 1 }] }));
    setPeriodIndex(team.periods.length);
    setHeld(null);
  };

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await saveSelection({ eventId: id, teams });
      toast.show({ message: "Team saved" });
      router.back();
    } catch (error) {
      const refused = error instanceof ApiError && error.status === 403;
      const invalid = error instanceof ApiError && error.status === 400;
      setProblem(refused ? "Only the team's manager and coaches can pick the team." : invalid ? `${serverReason(error)}.` : "The team wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  /** Where everyone stands in a period, to tell who has come on since the one before. */
  const standing = (one: PickedPeriod | undefined) => {
    const positions = selection.formations.find((option) => option.id === one?.formation)?.positions ?? [];
    return (one?.starters ?? []).flatMap(({ slot, playerId }) => (positions[slot] ? [{ playerId, x: positions[slot].x, y: positions[slot].y }] : []));
  };
  const earlier = team.periods[team.periods.indexOf(period) - 1];
  const replaced = earlier ? replacedBy(standing(earlier), standing(period)) : new Map<string, string>();

  /** Whatever comes next takes its place, so the same spot stays chosen; Undo puts it back. */
  const removePeriod = () => {
    const at = team.periods.indexOf(period);
    if (at < 1) return;
    const { number } = team;
    const change = (patch: (current: PickedTeam) => PickedTeam) => setTeams((before) => before.map((entry) => (entry.number === number ? patch(entry) : entry)));
    change((current) => ({ ...current, periods: withoutPeriod(current.periods, at) }));
    setPeriodIndex(Math.min(at, team.periods.length - 2));
    setHeld(null);
    if (undo.current !== null) toast.dismiss(undo.current);
    undo.current = toast.show({
      message: `Period ${period.number} removed`,
      action: {
        label: "Undo",
        onPress: () => {
          change((current) => ({ ...current, periods: withPeriod(current.periods, at, period) }));
          setTeamIndex(teams.indexOf(team));
          setPeriodIndex(at);
          setHeld(null);
        },
      },
    });
  };

  const header = (
    <View className="px-margin">
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        PICK THE TEAM
      </Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {selection.title} · {selection.gameFormat}
      </Text>

      {/* One line however many teams there are: it slides sideways, past the page's margins. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" className="mt-inset" style={{ marginHorizontal: -space.margin }} contentContainerStyle={{ gap: space.stack, paddingHorizontal: space.margin }}>
        {teams.map((option, index) => (
          <Pressable
            key={option.number}
            accessibilityRole="tab"
            accessibilityState={{ selected: option === team }}
            onPress={() => {
              setTeamIndex(index);
              setPeriodIndex(0);
              setHeld(null);
            }}
            className={option === team ? chipOn : chipOff}
          >
            <Text className={option === team ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>
              {selection.categories.find((category) => category.id === option.categoryId)?.name ?? `Team ${option.number}`}
            </Text>
          </Pressable>
        ))}
        {teams.length < 8 ? (
          <Pressable accessibilityRole="button" onPress={addTeam} className={chipOff}>
            <Text className="text-[15px] text-primary">Add team</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <View className="mt-stack flex-row flex-wrap items-center gap-inset" style={{ zIndex: 1 }}>
        <MenuButton
          label={`Formation ${formation.id}`}
          actions={selection.formations.map((option) => ({
            label: option.id,
            onPress: () => {
              editPeriod((current) => withFormation(current, option.id, option.positions.length));
              setHeld(null);
            },
          }))}
        />
        <MenuButton
          label={team.captainId ? `Captain ${selection.squad.find((player) => player.id === team.captainId)?.name ?? "Player"}` : "Choose captain"}
          actions={[
            ...captainChoices.map((playerId) => ({ label: nameOf(playerId), onPress: () => editTeam((current) => ({ ...current, captainId: playerId })) })),
            { label: "No captain", onPress: () => editTeam((current) => ({ ...current, captainId: null })) },
          ]}
        />
      </View>

      <View className="mt-item">
        <LineupBoard
          look={selection.look}
          chosen={held}
          onTap={tapped}
          onMove={move}
          onDragging={setDragging}
          tallest={window.height - insets.top - BAR - dock}
          bench={period.substitutes.flatMap((playerId) => {
            const player = selection.squad.find((entry) => entry.id === playerId);
            return player ? [{ id: player.id, name: player.name, number: player.squadNumber, goalkeeper: player.goalkeeper }] : [];
          })}
          players={formation.positions.map((position, index) => {
            const holder = period.starters.find((entry) => entry.slot === index)?.playerId;
            const player = holder ? selection.squad.find((entry) => entry.id === holder) : undefined;
            return {
              key: `${formation.id}-${index}`,
              x: position.x,
              y: position.y,
              position: position.short,
              player: player ? { name: player.name, number: player.squadNumber, captain: team.captainId === player.id, replaced: replaced.has(player.id) ? nameOf(replaced.get(player.id)!) : null } : null,
            };
          })}
        />
      </View>

      <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-muted-foreground">
        {held && "slot" in held
          ? `Now tap who plays ${formation.positions[held.slot]?.name ?? "here"}: someone on the pitch, the bench or the list.`
          : held
            ? `Now tap where ${nameOf(held.benchPlayer)} plays.`
            : "Hold a shirt and drag it to swap. Or tap one, then tap where it goes."}
      </Text>
      {held && "slot" in held && period.starters.some((entry) => entry.slot === held.slot) ? (
        <Button
          variant="ghost"
          onPress={() => {
            const holder = period.starters.find((entry) => entry.slot === held.slot)?.playerId;
            if (holder) editPeriod((current) => dropPlayer(current, holder, "bench"));
            setHeld(null);
          }}
        >
          Move to the bench
        </Button>
      ) : null}

      <View className="mt-item">
        <Stepper label={`Minutes in period ${period.number}`} value={period.minutes} min={1} max={200} step={5} onChange={(minutes) => editPeriod((current) => ({ ...current, minutes }))} />
        <StaffPicks people={selection.staff} chosen={team.staff} onChange={(staff) => editTeam((current) => ({ ...current, staff }))} />
        {selection.categories.length > 0 ? (
          <View className="min-h-[52px] flex-row items-center justify-between gap-item" style={{ zIndex: 1 }}>
            <Text className="text-[17px] leading-[22px] text-foreground">Category</Text>
            <MenuButton
              label={selection.categories.find((category) => category.id === team.categoryId)?.name ?? "Choose"}
              actions={[
                ...selection.categories.map((category) => ({ label: category.name, onPress: () => editTeam((current) => ({ ...current, categoryId: category.id })) })),
                { label: "No category", onPress: () => editTeam((current) => ({ ...current, categoryId: null })) },
              ]}
            />
          </View>
        ) : null}
      </View>

      {minutes.length > 0 ? (
        <View className="mt-group">
          <Text accessibilityRole="header" className="mb-stack font-display-semi text-[15px] leading-[20px] text-muted-foreground">
            {`TIME ON THE PITCH · ${length} MIN`}
          </Text>
          <View className="flex-row flex-wrap gap-stack">
            {minutes.map((entry) => (
              <View
                key={entry.playerId}
                accessible
                accessibilityLabel={`${nameOf(entry.playerId)}, ${entry.minutes} minutes`}
                className={`min-h-[32px] flex-row items-center gap-inline rounded-full px-3 ${entry.minutes === 0 ? "border border-destructive" : entry.minutes >= length ? "border border-primary bg-primary/20" : "border border-border bg-secondary"}`}
              >
                <Text className="text-[13px] font-semibold leading-[18px] text-foreground">{nameOf(entry.playerId)}</Text>
                <Text className={`text-[13px] leading-[18px] ${entry.minutes === 0 ? "text-destructive" : "text-muted-foreground"}`} style={{ fontVariant: ["tabular-nums"] }}>
                  {entry.minutes}'
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      <Text accessibilityRole="header" className="mb-inline mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">
        SQUAD
      </Text>
    </View>
  );

  const footer = (
    <View className="mt-group gap-stack px-margin">
      {teams.length > 1 ? (
        <Button
          variant="ghost"
          onPress={() => {
            setTeams((before) => before.filter((entry) => entry.number !== team.number));
            setTeamIndex(0);
            setPeriodIndex(0);
            setHeld(null);
          }}
        >
          {`Remove team ${team.number}`}
        </Button>
      ) : null}
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="text-[15px] leading-[20px] text-destructive">
          {problem}
        </Text>
      ) : null}
      <Button className="min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
        {busy ? "Saving…" : "Save team"}
      </Button>
    </View>
  );

  return (
    <View className="flex-1 bg-background">
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={selection.squad}
      keyExtractor={(player) => player.id}
      extraData={[period, held, team.captainId]}
      // A shirt in the air moves over a page that holds still.
      scrollEnabled={!dragging}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: space.group }]}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      renderItem={({ item: player }) => {
        const place = placeOf(period, player.id);
        const where = place === "bench" ? "Bench" : place ? (formation.positions[place.slot]?.short ?? "") : elsewhere.has(player.id) ? `Team ${elsewhere.get(player.id)}` : "";
        const reply = player.going === true ? "Going" : player.going === false ? "Can't make it" : "No reply";
        const fit = player.fitness === "red" ? "Not available" : player.fitness === "amber" ? "Doubtful" : null;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${player.name}, number ${player.squadNumber}, ${reply}${fit ? `, ${fit}` : ""}${player.playDown ? `, ${player.playDown}` : ""}${where ? `, ${where}` : ", not picked"}`}
            onPress={() => {
              tick();
              if (held && "slot" in held) {
                editPeriod((current) => dropPlayer(current, player.id, held));
                setHeld(null);
              } else editPeriod((current) => toggleBench(current, player.id));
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
              <Text className={player.going === true ? "text-[13px] leading-[16px] text-success" : "text-[13px] leading-[16px] text-muted-foreground"}>
                {[reply, fit, player.goalkeeper ? "Goalkeeper" : null].filter(Boolean).join(" · ")}
              </Text>
              {player.playDown ? <Text className="text-[13px] leading-[16px] text-destructive">{`${player.playDown.charAt(0).toUpperCase()}${player.playDown.slice(1)}`}</Text> : null}
            </View>
            <Text className={place ? "font-display-semi text-[17px] leading-[22px] text-primary" : "text-[15px] leading-[20px] text-muted-foreground"}>{where}</Text>
          </Pressable>
        );
      }}
    />
      <View className="border-border bg-card" style={{ borderTopWidth: hairline, paddingTop: space.stack, paddingBottom: Math.max(insets.bottom, space.stack) + space.stack }}>
        <View style={[readable, { paddingHorizontal: space.margin }]}>
          <PeriodBar
            periods={team.periods}
            index={Math.min(periodIndex, team.periods.length - 1)}
            onChange={(next) => {
              setPeriodIndex(next);
              setHeld(null);
            }}
            onAdd={team.periods.length < 12 ? addPeriod : undefined}
            onRemove={removePeriod}
          />
        </View>
      </View>
    </View>
  );
}
