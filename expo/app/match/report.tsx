import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Stepper, Toggle } from "@/components/native";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getMatch, saveMatchReport } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import type { Match } from "@/lib/match";
import { space } from "@/lib/theme";

type Entry = { number: number; label: string; played: boolean; scored: number; conceded: number; playerOfMatchId: string | null; players: { id: string; name: string }[] };

/** The match report: the result for each team, its player of the match, and the staff's notes. */
export default function MatchReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useClub();
  const [match, setMatch] = useState<Match | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [coachNotes, setCoachNotes] = useState("");
  const [staffNotes, setStaffNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getMatch({ eventId: id })
      .then((found) => {
        if (!live) return;
        setMatch(found);
        setEntries(
          found.teams.map((team) => {
            const picked = new Map(team.periods.flatMap((period) => [...period.starters, ...period.substitutes]).map((player) => [player.id, player.name]));
            const players = picked.size > 0 ? [...picked].map(([playerId, name]) => ({ id: playerId, name })) : found.squad.map((player) => ({ id: player.id, name: player.name }));
            return {
              number: team.number,
              label: team.label,
              played: team.scored !== null || team.conceded !== null,
              scored: team.scored ?? 0,
              conceded: team.conceded ?? 0,
              playerOfMatchId: team.playerOfMatchId,
              players,
            };
          }),
        );
        setCoachNotes(found.coachNotes);
        setStaffNotes(found.staffNotes);
      })
      .catch((error: unknown) => {
        if (live) setProblem(error instanceof ApiError && error.status === 403 ? "The match report is for the team's manager and coaches." : "The report couldn't be opened. Check your connection and go back to try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  const edit = (number: number, patch: Partial<Entry>) => setEntries((before) => before.map((entry) => (entry.number === number ? { ...entry, ...patch } : entry)));

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await saveMatchReport({
        eventId: id,
        teams: entries.map((entry) => ({
          number: entry.number,
          scored: entry.played ? entry.scored : null,
          conceded: entry.played ? entry.conceded : null,
          playerOfMatchId: entry.playerOfMatchId,
        })),
        coachNotes,
        staffNotes,
      });
      void refresh();
      toast.show({ message: "Match report saved" });
      router.back();
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 403 ? "Only the team's manager and coaches can save the match report." : "The report wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          MATCH REPORT
        </Text>
        {match ? <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">v {match.opponent}</Text> : null}

        {!match ? (
          problem ? (
            <Text className="mt-group text-[17px] leading-[22px] text-destructive">{problem}</Text>
          ) : (
            <View className="-mx-margin mt-group">
              <ListSkeleton hero={false} />
            </View>
          )
        ) : (
          <>
            {entries.map((entry) => (
              <View key={entry.number} className="mt-group">
                <Text accessibilityRole="header" className="mb-stack font-display text-[22px] leading-[28px] text-foreground">
                  {entry.label.toUpperCase()}
                </Text>
                <Toggle label="Result recorded" value={entry.played} onChange={(played) => edit(entry.number, { played })} />
                {entry.played ? (
                  <>
                    <Stepper label="Goals for" value={entry.scored} min={0} max={99} onChange={(scored) => edit(entry.number, { scored })} />
                    <Stepper label={`Goals for ${match.opponent}`} value={entry.conceded} min={0} max={99} onChange={(conceded) => edit(entry.number, { conceded })} />
                  </>
                ) : null}
                <Text className="mb-stack mt-inset font-display-semi text-[15px] leading-[20px] text-muted-foreground">PLAYER OF THE MATCH</Text>
                <View className="flex-row flex-wrap gap-stack">
                  {entry.players.map((player) => {
                    const on = entry.playerOfMatchId === player.id;
                    return (
                      <Pressable
                        key={player.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        accessibilityLabel={player.name}
                        onPress={() => edit(entry.number, { playerOfMatchId: on ? null : player.id })}
                        className={
                          on
                            ? "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-primary px-4"
                            : "min-h-[44px] min-w-[44px] items-center justify-center rounded-control bg-secondary px-4 active:bg-primary/15"
                        }
                      >
                        <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{player.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}

            <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">COACH NOTES</Text>
            <Input accessibilityLabel="Coach notes" value={coachNotes} onChangeText={setCoachNotes} placeholder="How the match went. Families can read this." multiline className="min-h-[96px]" style={{ textAlignVertical: "top" }} />
            <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">STAFF NOTES</Text>
            <Input accessibilityLabel="Staff notes" value={staffNotes} onChangeText={setStaffNotes} placeholder="For the staff only" multiline className="min-h-[96px]" style={{ textAlignVertical: "top" }} />

            {problem ? (
              <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
              {busy ? "Saving…" : "Save report"}
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
