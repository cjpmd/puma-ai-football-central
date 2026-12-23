import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { MenuButton } from "@/components/native";
import { KitTag, Tag } from "@/components/KitTag";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { sizesFromText } from "@/lib/kit";

const CATEGORIES = [
  { value: "clothing", label: "Clothing" },
  { value: "boots", label: "Boots" },
  { value: "equipment", label: "Equipment" },
] as const;
const TYPES = [
  { value: "playing", label: "Playing kit" },
  { value: "coaching", label: "Coaching kit" },
  { value: "both", label: "Both" },
] as const;
interface Draft {
  id?: string;
  name: string;
  category: (typeof CATEGORIES)[number]["value"];
  kitType: (typeof TYPES)[number]["value"];
  sizes: string;
}

/** The kit the team hands out (shirts, shorts, jackets) and the sizes each comes in. */
export default function KitItemsScreen() {
  const state = useTeamSetup();
  const { change, busy, problem, setProblem, setup } = state;
  const [draft, setDraft] = useState<Draft | null>(null);
  const edit = (patch: Partial<Draft>) => {
    setProblem(null);
    setDraft((before) => (before ? { ...before, ...patch } : before));
  };
  const usual = (setup?.sizes ?? []).filter((size) => size.category === (draft?.category === "boots" ? "boots" : "clothing")).map((size) => size.name);

  const form = draft ? (
    <View>
      <SetupLabel>{draft.id ? "CHANGE KIT ITEM" : "NEW KIT ITEM"}</SetupLabel>
      <Input accessibilityLabel="Kit item name" value={draft.name} onChangeText={(name) => edit({ name })} placeholder="Home shirt" />
      <View className="mt-stack min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 3 }}>
        <Text className="text-[17px] leading-[22px] text-foreground">Kind</Text>
        <MenuButton label={CATEGORIES.find((c) => c.value === draft.category)?.label ?? "Clothing"} actions={CATEGORIES.map((c) => ({ label: c.label, onPress: () => edit({ category: c.value }) }))} />
      </View>
      <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
        <Text className="text-[17px] leading-[22px] text-foreground">For</Text>
        <MenuButton label={TYPES.find((t) => t.value === draft.kitType)?.label ?? "Playing kit"} actions={TYPES.map((t) => ({ label: t.label, onPress: () => edit({ kitType: t.value }) }))} />
      </View>
      <SetupLabel>SIZES</SetupLabel>
      <Input accessibilityLabel="Sizes" value={draft.sizes} onChangeText={(sizes) => edit({ sizes })} placeholder="YS, YM, YL, S, M" autoCapitalize="characters" autoCorrect={false} />
      <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">Separate sizes with commas. Leave empty for one size.</Text>
      {usual.length > 0 && !draft.sizes.trim() ? (
        <Button variant="ghost" className="mt-stack min-h-[44px]" onPress={() => edit({ sizes: usual.join(", ") })}>
          Use the team's usual sizes
        </Button>
      ) : null}
      <SetupProblem problem={problem} />
      <Button
        className="mt-inset min-h-[52px]"
        disabled={busy || !draft.name.trim()}
        accessibilityState={{ disabled: busy || !draft.name.trim() }}
        onPress={() =>
          void change(
            { kind: "kitItem", ...(draft.id ? { id: draft.id } : {}), name: draft.name, category: draft.category, kitType: draft.kitType, sizes: sizesFromText(draft.sizes) },
            draft.id ? "Kit item saved" : "Kit item added",
          ).then((ok) => ok && setDraft(null))
        }
      >
        {busy ? "Saving…" : draft.id ? "Save kit item" : "Add kit item"}
      </Button>
      <Button variant="ghost" className="mt-stack min-h-[48px]" onPress={() => setDraft(null)}>
        Cancel
      </Button>
      {draft.id ? (
        <RemoveButton
          label="Remove this kit item"
          confirmLabel="Remove"
          busy={busy}
          onRemove={() => {
            const id = draft.id;
            if (id) void change({ kind: "removeKitItem", id }, "Kit item removed").then((ok) => ok && setDraft(null));
          }}
        />
      ) : null}
    </View>
  ) : (
    <Button variant="tinted" className="mt-inset min-h-[48px]" onPress={() => setDraft({ name: "", category: "clothing", kitType: "playing", sizes: "" })}>
      Add kit item
    </Button>
  );

  return (
    <SetupFrame<TeamSetup["kitItems"][number]>
      title="KIT ITEMS"
      state={state}
      what="the team's kit"
      data={draft ? [] : (setup?.kitItems ?? [])}
      keyOf={(item) => item.id}
      header={<View className="mb-inset">{form}</View>}
      {...(draft ? {} : { empty: "No kit items yet. Add the shirts, shorts and jackets the team hands out." })}
      row={(item) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.name}. Change`}
          onPress={() =>
            setDraft({
              id: item.id,
              name: item.name,
              category: CATEGORIES.find((c) => c.value === item.category)?.value ?? "clothing",
              kitType: TYPES.find((t) => t.value === item.kitType)?.value ?? "playing",
              sizes: item.sizes.join(", "),
            })
          }
          className="my-inline rounded-control bg-card p-item active:bg-secondary"
        >
          <View className="flex-row items-center gap-item">
            <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{item.name}</Text>
            {item.kitType === "both" ? (
              <>
                <KitTag coaching={false} />
                <KitTag coaching />
              </>
            ) : (
              <KitTag coaching={item.kitType === "coaching"} />
            )}
          </View>
          <View className="mt-stack flex-row flex-wrap gap-[6px]">
            {(item.sizes.length > 0 ? item.sizes : ["One size"]).map((size) => (
              <Tag key={size}>{size}</Tag>
            ))}
          </View>
        </Pressable>
      )}
    />
  );
}
