import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { MenuButton, Toggle } from "@/components/native";
import { SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type Group = TeamSetup["attributes"][number];
type GroupKey = "goalkeeping" | "technical" | "physical" | "mental";
const KEYS: GroupKey[] = ["goalkeeping", "technical", "physical", "mental"];

/** Which attributes the team's coaches rate players on, group by group, with the team's own added. */
export default function TeamAttributesScreen() {
  const state = useTeamSetup();
  const { change, busy, problem, setProblem, setup } = state;
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [name, setName] = useState("");
  const [into, setInto] = useState<GroupKey>("technical");
  const stored = setup?.attributes ?? null;
  useEffect(() => {
    setGroups(stored);
  }, [stored]);

  const changed = groups !== null && stored !== null && JSON.stringify(groups) !== JSON.stringify(stored);
  const taken = name.trim() !== "" && (groups ?? []).some((group) => group.items.some((item) => item.name.toLowerCase() === name.trim().toLowerCase()));
  const setItem = (group: string, id: string, enabled: boolean) => {
    setProblem(null);
    setGroups((before) => (before ? before.map((entry) => (entry.group === group ? { ...entry, items: entry.items.map((item) => (item.id === id ? { ...item, enabled } : item)) } : entry)) : before));
  };
  const add = () => {
    const label = name.trim();
    if (!label || taken) return;
    setGroups((before) => (before ? before.map((entry) => (entry.group === into ? { ...entry, items: [...entry.items, { id: `${into}-${Date.now()}`, name: label, enabled: true }] } : entry)) : before));
    setName("");
  };

  const header = (
    <View>
      <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">Switch off what the team doesn't rate. Add the team's own below.</Text>
      <SetupLabel>ADD AN ATTRIBUTE</SetupLabel>
      <Input accessibilityLabel="New attribute" value={name} onChangeText={setName} placeholder="Weak foot" autoCapitalize="words" />
      {taken ? <Text className="mt-inline text-[13px] leading-[16px] text-destructive">The team already rates that.</Text> : null}
      <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
        <Text className="text-[17px] leading-[22px] text-foreground">Group</Text>
        <MenuButton
          label={groups?.find((entry) => entry.group === into)?.label ?? "Technical"}
          actions={KEYS.map((key) => ({ label: groups?.find((entry) => entry.group === key)?.label ?? key, onPress: () => setInto(key) }))}
        />
      </View>
      <Button variant="tinted" className="min-h-[48px]" disabled={!name.trim() || taken} accessibilityState={{ disabled: !name.trim() || taken }} onPress={add}>
        Add to the list
      </Button>
    </View>
  );

  return (
    <SetupFrame<Group>
      title="PLAYER ATTRIBUTES"
      state={state}
      what="the team's attributes"
      data={groups ?? []}
      keyOf={(group) => group.group}
      header={header}
      row={(group) => (
        <View className="pb-item">
          <SetupLabel>{group.label.toUpperCase()}</SetupLabel>
          {group.items.length === 0 ? <Text className="text-[15px] leading-[20px] text-muted-foreground">None in this group.</Text> : null}
          {group.items.map((item) => (
            <Toggle key={item.id} label={item.name} value={item.enabled} disabled={busy} onChange={(on) => setItem(group.group, item.id, on)} />
          ))}
        </View>
      )}
      footer={
        <View>
          <SetupProblem problem={problem} />
          <Button
            className="mt-inset min-h-[52px]"
            disabled={busy || !changed}
            accessibilityState={{ disabled: busy || !changed }}
            onPress={() => {
              if (!groups) return;
              void change(
                { kind: "attributes", groups: groups.map((group) => ({ group: KEYS.find((key) => key === group.group) ?? "technical", items: group.items })) },
                "Attributes saved",
              );
            }}
          >
            {busy ? "Saving…" : "Save attributes"}
          </Button>
        </View>
      }
    />
  );
}
