import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { type ClubSetup, useClubSetup } from "@/components/ClubSetup";
import { SegmentedControl } from "@/components/native";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type Units = "hours" | "sessions" | "days";
const UNITS: { label: string; value: Units }[] = [
  { label: "Hours", value: "hours" },
  { label: "Sessions", value: "sessions" },
  { label: "Days", value: "days" },
];
type Facility = ClubSetup["facilities"][number];

/** A club's facilities: pitches, halls and rooms, each with its bookings. */
export default function FacilitiesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const state = useClubSetup(id);
  const { setup, change, busy, problem, setProblem } = state;
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [units, setUnits] = useState<Units>("hours");
  const [open, setOpen] = useState<string | null>(null);
  const canEdit = setup?.canEdit ?? false;

  const clear = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setUnits("hours");
    setProblem(null);
  };

  const header = canEdit ? (
    <View className="mb-inset">
      <SetupLabel>{editing ? "CHANGE FACILITY" : "ADD A FACILITY"}</SetupLabel>
      <Input accessibilityLabel="Facility name" placeholder="Name, such as Main pitch" value={name} onChangeText={setName} autoCapitalize="sentences" />
      <Input accessibilityLabel="Description" placeholder="Description (optional)" className="mt-stack" value={description} onChangeText={setDescription} />
      <Text className="mb-stack mt-item text-[15px] leading-[20px] text-muted-foreground">Booked in</Text>
      <SegmentedControl options={UNITS} value={units} onChange={setUnits} />
      <SetupProblem problem={problem} />
      <View className="mt-inset flex-row gap-stack">
        {editing ? (
          <Button variant="tinted" className="min-h-[52px] flex-1" onPress={clear}>
            Cancel
          </Button>
        ) : null}
        <Button
          className="min-h-[52px] flex-1"
          disabled={busy || !name.trim()}
          accessibilityState={{ disabled: busy || !name.trim() }}
          onPress={() =>
            void change({ kind: "facility", ...(editing ? { id: editing } : {}), name: name.trim(), description: description.trim(), bookableUnits: units }, editing ? "Facility saved" : "Facility added").then((ok) => {
              if (ok) clear();
            })
          }
        >
          {busy ? "Saving…" : editing ? "Save facility" : "Add facility"}
        </Button>
      </View>
      <SetupLabel>FACILITIES</SetupLabel>
    </View>
  ) : (
    <View className="mb-inset" />
  );

  return (
    <SetupFrame<Facility>
      title="FACILITIES"
      state={state}
      what="the club's facilities"
      openToAll
      data={setup?.facilities ?? []}
      keyOf={(facility) => facility.id}
      header={header}
      empty={canEdit ? "Add the club's first pitch, hall or room above." : "The club has not added its facilities yet."}
      row={(facility) => (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open === facility.id }}
            onPress={() => setOpen(open === facility.id ? null : facility.id)}
            className="min-h-[56px] justify-center py-2 active:bg-secondary"
          >
            <Text className="text-[17px] leading-[22px] text-foreground">{facility.name}</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              {[facility.upcoming === 0 ? "No bookings coming up" : facility.upcoming === 1 ? "1 booking coming up" : `${facility.upcoming} bookings coming up`, facility.description].filter(Boolean).join(" · ")}
            </Text>
          </Pressable>
          {open === facility.id ? (
            <View className="pb-item">
              <Button className="min-h-[48px]" onPress={() => router.push({ pathname: "/club/facility", params: { id: facility.id } })}>
                See bookings
              </Button>
              {canEdit ? (
                <>
                  <Button
                    variant="tinted"
                    className="mt-stack min-h-[48px]"
                    onPress={() => {
                      setEditing(facility.id);
                      setName(facility.name);
                      setDescription(facility.description);
                      setUnits(UNITS.find((entry) => entry.value === facility.bookableUnits)?.value ?? "hours");
                      setProblem(null);
                    }}
                  >
                    Change details
                  </Button>
                  <RemoveButton
                    label="Remove this facility"
                    confirmLabel="Remove it and its bookings"
                    busy={busy}
                    onRemove={() =>
                      void change({ kind: "removeFacility", id: facility.id }, "Facility removed").then((ok) => {
                        if (ok && editing === facility.id) clear();
                      })
                    }
                  />
                </>
              ) : null}
            </View>
          ) : null}
        </View>
      )}
    />
  );
}
