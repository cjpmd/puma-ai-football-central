import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { FormScreen, Problem } from "@/components/FormScreen";
import { Tick, useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import type { Trip } from "@/lib/trip-words";

function Form({ trip }: { trip: Trip }) {
  const { busy, problem, save } = useTripSave(trip.id);
  // Who was going when the count began: a reload half way must not move the list under a thumb.
  const [going] = useState(() => (trip.people ?? []).filter((person) => person.going === true));
  const [label, setLabel] = useState("");
  // Nobody is ticked to begin with, so a missed player is never counted as here.
  const [here, setHere] = useState<string[]>([]);
  const missing = going.length - here.length;
  return (
    <FormScreen title={`${here.length} OF ${going.length} HERE`}>
      <View className="mt-group">
        <Field label="Where are you?" value={label} maxLength={120} placeholder="Getting back on the bus" onChangeText={setLabel} />
      </View>
      <View className="mt-inset rounded-card bg-card px-inset py-stack">
        {going.map((person) => (
          <Tick key={person.playerId} label={person.name} on={here.includes(person.playerId)} onChange={(on) => setHere((now) => (on ? [...now, person.playerId] : now.filter((id) => id !== person.playerId)))} />
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" className={`mt-inset text-[17px] font-semibold leading-[22px] ${missing > 0 ? "text-destructive" : "text-foreground"}`}>
        {missing > 0 ? `Missing: ${going.filter((person) => !here.includes(person.playerId)).map((person) => person.name).join(", ")}` : "Everyone is here."}
      </Text>
      <Problem>{problem ? `${problem} You can still tick people off here, and save when the signal is back.` : null}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || !label.trim()} onPress={() => void save({ kind: "count", label, present: here }, missing > 0 ? `Saved. ${missing} missing` : "Everyone is here")}>
        {busy ? "Saving…" : "Save this count"}
      </Button>
    </FormScreen>
  );
}

export default function TripCountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WithTrip id={id} title="HEAD COUNT">{({ trip }) => <Form trip={trip} />}</WithTrip>;
}
