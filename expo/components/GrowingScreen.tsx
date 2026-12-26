import { useState, type ReactNode } from "react";
import { Text, View } from "react-native";

import { FormScreen } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { useToast } from "@/components/ui/Toast";
import { sendGrowing, useGrowing, type Growing, type GrowingChange } from "@/lib/academy-growing";
import { useChildName } from "@/lib/child";
import { reasonOrSignal } from "@/lib/problem";

export interface Sending {
  busy: boolean;
  problem: string | null;
  /** Saves, says so, and reads the screen again. Answers whether it was saved. */
  send: (change: GrowingChange, done: string) => Promise<boolean>;
}

/** A screen on one part of how a player is getting on, with loading, saving and failure handled once. */
export function GrowingScreen({ playerId, title, children }: { playerId: string; title: string; children: (growing: Growing, sending: Sending) => ReactNode }) {
  const { growing, failed, reload } = useGrowing(playerId);
  const who = useChildName(playerId);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async (change: GrowingChange, done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await sendGrowing(playerId, change);
      toast.show({ message: done });
      await reload();
      return true;
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormScreen title={title} who={who}>
      {growing ? (
        children(growing, { busy, problem, send })
      ) : (
        <View className="mt-group">
          {growing === null ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">This player isn't in an academy squad.</Text>
          ) : failed ? (
            <LoadFailed what="this" unavailable={failed === "unavailable"} onRetry={() => void reload()} />
          ) : (
            <ListSkeleton hero={false} />
          )}
        </View>
      )}
    </FormScreen>
  );
}
