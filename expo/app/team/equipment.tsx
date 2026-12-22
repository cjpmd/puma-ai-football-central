import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { MenuButton, Stepper } from "@/components/native";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

const CONDITIONS = ["excellent", "good", "fair", "poor"] as const;
type Condition = (typeof CONDITIONS)[number];
const word = (value: string) => value.replace(/^./, (first) => first.toUpperCase());
interface Draft {
  id?: string;
  name: string;
  description: string;
  quantity: number;
  condition: Condition;
}
const blank: Draft = { name: "", description: "", quantity: 1, condition: "excellent" };

/** The team's equipment: balls, bibs, cones and the rest, with how many there are and what state they're in. */
export default function EquipmentScreen() {
  const state = useTeamSetup();
  const { change, busy, problem, setProblem } = state;
  const [draft, setDraft] = useState<Draft | null>(null);
  const edit = (patch: Partial<Draft>) => {
    setProblem(null);
    setDraft((before) => (before ? { ...before, ...patch } : before));
  };

  const save = async () => {
    if (!draft) return;
    const ok = await change({ kind: "equipment", ...(draft.id ? { id: draft.id } : {}), name: draft.name, description: draft.description, quantity: draft.quantity, condition: draft.condition }, draft.id ? "Equipment saved" : "Equipment added");
    if (ok) setDraft(null);
  };

  const form = draft ? (
    <View>
      <SetupLabel>{draft.id ? "CHANGE EQUIPMENT" : "NEW EQUIPMENT"}</SetupLabel>
      <Input accessibilityLabel="Equipment name" value={draft.name} onChangeText={(name) => edit({ name })} placeholder="Match balls" />
      <Input className="mt-stack" accessibilityLabel="Description" value={draft.description} onChangeText={(description) => edit({ description })} placeholder="Size 4, kept in the blue bag" />
      <Stepper label="How many" value={draft.quantity} min={0} max={999} onChange={(quantity) => edit({ quantity })} />
      <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
        <Text className="text-[17px] leading-[22px] text-foreground">Condition</Text>
        <MenuButton label={word(draft.condition)} actions={CONDITIONS.map((condition) => ({ label: word(condition), onPress: () => edit({ condition }) }))} />
      </View>
      <SetupProblem problem={problem} />
      <Button className="mt-inset min-h-[52px]" disabled={busy || !draft.name.trim()} accessibilityState={{ disabled: busy || !draft.name.trim() }} onPress={() => void save()}>
        {busy ? "Saving…" : draft.id ? "Save equipment" : "Add equipment"}
      </Button>
      <Button variant="ghost" className="mt-stack min-h-[48px]" onPress={() => setDraft(null)}>
        Cancel
      </Button>
      {draft.id ? (
        <RemoveButton
          label="Remove this equipment"
          confirmLabel="Remove"
          busy={busy}
          onRemove={() => {
            const id = draft.id;
            if (id) void change({ kind: "removeEquipment", id }, "Equipment removed").then((ok) => ok && setDraft(null));
          }}
        />
      ) : null}
    </View>
  ) : (
    <Button variant="tinted" className="mt-inset min-h-[48px]" onPress={() => setDraft(blank)}>
      Add equipment
    </Button>
  );

  return (
    <SetupFrame<TeamSetup["equipment"][number]>
      title="EQUIPMENT"
      state={state}
      what="the team's equipment"
      data={draft ? [] : (state.setup?.equipment ?? [])}
      keyOf={(item) => item.id}
      header={<View className="mb-inset">{form}</View>}
      {...(draft ? {} : { empty: "Nothing listed yet. Add the balls, bibs and cones the team looks after." })}
      row={(item) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${item.quantity}, ${item.condition} condition. Change`}
          onPress={() => setDraft({ id: item.id, name: item.name, description: item.description, quantity: item.quantity, condition: CONDITIONS.find((c) => c === item.condition) ?? "good" })}
          className="min-h-[56px] flex-row items-center gap-item py-2 active:bg-secondary"
        >
          <View className="flex-1">
            <Text className="text-[17px] leading-[22px] text-foreground">{item.name}</Text>
            {item.description ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{item.description}</Text> : null}
          </View>
          <Text className="text-[15px] leading-[20px] text-muted-foreground">
            {item.quantity} · {word(item.condition)}
          </Text>
        </Pressable>
      )}
    />
  );
}
