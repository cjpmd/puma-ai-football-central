import { useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DrillEditor } from "@/components/DrillEditor";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { getMatchTactics, listTactics, saveTactic } from "@/lib/api.gen";
import type { DrillBoard } from "@/lib/drill-board";
import { useBoardHistory } from "@/lib/drill-history";
import { success } from "@/lib/haptics";
import { reasonOrSignal } from "@/lib/problem";
import { symbolProps } from "@/lib/symbols";
import { boardOf, type Jobs, LINES } from "@/lib/tactics";
import { space, useThemeColors } from "@/lib/theme";

declare const confirm: (question: string) => boolean;

interface Draft { teamId: string; id: string | null; matchTacticId: string | null; name: string; message: string; jobs: Jobs; format: string | null; shape: string | null; board: DrillBoard }

function IconButton({ name, label, disabled = false, onPress }: { name: string; label: string; disabled?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className={`h-[44px] w-[40px] items-center justify-center rounded-control active:bg-secondary ${disabled ? "opacity-30" : ""}`}>
      <SymbolView {...symbolProps(name as never)} size={22} tintColor={c.foreground} />
    </Pressable>
  );
}

function Drawing({ first, onLeave }: { first: Draft; onLeave: () => void }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { board, change, undo, redo, canUndo, canRedo } = useBoardHistory(first.board);
  const [page, setPage] = useState<"draw" | "words">("draw");
  const [name, setName] = useState(first.name);
  const [message, setMessage] = useState(first.message);
  const [jobs, setJobs] = useState<Jobs>(first.jobs);
  const [touched, setTouched] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const leave = () => {
    if (!touched && !canUndo) return onLeave();
    if (Platform.OS === "web") return void (confirm("Leave without saving? Your changes to this tactic will be lost.") && onLeave());
    Alert.alert("Leave without saving?", "Your changes to this tactic will be lost.", [{ text: "Keep drawing", style: "cancel" }, { text: "Leave", style: "destructive", onPress: onLeave }]);
  };
  // Android's own back button asks first as well.
  const onBack = useRef(leave);
  onBack.current = leave;
  useEffect(() => {
    const listening = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack.current();
      return true;
    });
    return () => listening.remove();
  }, []);

  const save = async () => {
    if (!name.trim()) {
      setProblem("Give the tactic a name, then save it.");
      setPage("words");
      return;
    }
    setSaving(true);
    try {
      await saveTactic({ teamId: first.teamId, id: first.id, matchTacticId: first.matchTacticId, name: name.trim(), message: message.trim(), jobs, format: first.format, shape: first.shape, drawing: JSON.stringify(board) });
      success();
      toast.show({ message: "Tactic saved" });
      onLeave();
    } catch (error) {
      toast.show({ message: `${reasonOrSignal(error)}. The tactic isn't saved yet, but nothing is lost. Try again.` });
      setSaving(false);
    }
  };
  const box = (label: string, value: string, longest: number, set: (text: string) => void) => (
    <Field key={label} label={label} value={value} maxLength={longest} multiline className="min-h-[80px]" textAlignVertical="top" onChangeText={(text) => { set(text); setTouched(true); }} />
  );
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="flex-row items-center gap-inline px-stack py-stack">
        <IconButton name="chevron.left" label="Back" onPress={leave} />
        {([["draw", "Draw"], ["words", "Words"]] as const).map(([key, title]) => (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: page === key }} onPress={() => setPage(key)} className={`h-[44px] flex-1 items-center justify-center rounded-control ${page === key ? "bg-secondary" : "active:bg-secondary"}`}>
            <Text className={`text-[15px] font-semibold ${page === key ? "text-foreground" : "text-muted-foreground"}`}>{title}</Text>
          </Pressable>
        ))}
        <IconButton name="arrow.uturn.backward" label="Undo" disabled={!canUndo} onPress={undo} />
        <IconButton name="arrow.uturn.forward" label="Redo" disabled={!canRedo} onPress={redo} />
        <Button disabled={saving} onPress={() => void save()}>{saving ? "Saving…" : "Save"}</Button>
      </View>
      {page === "draw" ? <DrillEditor board={board} onChange={change} /> : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 20, paddingHorizontal: space.margin, paddingTop: space.stack, paddingBottom: space.group }}>
            <Field label="Name" value={name} maxLength={120} placeholder="Name this tactic" autoFocus={!!problem} problem={problem} onChangeText={(text) => { setName(text); setProblem(null); setTouched(true); }} />
            {box("Message", message, 600, setMessage)}
            {LINES.map(({ key, name: title }) => box(`${title}: their job`, jobs[key] ?? "", 300, (text) => setJobs((was) => ({ ...was, [key]: text }))))}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

/** Draws a tactic: from both teams' shapes, from a ready-made one (`ready`), one the team has (`id`), or a match's own copy (`event` and `matchTactic`). */
export default function TacticDrawScreen() {
  const { team, format, ours, theirs, ready, id, event, matchTactic } = useLocalSearchParams<{ team: string; format?: string; ours?: string; theirs?: string; ready?: string; id?: string; event?: string; matchTactic?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [first, setFirst] = useState<Draft | "failed" | "newer" | null>(null);
  const read = useCallback(async (): Promise<Draft | "failed" | "newer"> => {
    if (event && matchTactic) {
      const plan = await getMatchTactics({ eventId: event });
      const one = plan.tactics.find((tactic) => tactic.id === matchTactic);
      const board = one ? boardOf(one.drawing) : null;
      if (!one) return "failed";
      return board ? { teamId: plan.teamId, id: null, matchTacticId: one.id, name: one.name, message: one.message, jobs: Object.fromEntries(one.jobs.map((job) => [job.line, job.text])), format: plan.format, shape: one.shape, board } : "newer";
    }
    const library = await listTactics({ teamId: team, ...(format ? { format } : {}), ...(ours ? { ours } : {}), ...(theirs ? { theirs } : {}) });
    const own = id ? library.own.find((tactic) => tactic.id === id) : undefined;
    if (id && !own) return "failed";
    const from = own ?? library.groups.flatMap((group) => group.tactics).find((tactic) => tactic.id === ready);
    const board = boardOf(from?.drawing ?? library.blank);
    return board ? { teamId: team, id: own?.id ?? null, matchTacticId: null, name: own?.name ?? (from ? `${from.name}, ours` : ""), message: from?.message ?? "", jobs: from?.jobs ?? {}, format: library.format, shape: from ? from.shape : library.ours, board } : "newer";
  }, [team, format, ours, theirs, ready, id, event, matchTactic]);
  useEffect(() => {
    let live = true;
    read()
      .then((draft) => live && setFirst(draft))
      .catch(() => live && setFirst("failed"));
    return () => {
      live = false;
    };
  }, [read]);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/training"));
  if (first === null) return <View className="flex-1 bg-background" style={{ paddingTop: insets.top + space.inset }}><ListSkeleton hero={false} /></View>;
  if (typeof first === "string") {
    return (
      <View className="flex-1 gap-inset bg-background px-margin" style={{ paddingTop: insets.top + space.group }}>
        <Text className="text-[17px] leading-[24px] text-foreground">{first === "newer" ? "This tactic was made with a newer version of Origin. Update the app and try again." : "This tactic couldn't be opened. It may have been removed, or the connection dropped."}</Text>
        <Button onPress={back}>Go back</Button>
      </View>
    );
  }
  return <Drawing first={first} onLeave={back} />;
}
