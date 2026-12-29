import { useLocalSearchParams, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, type ScrollViewInstance, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DrillEditor } from "@/components/DrillEditor";
import { DrillStarters } from "@/components/DrillStarters";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { saveDrill } from "@/lib/api.gen";
import { type DrillBoard, emptyBoard, extrasOf } from "@/lib/drill-board";
import { useBoardHistory } from "@/lib/drill-history";
import { agesOf, nameTaken, type StarterDrill, takenMessage } from "@/lib/drill-starters";
import { type Drill, loadDrills } from "@/lib/drills";
import { success } from "@/lib/haptics";
import { reasonOrSignal } from "@/lib/problem";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const WORDS = [
  { key: "description", name: "What it is for" },
  { key: "practiceDesign", name: "Set-up" },
  { key: "howToPlay", name: "How to play" },
  { key: "coachTips", name: "Coaching points, one on each line" },
  { key: "variations", name: "Easier and harder, one on each line" },
  { key: "bring", name: "Anything else to bring, one on each line" },
] as const;
type Words = Record<(typeof WORDS)[number]["key"], string>;

const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

declare const confirm: (question: string) => boolean;

function IconButton({ name, label, disabled = false, onPress }: { name: string; label: string; disabled?: boolean; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className={`h-[44px] w-[40px] items-center justify-center rounded-control active:bg-secondary ${disabled ? "opacity-30" : ""}`}>
      <SymbolView {...symbolProps(name as never)} size={22} tintColor={c.foreground} />
    </Pressable>
  );
}

