import { useState } from "react";
import { Text, View } from "react-native";

import { RemoveButton, SetupFrame, SetupLabel, SetupProblem, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

/** The club the team belongs to: joined with the club's serial number, or left. */
export default function TeamClubScreen() {
  const state = useTeamSetup();
  const { change, busy, problem, setProblem, setup } = state;
  const [serial, setSerial] = useState("");

  const header = setup ? (
    setup.club ? (
      <View>
        <SetupLabel>PART OF</SetupLabel>
        <Text className="font-display text-[34px] leading-[40px] text-foreground">{setup.club.name.toUpperCase()}</Text>
        {setup.club.serialNumber ? (
          <Text selectable className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
            Serial number {setup.club.serialNumber}
          </Text>
        ) : null}
        <SetupProblem problem={problem} />
        <View className="mt-inset">
          <RemoveButton label="Leave this club" confirmLabel="Leave the club" busy={busy} onRemove={() => void change({ kind: "unlinkClub" }, "The team has left the club")} />
        </View>
      </View>
    ) : (
      <View>
        <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">The team isn't part of a club. To join one, type the serial number its club admin gave you.</Text>
        <SetupLabel>CLUB SERIAL NUMBER</SetupLabel>
        <Input
          accessibilityLabel="Club serial number"
          value={serial}
          onChangeText={(text) => {
            setProblem(null);
            setSerial(text.toUpperCase());
          }}
          placeholder="CLB123456"
          autoCapitalize="characters"
          autoCorrect={false}
        />
        <SetupProblem problem={problem} />
        <Button
          className="mt-inset min-h-[52px]"
          disabled={busy || serial.trim().length < 3}
          accessibilityState={{ disabled: busy || serial.trim().length < 3 }}
          onPress={() => void change({ kind: "linkClub", serialNumber: serial.trim() }, "The team has joined the club").then((ok) => ok && setSerial(""))}
        >
          {busy ? "Joining…" : "Join the club"}
        </Button>
      </View>
    )
  ) : undefined;

  return <SetupFrame<never> title="CLUB" state={state} what="the team's club" data={[]} keyOf={() => ""} row={() => <View />} {...(header ? { header } : {})} />;
}
