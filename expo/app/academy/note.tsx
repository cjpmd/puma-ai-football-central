import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { SegmentedControl } from "@/components/native";
import { FormScreen, Problem } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { addAcademyNote, getAcademySquad, type GetAcademySquadOutput } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { serverReason } from "@/lib/problem";

/** A coach's note on an academy player, tied to a goal if they like. */
export default function AcademyNoteScreen() {
  const { playerId, teamId } = useLocalSearchParams<{ playerId: string; teamId: string }>();
  const router = useRouter();
  const toast = useToast();
  const [player, setPlayer] = useState<GetAcademySquadOutput["players"][number] | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"staff" | "family">("staff");
  const [goalId, setGoalId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const found = (await getAcademySquad({ teamId })).players.find((entry) => entry.id === playerId);
      if (found) setPlayer(found);
      else setFailed("error");
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [playerId, teamId]);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!body.trim()) return setProblem("Write the note first.");
    setBusy(true);
    setProblem(null);
    try {
      await addAcademyNote({ playerId, body, audience, goalId });
      toast.show({ message: audience === "family" ? "Note shared with the family" : "Note saved for staff" });
      router.back();
    } catch (error) {
      setProblem(`Not saved. ${serverReason(error)}.`);
      setBusy(false);
    }
  };

  if (!player) {
    return (
      <FormScreen title="NOTE">
        <View className="mt-group">{failed ? <LoadFailed what="this player" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}</View>
      </FormScreen>
    );
  }
  return (
    <FormScreen title={player.name.toUpperCase()}>
      <View className="mt-group">
        <Field label="Note" value={body} onChangeText={setBody} multiline maxLength={2000} autoFocus className="min-h-[120px]" style={{ textAlignVertical: "top" }} />
      </View>
      {player.goals.length > 0 ? (
        <View className="mt-group">
          <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">About a goal?</Text>
          <View className="flex-row flex-wrap gap-stack">
            {player.goals.map((goal) => (
              <Pressable
                key={goal.id}
                accessibilityRole="button"
                accessibilityState={{ selected: goalId === goal.id }}
                onPress={() => setGoalId((now) => (now === goal.id ? null : goal.id))}
                className={`min-h-[44px] justify-center rounded-control px-4 active:opacity-70 ${goalId === goal.id ? "bg-primary" : "bg-secondary"}`}
              >
                <Text className={`text-[15px] leading-[20px] ${goalId === goal.id ? "text-primary-foreground" : "text-foreground"}`}>{goal.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <View className="mt-group">
        <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">Who can read it?</Text>
        <SegmentedControl options={[{ label: "Staff only", value: "staff" }, { label: "Family too", value: "family" }]} value={audience} onChange={setAudience} />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void save()}>
        {busy ? "Saving…" : "Save note"}
      </Button>
      <Button variant="ghost" className="mt-stack" onPress={() => router.push({ pathname: "/player/[id]", params: { id: playerId } })}>
        Open profile
      </Button>
    </FormScreen>
  );
}
