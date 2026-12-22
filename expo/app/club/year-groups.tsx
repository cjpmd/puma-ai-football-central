import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Chip, CLUB_ONLY, type ClubSetup, useClubSetup } from "@/components/ClubSetup";
import { MenuButton } from "@/components/native";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type Format = "5-a-side" | "7-a-side" | "9-a-side" | "11-a-side";
const FORMATS: Format[] = ["5-a-side", "7-a-side", "9-a-side", "11-a-side"];
type Group = ClubSetup["yearGroups"][number];

/** A club's year groups: add and edit them, and put the club's teams into them. */
export default function YearGroupsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useClubSetup(id);
  const { setup, change, busy, problem, setProblem } = state;
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [format, setFormat] = useState<Format | null>(null);
  const [limit, setLimit] = useState("");
  const [description, setDescription] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const clear = () => {
    setEditing(null);
    setName("");
    setBirthYear("");
    setFormat(null);
    setLimit("");
    setDescription("");
    setProblem(null);
  };
  const edit = (group: Group) => {
    setEditing(group.id);
    setName(group.name);
    setBirthYear(group.birthYear ? String(group.birthYear) : "");
    setFormat(FORMATS.find((entry) => entry === group.playingFormat) ?? null);
    setLimit(group.playerLimit ? String(group.playerLimit) : "");
    setDescription(group.description);
    setProblem(null);
  };
  const save = () => {
    const year = birthYear.trim() ? Number(birthYear) : null;
    const players = limit.trim() ? Number(limit) : null;
    if (year !== null && !(Number.isInteger(year) && year >= 1950 && year <= 2100)) return setProblem("The birth year should be a year, such as 2015.");
    if (players !== null && !(Number.isInteger(players) && players >= 1 && players <= 500)) return setProblem("The player limit should be a whole number.");
    void change(
      { kind: "yearGroup", ...(editing ? { id: editing } : {}), name: name.trim(), birthYear: year, playingFormat: format, playerLimit: players, description: description.trim() },
      editing ? "Year group saved" : "Year group added",
    ).then((ok) => {
      if (ok) clear();
    });
  };

  const header = (
    <View className="mb-inset">
      <SetupLabel>{editing ? "CHANGE YEAR GROUP" : "ADD A YEAR GROUP"}</SetupLabel>
      <Input accessibilityLabel="Year group name" placeholder="Name, such as 2015s" value={name} onChangeText={setName} autoCapitalize="words" />
      <Input accessibilityLabel="Birth year" placeholder="Birth year (optional)" className="mt-stack" value={birthYear} onChangeText={setBirthYear} keyboardType="number-pad" maxLength={4} />
      <View className="min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
        <Text className="flex-1 text-[17px] leading-[22px] text-foreground">Playing format</Text>
        <MenuButton label={format ?? "Not set"} actions={[...FORMATS.map((entry) => ({ label: entry, onPress: () => setFormat(entry) })), { label: "Not set", onPress: () => setFormat(null) }]} />
      </View>
      <Input accessibilityLabel="Player limit" placeholder="Player limit (optional)" value={limit} onChangeText={setLimit} keyboardType="number-pad" maxLength={3} />
      <Input accessibilityLabel="Description" placeholder="Description (optional)" className="mt-stack" value={description} onChangeText={setDescription} />
      <SetupProblem problem={problem} />
      <View className="mt-inset flex-row gap-stack">
        {editing ? (
          <Button variant="tinted" className="min-h-[52px] flex-1" onPress={clear}>
            Cancel
          </Button>
        ) : null}
        <Button className="min-h-[52px] flex-1" disabled={busy || !name.trim()} accessibilityState={{ disabled: busy || !name.trim() }} onPress={save}>
          {busy ? "Saving…" : editing ? "Save year group" : "Add year group"}
        </Button>
      </View>
      <SetupLabel>YEAR GROUPS</SetupLabel>
    </View>
  );

  return (
    <SetupFrame<Group>
      title="YEAR GROUPS"
      state={state}
      what="the club's year groups"
      denied={CLUB_ONLY}
      data={setup?.yearGroups ?? []}
      keyOf={(group) => group.id}
      header={header}
      empty="The club has no year groups yet."
      row={(group) => {
        const over = group.playerLimit !== null && group.players > group.playerLimit;
        return (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open === group.id }}
              onPress={() => setOpen(open === group.id ? null : group.id)}
              className="min-h-[56px] justify-center py-2 active:bg-secondary"
            >
              <Text className="text-[17px] leading-[22px] text-foreground">{group.name}</Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                {[
                  group.teams.length === 1 ? "1 team" : `${group.teams.length} teams`,
                  group.playerLimit ? `${group.players} of ${group.playerLimit} players` : group.players === 1 ? "1 player" : `${group.players} players`,
                  group.playingFormat,
                  group.birthYear ? `Born ${group.birthYear}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              {over ? <Text className="text-[15px] leading-[20px] text-destructive">Over its player limit</Text> : null}
            </Pressable>
            {open === group.id ? (
              <View className="pb-item">
                {group.description ? <Text className="mb-stack text-[15px] leading-[20px] text-muted-foreground">{group.description}</Text> : null}
                {group.teams.map((team) => (
                  <View key={team.id} className="min-h-[48px] flex-row items-center gap-item">
                    <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{team.name}</Text>
                    <Button variant="ghost" className="min-h-[44px]" disabled={busy} onPress={() => void change({ kind: "teamYearGroup", teamId: team.id, yearGroupId: null }, `${team.name} taken out of ${group.name}`)}>
                      Take out
                    </Button>
                  </View>
                ))}
                {(setup?.looseTeams.length ?? 0) > 0 ? (
                  <>
                    <Text className="mb-stack mt-stack text-[15px] leading-[20px] text-muted-foreground">Add a team to {group.name}</Text>
                    <View className="flex-row flex-wrap gap-stack">
                      {setup?.looseTeams.map((team) => (
                        <Chip key={team.id} label={team.name} disabled={busy} onPress={() => void change({ kind: "teamYearGroup", teamId: team.id, yearGroupId: group.id }, `${team.name} added to ${group.name}`)} />
                      ))}
                    </View>
                  </>
                ) : null}
                <Button variant="tinted" className="mt-item min-h-[48px]" onPress={() => edit(group)}>
                  Change details
                </Button>
                <RemoveButton
                  label="Remove this year group"
                  confirmLabel="Remove"
                  busy={busy}
                  onRemove={() =>
                    void change({ kind: "removeYearGroup", id: group.id }, "Year group removed").then((ok) => {
                      if (ok && editing === group.id) clear();
                    })
                  }
                />
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}
