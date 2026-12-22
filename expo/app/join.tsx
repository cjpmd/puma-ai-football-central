import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, findTeamByCode, joinTeam, type FindTeamByCodeOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

type As = "parent" | "player" | "staff";

const ROLES: { as: As; label: string; detail: string }[] = [
  { as: "parent", label: "Parent or guardian", detail: "Reply for your child and follow their team" },
  { as: "player", label: "Player", detail: "Reply for yourself" },
  { as: "staff", label: "Coach or staff", detail: "The team's staff approve you first" },
];

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : 0);

export default function JoinScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const toast = useToast();
  const { refresh } = useClub();
  const [teamCode, setTeamCode] = useState("");
  const [team, setTeam] = useState<FindTeamByCodeOutput | null>(null);
  const [as, setAs] = useState<As>("parent");
  const [playerCode, setPlayerCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [pendingTeam, setPendingTeam] = useState<string | null>(null);

  const findTeam = async () => {
    const code = teamCode.trim();
    if (code.length < 4) return setProblem("Enter the team code its staff gave you.");
    setBusy(true);
    setProblem(null);
    try {
      const found = await findTeamByCode({ code });
      if (found.expired) setProblem("That team code has expired. Ask the team's staff for a new one.");
      else setTeam(found);
    } catch (error) {
      setProblem(statusOf(error) === 404 ? "No team uses that code. Check it and try again." : "Couldn't check the code. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    const code = playerCode.trim();
    if (as !== "staff" && code.length < 4) return setProblem(as === "parent" ? "Enter your child's parent code." : "Enter your player code.");
    setBusy(true);
    setProblem(null);
    try {
      const joined = await joinTeam({ teamCode: teamCode.trim(), as, ...(as === "staff" ? {} : { playerCode: code }) });
      await refresh();
      if (joined.pending) {
        setPendingTeam(joined.teamName);
      } else {
        toast.show({ message: joined.playerName ? `Linked to ${joined.playerName}` : `Joined ${joined.teamName}` });
        router.back();
      }
    } catch (error) {
      const status = statusOf(error);
      setProblem(
        status === 404
          ? "No player has that code. Check it and try again."
          : status === 400
            ? "That code has expired, or belongs to a player in a different team."
            : status === 409
              ? "You are already part of this team."
              : "Couldn't join the team. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (pendingTeam) {
    body = (
      <View>
        <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
          REQUEST SENT
        </Text>
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
          {pendingTeam}'s staff have your request. The team appears here once they approve it.
        </Text>
        <Button className="mt-group min-h-[52px]" onPress={() => router.back()}>
          Done
        </Button>
      </View>
    );
  } else if (!team) {
    body = (
      <View>
        <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
          JOIN A TEAM
        </Text>
        <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">Enter the team code its staff gave you.</Text>
        <Input
          accessibilityLabel="Team code"
          placeholder="Team code"
          value={teamCode}
          onChangeText={setTeamCode}
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => void findTeam()}
          className="mt-group min-h-[52px] text-[17px]"
        />
      </View>
    );
  } else {
    body = (
      <View>
        <Text className="font-display-semi text-[15px] leading-[20px] text-muted-foreground">JOINING</Text>
        <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
          {team.teamName.toUpperCase()}
        </Text>
        {team.clubName ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{team.clubName}</Text> : null}

        <View accessibilityRole="radiogroup" className="mt-group">
          {ROLES.map((role, index) => {
            const selected = role.as === as;
            return (
              <View key={role.as}>
                {index > 0 ? <View className="h-hairline bg-border" /> : null}
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${role.label}. ${role.detail}`}
                  onPress={() => {
                    setAs(role.as);
                    setProblem(null);
                  }}
                  className="min-h-[60px] flex-row items-center gap-item py-2 active:bg-secondary"
                >
                  <View className="flex-1">
                    <Text className="text-[17px] leading-[22px] text-foreground">{role.label}</Text>
                    <Text className="text-[15px] leading-[20px] text-muted-foreground">{role.detail}</Text>
                  </View>
                  {selected ? <SymbolView {...symbolProps("checkmark")} size={20} tintColor={c.primary} /> : null}
                </Pressable>
              </View>
            );
          })}
        </View>

        {as !== "staff" ? (
          <Input
            accessibilityLabel={as === "parent" ? "Parent code" : "Player code"}
            placeholder={as === "parent" ? "Your child's parent code" : "Your player code"}
            value={playerCode}
            onChangeText={setPlayerCode}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void join()}
            className="mt-inset min-h-[52px] text-[17px]"
          />
        ) : null}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        {body}
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        {pendingTeam ? null : (
          <View className="mt-inset gap-stack">
            <Button className="min-h-[52px]" disabled={busy} onPress={() => void (team ? join() : findTeam())}>
              {busy ? "Checking…" : team ? (as === "staff" ? "Ask to join" : "Join team") : "Find team"}
            </Button>
            {team ? (
              <Button
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  setTeam(null);
                  setProblem(null);
                }}
              >
                Use a different team code
              </Button>
            ) : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
