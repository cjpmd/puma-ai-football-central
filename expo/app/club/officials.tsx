import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { CLUB_ONLY, type ClubSetup, useClubSetup } from "@/components/ClubSetup";
import { InviteByEmail } from "@/components/InviteByEmail";
import { SegmentedControl } from "@/components/native";
import { RemoveButton, SetupFrame, SetupLabel, SetupProblem } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type Role = "admin" | "chair" | "secretary";
const ROLES: { label: string; value: Role }[] = [
  { label: "Admin", value: "admin" },
  { label: "Chair", value: "chair" },
  { label: "Secretary", value: "secretary" },
];

/** A club's officials: add one by email, change a role, remove one. */
export default function ClubOfficialsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useClubSetup(id);
  const { setup, change, busy, problem, setProblem } = state;
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("secretary");
  const [open, setOpen] = useState<string | null>(null);

  const header = (
    <View className="mb-inset">
      <SetupLabel>ADD AN OFFICIAL</SetupLabel>
      <Input
        accessibilityLabel="Their email"
        placeholder="Their email"
        value={email}
        onChangeText={(text) => {
          setProblem(null);
          setEmail(text);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
      />
      <View className="mt-item">
        <SegmentedControl options={ROLES} value={role} onChange={setRole} />
      </View>
      <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">They need an Origin Sports account with this email already.</Text>
      <SetupProblem problem={problem} />
      <Button
        className="mt-inset min-h-[52px]"
        disabled={busy || !email.trim()}
        accessibilityState={{ disabled: busy || !email.trim() }}
        onPress={() =>
          void change({ kind: "addOfficial", email: email.trim(), role }, "Official added").then((ok) => {
            if (ok) setEmail("");
          })
        }
      >
        {busy ? "Saving…" : "Add official"}
      </Button>
      <InviteByEmail label="Invite someone without an account" roles={[{ label: "Secretary", value: "club_secretary" }, { label: "Chair", value: "club_chair" }, { label: "Admin", value: "club_admin" }]} to={setup?.clubName ?? "the club"} clubId={id} />
      <SetupLabel>OFFICIALS</SetupLabel>
    </View>
  );

  return (
    <SetupFrame<ClubSetup["officials"][number]>
      title="OFFICIALS"
      state={state}
      what="the club's officials"
      denied={CLUB_ONLY}
      data={setup?.officials ?? []}
      keyOf={(official) => official.id}
      header={header}
      empty="The club has no officials yet."
      row={(official) => (
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open === official.id }}
            onPress={() => setOpen(open === official.id ? null : official.id)}
            className="min-h-[56px] justify-center py-2 active:bg-secondary"
          >
            <Text className="text-[17px] leading-[22px] text-foreground">
              {official.name}
              {official.you ? " (you)" : ""}
            </Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">{[official.roleLabel, official.email].filter(Boolean).join(" · ")}</Text>
          </Pressable>
          {open === official.id ? (
            <View className="pb-item">
              <View className="flex-row flex-wrap gap-stack">
                {ROLES.filter((option) => option.value !== official.role).map((option) => (
                  <Button
                    key={option.value}
                    variant="tinted"
                    className="min-h-[48px]"
                    disabled={busy}
                    onPress={() => void change({ kind: "officialRole", id: official.id, role: option.value }, `${official.name} is now ${option.label.toLowerCase()}`)}
                  >
                    {`Make ${option.label.toLowerCase()}`}
                  </Button>
                ))}
              </View>
              <RemoveButton label="Remove as an official" confirmLabel="Remove" busy={busy} onRemove={() => void change({ kind: "removeOfficial", id: official.id }, `${official.name} removed`)} />
            </View>
          ) : null}
        </View>
      )}
    />
  );
}
