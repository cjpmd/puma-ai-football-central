import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { RemoveButton, SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface Draft {
  id?: string;
  name: string;
  description: string;
}

/** The team's performance categories: the groups a game's teams are picked into, such as Ronaldo and Messi. */
export default function CategoriesScreen() {
  const state = useTeamSetup();
  const { change, busy, problem, setProblem } = state;
  const [draft, setDraft] = useState<Draft | null>(null);
  const edit = (patch: Partial<Draft>) => {
    setProblem(null);
    setDraft((before) => (before ? { ...before, ...patch } : before));
  };
  const only = (state.setup?.categories.length ?? 0) <= 1;

  const form = draft ? (
    <View>
      <SetupLabel>{draft.id ? "CHANGE CATEGORY" : "NEW CATEGORY"}</SetupLabel>
      <Input accessibilityLabel="Category name" value={draft.name} onChangeText={(name) => edit({ name })} placeholder="Ronaldo" autoCapitalize="words" />
      <Input className="mt-stack" accessibilityLabel="Description" value={draft.description} onChangeText={(description) => edit({ description })} placeholder="What this group is for" />
      <SetupProblem problem={problem} />
      <Button
        className="mt-inset min-h-[52px]"
        disabled={busy || !draft.name.trim()}
        accessibilityState={{ disabled: busy || !draft.name.trim() }}
        onPress={() =>
          void change({ kind: "category", ...(draft.id ? { id: draft.id } : {}), name: draft.name, description: draft.description }, draft.id ? "Category saved" : "Category added").then((ok) => ok && setDraft(null))
        }
      >
        {busy ? "Saving…" : draft.id ? "Save category" : "Add category"}
      </Button>
      <Button variant="ghost" className="mt-stack min-h-[48px]" onPress={() => setDraft(null)}>
        Cancel
      </Button>
      {draft.id && !only ? (
        <RemoveButton
          label="Remove this category"
          confirmLabel="Remove"
          busy={busy}
          onRemove={() => {
            const id = draft.id;
            if (id) void change({ kind: "removeCategory", id }, "Category removed").then((ok) => ok && setDraft(null));
          }}
        />
      ) : null}
      {draft.id && only ? <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">A team keeps at least one category, so this one can't be removed.</Text> : null}
    </View>
  ) : (
    <View>
      <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">The groups a game's teams are picked into. Results and stats are kept for each one.</Text>
      <Button variant="tinted" className="mt-inset min-h-[48px]" onPress={() => setDraft({ name: "", description: "" })}>
        Add category
      </Button>
    </View>
  );

  return (
    <SetupFrame<TeamSetup["categories"][number]>
      title="PERFORMANCE CATEGORIES"
      state={state}
      what="the team's categories"
      data={draft ? [] : (state.setup?.categories ?? [])}
      keyOf={(item) => item.id}
      header={<View className="mb-inset">{form}</View>}
      {...(draft ? {} : { empty: "No categories yet." })}
      row={(item) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.name}. Change`}
          onPress={() => setDraft({ id: item.id, name: item.name, description: item.description })}
          className="min-h-[56px] justify-center py-2 active:bg-secondary"
        >
          <Text className="text-[17px] leading-[22px] text-foreground">{item.name}</Text>
          {item.description ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{item.description}</Text> : null}
        </Pressable>
      )}
    />
  );
}
