import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton } from "@/components/ScreenStates";
import { DrillPlayer } from "@/components/DrillDrawing";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { getDrillVideo } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { factsOf } from "@/lib/drill-board";
import { type Drill, loadDrills } from "@/lib/drills";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

function Part({ title, text, lines }: { title: string; text?: string | null; lines?: string[] }) {
  if (!text && (!lines || lines.length === 0)) return null;
  return (
    <View className="mt-group">
      <Text accessibilityRole="header" className="mb-stack font-display text-[22px] leading-[28px] text-foreground">
        {title}
      </Text>
      {text ? <Text className="text-[17px] leading-[24px] text-foreground">{text}</Text> : null}
      {(lines ?? []).map((line, index) => (
        <View key={index} className="mt-stack flex-row gap-item">
          <Text className="text-[17px] leading-[24px] text-primary">•</Text>
          <Text className="flex-1 text-[17px] leading-[24px] text-foreground">{line}</Text>
        </View>
      ))}
    </View>
  );
}

/** One drill: how to set it up and play it, the coaching points, and its video. */
export default function DrillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { team } = useClub();
  const [drill, setDrill] = useState<Drill | null | undefined>(undefined);
  const [opening, setOpening] = useState(false);
  const talk = useMemo(() => (drill ? { about: drill.description, setUp: drill.practiceDesign, points: drill.coachTips } : undefined), [drill]);

  // Read again on the way back from changing it.
  useFocusEffect(useCallback(() => {
    let live = true;
    loadDrills()
      .then((drills) => {
        if (live) setDrill(drills.find((entry) => entry.id === id) ?? null);
      })
      .catch(() => {
        if (live) setDrill(null);
      });
    return () => {
      live = false;
    };
  }, [id]));

  const play = async () => {
    setOpening(true);
    try {
      const { url } = await getDrillVideo({ drillId: id });
      await WebBrowser.openBrowserAsync(url);
    } catch {
      toast.show({ message: "The video couldn't be opened. Check your connection and try again." });
    } finally {
      setOpening(false);
    }
  };

  if (!drill) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {drill === null ? <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">This drill can't be shown. It may have been removed.</Text> : <ListSkeleton hero={false} />}
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[44px] text-foreground">
        {drill.name.toUpperCase()}
      </Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {[drill.ageGroup, drill.minutes ? `${drill.minutes} min` : null, ...(drill.board ? factsOf(drill.board) : []), drill.difficulty, ...drill.tags.map((tag) => tag.name)].filter(Boolean).join("  ·  ")}
      </Text>
      {drill.board ? (
        <View className="mt-inset">
          <DrillPlayer key={drill.drawing} board={drill.board} autoPlay {...(talk ? { talk } : {})} />
        </View>
      ) : null}
      {drill.hasVideo ? (
        <Button className="mt-inset min-h-[52px]" disabled={opening} accessibilityState={{ disabled: opening }} onPress={() => void play()}>
          {opening ? "Opening…" : "Watch the video"}
        </Button>
      ) : null}
      {drill.description ? <Text className="mt-inset text-[17px] leading-[24px] text-foreground">{drill.description}</Text> : null}
      <Part title="WHAT YOU NEED" lines={drill.equipment} />
      <Part title="SET-UP" text={drill.practiceDesign} />
      <Part title="HOW TO PLAY" text={drill.howToPlay} />
      <Part title="COACHING POINTS" lines={drill.coachTips} />
      <Part title="FOR PLAYERS" lines={drill.playerTips} />
      <Part title="EASIER AND HARDER" lines={drill.variations} />
      {team?.isStaff ? (
        <Button variant="tinted" className="mt-group min-h-[52px]" onPress={() => router.push({ pathname: "/draw", params: { id: drill.id } })}>
          {!drill.board ? "Draw this drill" : drill.mine ? "Change this drill" : "Make my own version"}
        </Button>
      ) : null}
    </ScrollView>
  );
}
