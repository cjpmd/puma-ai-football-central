import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { FormScreen, Problem } from "@/components/FormScreen";
import { Tick, useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import type { TripCopy } from "@/lib/trip-words";

function Form({ copy: { trip, squad } }: { copy: TripCopy }) {
  const { busy, problem, save } = useTripSave(trip.id);
  const people = trip.people ?? [];
  const [chosen, setChosen] = useState(() => people.map((person) => person.playerId));
  // Someone who has since left the team can still be on the trip.
  const everyone = [...squad, ...people.filter((person) => !squad.some((player) => player.playerId === person.playerId))];
  const losing = people.filter((person) => person.going !== null && !chosen.includes(person.playerId)).length;
  const all = chosen.length === everyone.length;
  return (
    <FormScreen title="PLAYERS">
      <Button variant="tinted" className="mt-group" onPress={() => setChosen(all ? [] : everyone.map((player) => player.playerId))}>
        {all ? "Clear all" : "Choose everyone"}
      </Button>
      <View className="mt-inset rounded-card bg-card px-inset py-stack">
        {everyone.map((player) => (
          <Tick key={player.playerId} label={player.name} on={chosen.includes(player.playerId)} onChange={(on) => setChosen((now) => (on ? [...now, player.playerId] : now.filter((id) => id !== player.playerId)))} />
        ))}
      </View>
      <Problem>{problem ?? (losing > 0 ? (losing === 1 ? "One player you're taking off has replied. That reply will be deleted." : `${losing} players you're taking off have replied. Those replies will be deleted.`) : null)}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void save({ kind: "change", change: { kind: "players", playerIds: chosen } }, "Players saved")}>
        {busy ? "Saving…" : `Save ${chosen.length} ${chosen.length === 1 ? "player" : "players"}`}
      </Button>
    </FormScreen>
  );
}

export default function TripPlayersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WithTrip id={id} title="PLAYERS">{(copy) => <Form copy={copy} />}</WithTrip>;
}
