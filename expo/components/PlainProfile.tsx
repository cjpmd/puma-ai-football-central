import { Text, View } from "react-native";

import { PlayerPhoto } from "@/components/PlayerPhoto";
import type { GetPlayerOutput } from "@/lib/api.gen";

/** The head of a player's profile for a team that has turned cards off: who they are and where they play, with no ratings. */
export function PlainProfile({ player, onChanged }: { player: GetPlayerOutput; onChanged: () => void }) {
  const places = player.positions.filter((entry) => entry.position !== "SUB" && entry.position !== "TBD").slice(0, 2);
  const facts = [`Number ${player.squadNumber}`, player.goalkeeper ? "Goalkeeper" : places.length > 0 ? places.map((entry) => entry.position).join(", ") : "Outfield", player.card.age === null ? null : `Age ${player.card.age}`];
  return (
    <View>
      <View className="flex-row items-center gap-inset">
        <PlayerPhoto playerId={player.id} name={player.shownName} photoUrl={player.photoUrl} size={84} onChanged={onChanged} />
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
            {player.shownName.toUpperCase()}
          </Text>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">{facts.filter(Boolean).join("  ·  ")}</Text>
        </View>
      </View>
      {player.card.missing.length > 0 ? <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">Still to add: {player.card.missing.join(", ")}.</Text> : null}
    </View>
  );
}
