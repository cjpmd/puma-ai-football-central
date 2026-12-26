import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Platform, Text, View } from "react-native";

import { Picks } from "@/components/CareScreen";
import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { Toggle } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { storedDay } from "@/lib/academy";
import { changeFamily, getFamily, type ChangeFamilyInput, type GetFamilyOutput } from "@/lib/api.gen";
import { homeChanged } from "@/lib/freshness";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { reasonOrSignal } from "@/lib/problem";

const small = "text-[15px] leading-[21px] text-muted-foreground";
const sure = (question: string, yes: string, go: () => void) =>
  Platform.OS === "web" ? (globalThis as { confirm?: (words: string) => boolean }).confirm?.(question) && go() : Alert.alert(question, undefined, [{ text: "Not now", style: "cancel" }, { text: yes, onPress: go }]);

/** Which player records are the same child, and what that child's teams may count. */
export default function FamilyTeamsScreen() {
  const toast = useToast();
  const [family, setFamily] = useState<GetFamilyOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setFamily(await getFamily({ today: storedDay(new Date()) }));
      setFailed(null);
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const change = async (what: ChangeFamilyInput["change"], done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await changeFamily({ change: what });
      homeChanged();
      toast.show({ message: done });
      setFirst(null);
      setSecond(null);
      await load();
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
    } finally {
      setBusy(false);
    }
  };
  if (!family) {
    return (
      <FormScreen title="CHILDREN AND TEAMS">
        <View className="-mx-margin mt-group">{failed ? <LoadFailed what="your family" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}</View>
      </FormScreen>
    );
  }
  const teamOf = (playerId: string) => family.teams.find((team) => team.id === family.players.find((player) => player.id === playerId)?.teamId)?.name ?? "Another team";
  const options = family.players.map((player) => ({ value: player.id, label: `${player.name}, ${teamOf(player.id)}` }));
  const joined = family.children.filter((child) => child.playerIds.length > 1);
  return (
    <FormScreen title="CHILDREN AND TEAMS">
      <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">A child who plays for more than one team can show as one child here. Each team keeps its own records, and can't read the other's.</Text>
      <Problem>{problem}</Problem>
      {joined.map((child) => (
        <View key={child.id}>
          <Heading>{child.name.toUpperCase()}</Heading>
          <View className="rounded-card bg-card p-inset">
            {child.playerIds.map((id) => (
              <View key={id} className="min-h-[52px] flex-row items-center gap-item">
                <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{teamOf(id)}</Text>
                {child.mayChange ? (
                  <Button variant="ghost" disabled={busy} accessibilityLabel={`Separate ${teamOf(id)}`} onPress={() => sure(`Show ${child.name} in ${teamOf(id)} as a separate player again?`, "Separate", () => void change({ kind: "separate", playerId: id }, "Separated"))}>
                    Separate
                  </Button>
                ) : null}
              </View>
            ))}
            {child.mayChange ? (
              <View className="mt-stack">
                <Toggle
                  label="Let their teams see the total"
                  detail="The academy counts matches for every team, with minutes and positions. Coaches also see if they've done heading practice elsewhere that week. No notes, health or school information is shared. Don't log those matches again under Practice."
                  value={child.shares}
                  disabled={busy}
                  onChange={(share) => void change({ kind: "share", playerId: child.playerIds[0]!, share }, share ? "Their teams can see the total" : "Sharing is off")}
                />
              </View>
            ) : (
              <Text className={`mt-stack ${small}`}>{child.shares ? "Their teams can see the total minutes." : "Their teams don't see each other's minutes."}</Text>
            )}
          </View>
        </View>
      ))}
      {family.players.length > 1 ? (
        <>
          <Heading>PUT TWO TOGETHER</Heading>
          <Picks label="First player" options={options} value={first} onChange={setFirst} />
          {first ? (
            <>
              <Text className={`mb-stack mt-inset ${small}`}>is the same child as</Text>
              <Picks label="Second player" options={options.filter((option) => option.value !== first)} value={second} onChange={setSecond} />
            </>
          ) : null}
          <Button className="mt-inset min-h-[52px]" disabled={busy || !first || !second || first === second} onPress={() => first && second && void change({ kind: "join", first, second }, "They now show as one child")}>
            Same child
          </Button>
        </>
      ) : (
        <Text className="mt-group text-[17px] leading-[24px] text-foreground">When a child joins another team, link them with that team's code and they'll appear here.</Text>
      )}
    </FormScreen>
  );
}
