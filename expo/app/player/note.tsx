import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { changePlayerRecord, getPlayer } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

type Status = "ongoing" | "improving" | "complete";

/** A coach's comment on a player, or an objective set for them. */
export default function PlayerNoteScreen() {
  const params = useLocalSearchParams<{ id: string; kind?: string; objective?: string }>();
  const objective = params.kind === "objective";
  const objectiveId = params.objective || null;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<Status>("ongoing");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!objectiveId) return;
    let live = true;
    void getPlayer({ id: params.id }).then((player) => {
      const found = player.objectives.find((entry) => entry.id === objectiveId);
      if (!live || !found) return;
      setTitle(found.title);
      setText(found.description ?? "");
      setStatus(found.status === "complete" || found.status === "improving" ? found.status : "ongoing");
    });
    return () => {
      live = false;
    };
  }, [objectiveId, params.id]);

  const send = async (change: Parameters<typeof changePlayerRecord>[0]["change"], done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await changePlayerRecord({ playerId: params.id, change });
      toast.show({ message: done });
      router.back();
    } catch {
      setProblem("That wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  const save = () => {
    if (objective) {
      if (!title.trim()) return setProblem("Give the objective a title.");
      return void send({ kind: "objective", ...(objectiveId ? { id: objectiveId } : {}), title, description: text, status }, objectiveId ? "Objective updated" : "Objective added");
    }
    if (!text.trim()) return setProblem("Write the comment first.");
    void send({ kind: "comment", text }, "Comment added");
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
          {objective ? (objectiveId ? "EDIT OBJECTIVE" : "NEW OBJECTIVE") : "COACH COMMENT"}
        </Text>
        {objective ? (
          <>
            <Input className="mt-group" accessibilityLabel="Objective title" value={title} onChangeText={setTitle} placeholder="Tracking back" />
            <View className="mt-item">
              <SegmentedControl options={[{ label: "Ongoing", value: "ongoing" }, { label: "Improving", value: "improving" }, { label: "Complete", value: "complete" }]} value={status} onChange={setStatus} />
            </View>
          </>
        ) : null}
        <Input
          className="mt-item min-h-[120px]"
          accessibilityLabel={objective ? "Objective description" : "Comment"}
          value={text}
          onChangeText={setText}
          placeholder={objective ? "What to work on, and how you'll know it's done" : "How they trained or played"}
          multiline
          style={{ textAlignVertical: "top" }}
        />
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={save}>
          {busy ? "Saving…" : "Save"}
        </Button>
        {objective && objectiveId ? (
          <Button variant="ghost" className="mt-stack" disabled={busy} onPress={() => void send({ kind: "removeObjective", id: objectiveId }, "Objective removed")}>
            Remove this objective
          </Button>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
