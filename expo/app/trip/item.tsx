import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { FormScreen, Problem } from "@/components/FormScreen";
import { DateField, MenuButton, Toggle } from "@/components/native";
import { useTripSave, WithTrip } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Text } from "@/components/ui/Text";
import { atTime } from "@/lib/format";
import { dayName, kinds, kindWord, tripDays, type ItemKind, type Trip } from "@/lib/trip-words";

const clock = (time: Date) => `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}`;

function Form({ trip, itemId, firstDay }: { trip: Trip; itemId: string | undefined; firstDay: string }) {
  const { busy, problem, save } = useTripSave(trip.id);
  const item = trip.items.find((entry) => entry.id === itemId);
  const [form, setForm] = useState({
    day: item?.day ?? firstDay,
    startsAt: item?.startsAt.slice(0, 5) ?? "09:00",
    endsAt: item?.endsAt?.slice(0, 5) ?? null,
    kind: item && item.kind !== "__unknown__" ? item.kind : "travel",
    title: item?.title ?? "",
    place: item?.place ?? "",
    detail: item?.detail ?? "",
  } as { day: string; startsAt: string; endsAt: string | null; kind: ItemKind; title: string; place: string; detail: string });
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }));
  return (
    <FormScreen title={item ? "CHANGE THIS" : "ADD TO THE PLAN"}>
      <View className="mt-group gap-inset">
        <Field label="What's happening" value={form.title} maxLength={160} placeholder="Coach leaves the training ground" onChangeText={(title) => set({ title })} />
        <View className="flex-row items-center justify-between" style={{ zIndex: 3 }}>
          <Text>Day</Text>
          <MenuButton label={dayName(form.day)} actions={tripDays(trip).map(({ day }) => ({ label: dayName(day), onPress: () => set({ day }) }))} />
        </View>
        <View className="flex-row items-center justify-between" style={{ zIndex: 2 }}>
          <Text>Type</Text>
          <MenuButton label={kindWord(form.kind)} actions={kinds.map((kind) => ({ label: kind.label, onPress: () => set({ kind: kind.value }) }))} />
        </View>
        <DateField label="Starts" mode="time" value={atTime(form.day, form.startsAt)} onChange={(time) => set({ startsAt: clock(time) })} />
        <Toggle label="Add an end time" value={form.endsAt !== null} onChange={(on) => set({ endsAt: on ? form.startsAt : null })} />
        {form.endsAt ? <DateField label="Ends" mode="time" value={atTime(form.day, form.endsAt)} onChange={(time) => set({ endsAt: clock(time) })} /> : null}
        <Field label="Where" value={form.place} maxLength={300} onChangeText={(place) => set({ place })} />
        <Field label="Details" value={form.detail} maxLength={1000} multiline className="min-h-[90px]" style={{ textAlignVertical: "top" }} onChangeText={(detail) => set({ detail })} />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy || !form.title.trim()} onPress={() => void save({ kind: "change", change: { kind: "item", id: item?.id ?? null, item: form } }, item ? "Changed" : "Added")}>
        {busy ? "Saving…" : "Save"}
      </Button>
      {item ? (
        <Button variant="ghost" className="mt-stack" disabled={busy} onPress={() => void save({ kind: "change", change: { kind: "removeItem", id: item.id } }, "Removed")}>
          Remove from the plan
        </Button>
      ) : null}
    </FormScreen>
  );
}

export default function TripItemScreen() {
  const { id, itemId, day } = useLocalSearchParams<{ id: string; itemId?: string; day?: string }>();
  return <WithTrip id={id} title="THE PLAN">{({ trip }) => <Form trip={trip} itemId={itemId} firstDay={day ?? trip.startsOn} />}</WithTrip>;
}
