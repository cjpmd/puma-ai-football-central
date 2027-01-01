import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ApiError, findJoinCode, type FindJoinCodeOutput, joinTeam } from "@/lib/api.gen";
import { MEDIA } from "@/lib/academy-app";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const statusOf = (error: unknown) => (error instanceof ApiError ? error.status : 0);
const tidy = (code: string) => code.replace(/\s/g, "").toUpperCase();

/**
 * Joining a team. One box takes any code: a parent's or player's own code says who they are, so there is only a name to check;
 * the team's code is for its staff, and anyone else who typed it is told which code they need.
 */
export default function JoinScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const toast = useToast();
  const { me, refresh, selectTeam } = useClub();
  const [code, setCode] = useState("");
  const [found, setFound] = useState<FindJoinCodeOutput | null>(null);
  // With a team's code: told that parents and players use their own.
  const [family, setFamily] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);

  const find = async () => {
    if (tidy(code).length < 4) return setProblem("Enter the code you were given.");
    setBusy(true);
    setProblem(null);
    try {
      const result = await findJoinCode({ code: tidy(code) });
      if (result.expired) setProblem("That code has expired. Ask the coach for a new one.");
      else if (result.kind === "__unknown__") setProblem("This app is too old for that code. Update it, then try again.");
      // A family who first typed the team's code isn't sent round in a circle.
      else if (family && result.kind === "team") setProblem("That's the team's code again. Ask the coach for your own.");
      else {
        setFound(result);
        setFamily(false);
      }
    } catch (error) {
      setProblem(statusOf(error) === 404 || statusOf(error) === 400 ? "No team or player has that code. Check it with the coach." : "Couldn't check the code. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (!found) return;
    setBusy(true);
    setProblem(null);
    try {
      const joined = await joinTeam(found.kind === "team" ? { as: "staff", teamCode: tidy(code) } : { as: found.kind === "parent" ? "parent" : "player", playerCode: tidy(code) });
      if (joined.pending) {
        setWaiting(joined.teamName);
        void refresh();
      } else {
        toast.show({ message: `You've joined ${joined.teamName}` });
        // The team already open is only loaded again, so its new player or role shows.
        if (me?.teams.some((team) => team.id === joined.teamId)) await refresh();
        selectTeam(joined.teamId);
        if (joined.joiningPlayer) router.replace({ pathname: "/academy/area", params: { academyId: MEDIA, screen: "joining", id: joined.joiningPlayer } });
        else router.back();
      }
    } catch (error) {
      const status = statusOf(error);
      setProblem(
        status === 409
          ? "You are already on this team's staff."
          : status === 404 || status === 400
            ? "That code no longer works. Ask the coach for a new one."
            : "Couldn't join the team. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const again = (asFamily: boolean) => {
    setFound(null);
    setFamily(asFamily);
    setCode("");
    setProblem(null);
  };

  const said = problem ? (
    <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-destructive">
      {problem}
    </Text>
  ) : null;

  let body;
  if (waiting) {
    body = (
      <View>
        <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
          REQUEST SENT
        </Text>
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
          {waiting}'s staff will see it in the app. The team opens here once they approve you.
        </Text>
        <Button className="mt-group min-h-[52px]" onPress={() => router.back()}>
          Done
        </Button>
      </View>
    );
  } else if (!found) {
    body = (
      <View>
        <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
          {family ? "YOUR OWN CODE" : "JOIN A TEAM"}
        </Text>
        <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
          {family ? "Each player has a code for their parents, and one for themselves. The coach can send you yours." : "Enter the code the coach gave you."}
        </Text>
        <View className="mt-group">
          <Field
            label="Code"
            value={code}
            onChangeText={(text) => {
              setCode(text);
              setProblem(null);
            }}
            problem={problem}
            hint={family ? undefined : "Parents, players and coaches all start here."}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            autoFocus
            maxLength={24}
            returnKeyType="go"
            onSubmitEditing={() => void find()}
          />
        </View>
        <Button className="mt-inset min-h-[52px]" disabled={busy} onPress={() => void find()}>
          {busy ? "Checking…" : "Continue"}
        </Button>
      </View>
    );
  } else if (found.kind === "team") {
    body = (
      <View>
        <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
          {found.teamName.toUpperCase()}
        </Text>
        {found.clubName ? <Text className="text-[15px] leading-[20px] text-muted-foreground">{found.clubName}</Text> : null}
        <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">Who are you in this team?</Text>
        <View className="mt-inset gap-item">
          {[
            { label: "Coach or staff", detail: "The team approves you first", press: () => void join() },
            { label: "Parent, guardian or player", detail: "You join with your own code", press: () => again(true) },
          ].map((choice) => (
            <Pressable
              key={choice.label}
              accessibilityRole="button"
              accessibilityLabel={`${choice.label}. ${choice.detail}`}
              disabled={busy}
              onPress={choice.press}
              className={`min-h-[76px] flex-row items-center gap-item rounded-control bg-card px-inset py-item active:bg-secondary ${busy ? "opacity-50" : ""}`}
            >
              <View className="flex-1">
                <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{choice.label}</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">{choice.detail}</Text>
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
            </Pressable>
          ))}
        </View>
        {said}
        <Button variant="ghost" className="mt-inset" disabled={busy} onPress={() => again(false)}>
          Not your team? Use another code
        </Button>
      </View>
    );
  } else {
    body = (
      <View>
        <Text className="text-[17px] leading-[22px] text-muted-foreground">{found.kind === "parent" ? "You are the parent or guardian of" : "You are"}</Text>
        <Text accessibilityRole="header" className="mt-inline font-display text-[44px] leading-[50px] text-foreground">
          {(found.playerName ?? "This player").toUpperCase()}
        </Text>
        <Text className="text-[17px] leading-[22px] text-muted-foreground">in {found.teamName}</Text>
        {said}
        <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void join()}>
          {busy ? "Joining…" : "Yes, join the team"}
        </Button>
        <Button variant="ghost" className="mt-stack" disabled={busy} onPress={() => again(false)}>
          No, use another code
        </Button>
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
