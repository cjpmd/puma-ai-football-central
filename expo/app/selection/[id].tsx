import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MenuButton, Stepper } from "@/components/native";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getSelection, saveSelection } from "@/lib/api.gen";
import { tick } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { type PickedPeriod, type PickedTeam, placeInSlot, placeOf, type Selection, toggleBench, withFormation } from "@/lib/selection";
import { space, useThemeColors } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

const TOKEN = 40;
const chipOn = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4";
const chipOff = "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15";
const surname = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;

/** Picking the team for an event: the shape, who plays where in each period, the bench and the captain. */
export default function SelectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const c = useThemeColors();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [teams, setTeams] = useState<PickedTeam[]>([]);
  const [teamIndex, setTeamIndex] = useState(0);
  const [periodIndex, setPeriodIndex] = useState(0);
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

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
            : [{ number: 1, categoryId: null, captainId: null, periods: [{ number: 1, formation: first?.id ?? "", minutes: found.defaultMinutes, starters: [], substitutes: [] }] }],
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

  const addTeam = () => {
    const number = Math.max(...teams.map((entry) => entry.number)) + 1;
    setTeams((before) => [...before, { number, categoryId: null, captainId: null, periods: [{ number: 1, formation: formation.id, minutes: selection.defaultMinutes, starters: [], substitutes: [] }] }]);
    setTeamIndex(teams.length);
    setPeriodIndex(0);
    setSlot(null);
  };
  const addPeriod = () => {
    const last = team.periods[team.periods.length - 1] ?? period;
    // The next period starts as a copy of the last one: most of the team stays where it was.
    editTeam((current) => ({ ...current, periods: [...current.periods, { ...last, number: last.number + 1 }] }));
    setPeriodIndex(team.periods.length);
    setSlot(null);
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

  const header = (
    <View className="px-margin">
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        PICK THE TEAM
      </Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {selection.title} · {selection.gameFormat}
      </Text>

      <View className="mt-group flex-row flex-wrap gap-stack">
        {teams.map((option, index) => (
          <Pressable
            key={option.number}
            accessibilityRole="tab"
            accessibilityState={{ selected: option === team }}
            onPress={() => {
              setTeamIndex(index);
              setPeriodIndex(0);
              setSlot(null);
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
      </View>
      <View className="mt-item flex-row flex-wrap gap-stack">
        {team.periods.map((option, index) => (
          <Pressable
            key={option.number}
            accessibilityRole="tab"
            accessibilityState={{ selected: option === period }}
            onPress={() => {
              setPeriodIndex(index);
              setSlot(null);
            }}
            className={option === period ? chipOn : chipOff}
          >
            <Text className={option === period ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>Period {option.number}</Text>
          </Pressable>
        ))}
        {team.periods.length < 12 ? (
          <Pressable accessibilityRole="button" onPress={addPeriod} className={chipOff}>
            <Text className="text-[15px] text-primary">Add period</Text>
          </Pressable>
        ) : null}
      </View>

      <View className="mt-item flex-row flex-wrap items-center gap-inset" style={{ zIndex: 1 }}>
        <MenuButton
          label={`Formation ${formation.id}`}
          actions={selection.formations.map((option) => ({
            label: option.id,
            onPress: () => {
              editPeriod((current) => withFormation(current, option.id, option.positions.length));
              setSlot(null);
            },
          }))}
        />
        <MenuButton
          label={team.captainId ? `Captain ${surname(nameOf(team.captainId))}` : "Choose captain"}
          actions={[
            ...captainChoices.map((playerId) => ({ label: nameOf(playerId), onPress: () => editTeam((current) => ({ ...current, captainId: playerId })) })),
            { label: "No captain", onPress: () => editTeam((current) => ({ ...current, captainId: null })) },
          ]}
        />
        {selection.categories.length > 0 ? (
          <MenuButton
            label={selection.categories.find((category) => category.id === team.categoryId)?.name ?? "Category"}
            actions={[
              ...selection.categories.map((category) => ({ label: category.name, onPress: () => editTeam((current) => ({ ...current, categoryId: category.id })) })),
              { label: "No category", onPress: () => editTeam((current) => ({ ...current, categoryId: null })) },
            ]}
          />
        ) : null}
      </View>
      <Stepper label="Minutes in this period" value={period.minutes} min={1} max={200} step={5} onChange={(minutes) => editPeriod((current) => ({ ...current, minutes }))} />

      <View className="mt-item overflow-hidden rounded-card bg-card" style={{ aspectRatio: 0.78, borderWidth: 1, borderColor: c.border }}>
        <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.success, opacity: 0.12 }} />
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: "50%", borderTopWidth: 1, borderColor: c.success, opacity: 0.35 }} />
        {formation.positions.map((position, index) => {
          const holder = period.starters.find((entry) => entry.slot === index)?.playerId;
          const player = holder ? selection.squad.find((entry) => entry.id === holder) : undefined;
          const chosen = slot === index;
          return (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={`${position.name}, ${player ? player.name : "empty"}`}
              onPress={() => {
                tick();
                setSlot(chosen ? null : index);
              }}
              style={{
                position: "absolute",
                left: `${Math.min(88, Math.max(12, position.x))}%`,
                top: `${Math.min(90, Math.max(8, position.y))}%`,
                width: 84,
                minHeight: 60,
                marginLeft: -42,
                marginTop: -TOKEN / 2 - 8,
                alignItems: "center",
              }}
            >
              <View
                className={player ? "items-center justify-center bg-primary" : "items-center justify-center bg-secondary"}
                style={{ width: TOKEN, height: TOKEN, borderRadius: TOKEN / 2, borderWidth: chosen ? 3 : 1, borderColor: chosen ? c.foreground : c.border }}
              >
                <Text className={player ? "font-display text-[20px] leading-[24px] text-primary-foreground" : "text-[12px] font-semibold text-muted-foreground"}>
                  {player ? player.squadNumber : position.short}
                </Text>
              </View>
              <Text className="mt-[2px] text-[12px] font-semibold leading-[15px] text-foreground" numberOfLines={1}>
                {player ? `${surname(player.name)}${team.captainId === player.id ? " (C)" : ""}` : ""}
              </Text>
              {player ? <Text className="text-[11px] leading-[13px] text-muted-foreground">{position.short}</Text> : null}
            </Pressable>
          );
        })}
      </View>

      <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">
        {slot !== null
          ? `Choose who plays ${formation.positions[slot]?.name ?? "here"}.`
          : "Tap a position, then a player. Tap a player on their own to put them on the bench or take them out."}
      </Text>
      {slot !== null && period.starters.some((entry) => entry.slot === slot) ? (
        <Button
          variant="ghost"
          onPress={() => {
            editPeriod((current) => ({ ...current, starters: current.starters.filter((entry) => entry.slot !== slot) }));
            setSlot(null);
          }}
        >
          Clear this position
        </Button>
      ) : null}
      <Text accessibilityRole="header" className="mb-inline mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">
        SQUAD
      </Text>
    </View>
  );

  const footer = (
    <View className="mt-group gap-stack px-margin">
      {team.periods.length > 1 ? (
        <Button
          variant="ghost"
          onPress={() => {
            editTeam((current) => ({ ...current, periods: current.periods.filter((entry) => entry.number !== period.number) }));
            setPeriodIndex(0);
            setSlot(null);
          }}
        >
          {`Remove period ${period.number}`}
        </Button>
      ) : null}
      {teams.length > 1 ? (
        <Button
          variant="ghost"
          onPress={() => {
            setTeams((before) => before.filter((entry) => entry.number !== team.number));
            setTeamIndex(0);
            setPeriodIndex(0);
            setSlot(null);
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
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={selection.squad}
      keyExtractor={(player) => player.id}
      extraData={[period, slot, team.captainId]}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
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
            accessibilityLabel={`${player.name}, number ${player.squadNumber}, ${reply}${fit ? `, ${fit}` : ""}${where ? `, ${where}` : ", not picked"}`}
            onPress={() => {
              tick();
              if (slot !== null) {
                editPeriod((current) => placeInSlot(current, slot, player.id));
                setSlot(null);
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
            </View>
            <Text className={place ? "font-display-semi text-[17px] leading-[22px] text-primary" : "text-[15px] leading-[20px] text-muted-foreground"}>{where}</Text>
          </Pressable>
        );
      }}
    />
  );
}
