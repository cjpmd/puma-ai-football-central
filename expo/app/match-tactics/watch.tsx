import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { MatchTacticViewer } from "@/components/TacticView";
import { getMatchTactics, type GetMatchTacticsOutput } from "@/lib/api.gen";
import { space } from "@/lib/theme";

/** What a coach watches from a match's tactics: one of them (`only`), or everything the players see. Its own screen, so Back returns to the list. */
export default function WatchTacticsScreen() {
  const { event, only } = useLocalSearchParams<{ event: string; only?: string }>();
  const [plan, setPlan] = useState<GetMatchTacticsOutput | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    let live = true;
    setFailed(false);
    getMatchTactics({ eventId: event })
      .then((found) => live && setPlan(found))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [event]);
  useFocusEffect(load);
  if (!plan) return <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>{failed ? <LoadFailed what="the tactics" unavailable={false} onRetry={load} /> : <ListSkeleton hero={false} />}</View>;
  return <MatchTacticViewer title={plan.title} tactics={plan.tactics.filter((one) => (only ? one.id === only : one.shared))} />;
}