function Drawing({ drill, starter = null, starterTags = [], first, subjects, onLeave }: { drill: Drill | null; starter?: StarterDrill | null; starterTags?: string[]; first: DrillBoard; subjects: { id: string; name: string }[]; onLeave: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  // Only the person who made a drill can change it; anyone else saves their own copy.
  const mine = !!drill?.mine;
  const { board, change, undo, redo, canUndo, canRedo } = useBoardHistory(first);
  const [page, setPage] = useState<"draw" | "words">("draw");
  const [name, setName] = useState(drill?.name ?? starter?.name ?? "");
  const [minutes, setMinutes] = useState((drill?.minutes ?? starter?.minutes)?.toString() ?? "");
  const [words, setWords] = useState<Words>({
    description: drill?.description ?? starter?.words.description ?? "",
    practiceDesign: drill?.practiceDesign ?? starter?.words.practice_design ?? "",
    howToPlay: drill?.howToPlay ?? starter?.words.how_to_play ?? "",
    coachTips: (drill?.coachTips ?? starter?.words.coach_tips ?? []).join("\n"),
    variations: (drill?.variations ?? starter?.words.variations ?? []).join("\n"),
    bring: (drill ? extrasOf(drill.equipment, drill.board) : (starter?.bring ?? [])).join("\n"),
  });
  const [tags, setTags] = useState<string[]>(drill?.tags.map((tag) => tag.id) ?? starterTags);
  const [touched, setTouched] = useState(false);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const wordsPage = useRef<ScrollViewInstance>(null);
  const unsaved = touched || canUndo;

  const leave = () => {
    if (!unsaved) return onLeave();
    if (Platform.OS === "web") return void (confirm("Leave without saving? Your changes to this drill will be lost.") && onLeave());
    Alert.alert("Leave without saving?", "Your changes to this drill will be lost.", [{ text: "Keep drawing", style: "cancel" }, { text: "Leave", style: "destructive", onPress: onLeave }]);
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
    // What it was made from stays in the library as it is, so this one needs a name of its own.
    const taken = nameTaken(name, drill);
    const problem = !name.trim() ? "Give the drill a name, then save it." : taken ? takenMessage(taken) : null;
    setNameProblem(problem);
    if (problem) {
      setPage("words");
      wordsPage.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setSaving(true);
    try {
      const long = Number.parseInt(minutes, 10);
      const { id } = await saveDrill({
        id: drill?.id ?? null,
        name: name.trim(),
        minutes: long > 0 ? Math.min(240, long) : null,
        description: words.description.trim(),
        practiceDesign: words.practiceDesign.trim(),
        howToPlay: words.howToPlay.trim(),
        coachTips: lines(words.coachTips),
        variations: lines(words.variations),
        bring: lines(words.bring),
        tagIds: tags,
        ageGroup: starter ? agesOf(starter) : null,
        drawing: JSON.stringify(board),
      });
      success();
      // It is saved whatever happens next; the library catches up when it can.
      await loadDrills(true).catch(() => undefined);
      toast.show({ message: "Drill saved" });
      if (mine && router.canGoBack()) router.back();
      else router.replace({ pathname: "/drill/[id]", params: { id } });
    } catch (error) {
      toast.show({ message: `${reasonOrSignal(error)}. The drill isn't saved yet, but nothing is lost. Try again.` });
      setSaving(false);
    }
  };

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
        <Button disabled={saving} onPress={() => void save()}>
          {saving ? "Saving…" : drill && !mine ? "Save copy" : "Save"}
        </Button>
      </View>

      {page === "draw" ? (
        <DrillEditor board={board} onChange={change} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <ScrollView ref={wordsPage} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 20, paddingHorizontal: space.margin, paddingTop: space.stack, paddingBottom: space.group }}>
            <Field
              label="Drill name"
              value={name}
              maxLength={120}
              placeholder="Name this drill"
              autoFocus={!!nameProblem}
              problem={nameProblem}
              onChangeText={(text) => {
                setName(text);
                setNameProblem(null);
                setTouched(true);
              }}
            />
            {(drill && !mine) || starter ? <Text className="text-[15px] leading-[20px] text-foreground">You are making your own version, so give it a new name. The original stays in the library.</Text> : null}
            <Text className="text-[15px] leading-[20px] text-muted-foreground">Everyone with a team on Origin can find this drill, so use shirt numbers and never children's names.</Text>
            {WORDS.map((word) => (
              <Field
                key={word.key}
                label={word.name}
                value={words[word.key]}
                maxLength={4000}
                multiline
                className="min-h-[96px]"
                textAlignVertical="top"
                onChangeText={(text) => {
                  setWords((was) => ({ ...was, [word.key]: text }));
                  setTouched(true);
                }}
              />
            ))}
            <Field
              label="Minutes"
              value={minutes}
              maxLength={3}
              keyboardType="number-pad"
              onChangeText={(text) => {
                setMinutes(text.replace(/\D/g, ""));
                setTouched(true);
              }}
            />
            {subjects.length > 0 ? (
              <View>
                <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">Subjects</Text>
                <View className="flex-row flex-wrap gap-stack">
                  {subjects.map((tag) => {
                    const on = tags.includes(tag.id);
                    return (
                      <Pressable
                        key={tag.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => {
                          setTags(on ? tags.filter((one) => one !== tag.id) : [...tags, tag.id]);
                          setTouched(true);
                        }}
                        className={`min-h-[44px] items-center justify-center rounded-full px-4 ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
                      >
                        <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{tag.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

/** Draw a drill: from an empty area, from a ready-made one, or one from the library to change. */
export default function DrawScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [started, setStarted] = useState<{ board: DrillBoard; starter: StarterDrill | null } | null>(null);
  const [library, setLibrary] = useState<Drill[] | "failed" | null>(null);

  useEffect(() => {
    let live = true;
    loadDrills()
      .then((drills) => live && setLibrary(drills))
      .catch(() => live && setLibrary("failed"));
    return () => {
      live = false;
    };
  }, []);

  if (library === null) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: insets.top + space.inset }}>
        <ListSkeleton hero={false} />
      </View>
    );
  }
  const drills = library === "failed" ? [] : library;
  const drill = id ? (drills.find((one) => one.id === id) ?? null) : null;
  // Never open a drawing this build can't read as a blank one: saving would wipe it.
  if (id && (!drill || (drill.drawing !== null && !drill.board))) {
    return (
      <View className="flex-1 gap-inset bg-background px-margin" style={{ paddingTop: insets.top + space.group }}>
        <Text className="text-[17px] leading-[24px] text-foreground">{drill ? "This drawing was made with a newer version of Origin. Update the app and try again." : "This drill couldn't be opened. It may have been removed, or the connection dropped."}</Text>
        <Button onPress={() => router.back()}>Go back</Button>
      </View>
    );
  }
  const subjects = [...new Map(drills.flatMap((one) => one.tags).map((tag) => [tag.id, tag])).values()].sort((a, b) => a.name.localeCompare(b.name));
  const back = () => (router.canGoBack() ? router.back() : router.replace("/drills"));
  if (id) return <Drawing key={id} drill={drill} first={drill?.board ?? emptyBoard()} subjects={subjects} onLeave={back} />;
  // The list stays underneath, so coming back to it finds the same filters and the same place.
  return (
    <View className="flex-1">
      <View className="flex-1" aria-hidden={!!started} accessibilityElementsHidden={!!started} importantForAccessibility={started ? "no-hide-descendants" : "auto"}>
        <DrillStarters onPick={(board, starter) => setStarted({ board, starter })} onLeave={back} />
      </View>
      {started ? (
        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
          <Drawing drill={null} starter={started.starter} starterTags={drills.find((one) => !one.mine && one.name === started.starter?.name)?.tags.map((tag) => tag.id) ?? []} first={started.board} subjects={subjects} onLeave={() => setStarted(null)} />
        </View>
      ) : null}
    </View>
  );
}
