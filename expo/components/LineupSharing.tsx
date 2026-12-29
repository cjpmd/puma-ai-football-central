import { useState } from "react";
import { View } from "react-native";

import { Toggle } from "@/components/native";
import { useToast } from "@/components/ui/Toast";
import { type GetFixtureOutput, shareLineup } from "@/lib/api.gen";
import { reasonOrSignal } from "@/lib/problem";

type SeenBy = NonNullable<GetFixtureOutput["lineupSeenBy"]>;

/** Who sees this match's line-up. Staff always do; until someone presses this, the team's settings decide for the rest. */
export function LineupSharing({ eventId, seenBy, onChange }: { eventId: string; seenBy: SeenBy; onChange: (next: SeenBy) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const share = async (shared: boolean) => {
    setBusy(true);
    onChange({ parents: shared, players: shared });
    try {
      onChange(await shareLineup({ eventId, shared }));
    } catch (error) {
      onChange(seenBy);
      toast.show({ message: `Not saved. ${reasonOrSignal(error)}.` });
    } finally {
      setBusy(false);
    }
  };
  const now = seenBy.parents && seenBy.players ? "Everyone in the team can see it" : seenBy.parents ? "Parents can see it now, players can't" : seenBy.players ? "Players can see it now, parents can't" : "Only staff can see it now";
  return (
    <View className="mb-item rounded-card bg-card px-inset py-stack">
      <Toggle label="Show to players and parents" detail={now} value={seenBy.parents && seenBy.players} disabled={busy} onChange={(shared) => void share(shared)} />
    </View>
  );
}
