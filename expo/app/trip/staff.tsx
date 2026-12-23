import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { FormScreen, Problem } from "@/components/FormScreen";
import { Toggle } from "@/components/native";
import { Call, small, useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import type { Trip } from "@/lib/trip-words";

function Form({ trip, staffId }: { trip: Trip; staffId: string | undefined }) {
  const { busy, problem, save } = useTripSave(trip.id);
  const person = trip.staff.find((entry) => entry.id === staffId);
  const [form, setForm] = useState({ name: person?.name ?? "", job: person?.job ?? "", phone: person?.phone ?? "", firstAider: person?.firstAider ?? false });
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }));
  return (
    <FormScreen title={person ? person.name.toUpperCase() : "ADD SOMEONE"}>
      <Text className={`mt-stack ${small}`}>Families see names and jobs, not phone numbers.</Text>
      {person?.phone ? <View className="mt-group rounded-card bg-card px-inset"><Call what={person.job ?? "Staff"} name={person.name} phone={person.phone} /></View> : null}
      <View className="mt-group gap-inset">
        <Field label="Name" value={form.name} maxLength={120} onChangeText={(name) => set({ name })} />
        <Field label="Job on the trip" value={form.job} maxLength={120} placeholder="Head coach" onChangeText={(job) => set({ job })} />
        <Field label="Phone" value={form.phone} maxLength={40} keyboardType="phone-pad" onChangeText={(phone) => set({ phone })} />
        <Toggle label="First aider" value={form.firstAider} onChange={(firstAider) => set({ firstAider })} />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || !form.name.trim()} onPress={() => void save({ kind: "change", change: { kind: "staff", id: person?.id ?? null, staff: form } }, "Saved")}>
        {busy ? "Saving…" : "Save"}
      </Button>
      {person ? (
        <Button variant="ghost" className="mt-stack" disabled={busy} onPress={() => void save({ kind: "change", change: { kind: "removeStaff", id: person.id } }, "Removed")}>
          Take off the trip
        </Button>
      ) : null}
    </FormScreen>
  );
}

export default function TripStaffScreen() {
  const { id, staffId } = useLocalSearchParams<{ id: string; staffId?: string }>();
  return <WithTrip id={id} title="STAFF">{({ trip }) => <Form trip={trip} staffId={staffId} />}</WithTrip>;
}
