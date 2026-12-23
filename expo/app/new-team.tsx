import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { AGE_GROUPS, type Format, FORMATS, usualFormat } from "@/lib/account";
import { ApiError, createTeam } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

function Choices<T extends string>({ label, options, value, onChange, words = (option) => option, problem }: { label: string; options: readonly T[]; value: T | null; onChange: (next: T) => void; words?: (option: T) => string; problem?: string | undefined }) {
  return (
    <View>
      <Text className="mb-stack text-[15px] font-semibold leading-[20px] text-foreground">{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-stack">
        {options.map((option) => {
          const on = option === value;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={option}
              onPress={() => onChange(option)}
              className={`min-h-[44px] min-w-[56px] items-center justify-center rounded-control px-4 active:opacity-80 ${on ? "bg-primary" : "bg-secondary"}`}
            >
              <Text className={`text-[15px] leading-[20px] ${on ? "font-semibold text-primary-foreground" : "text-foreground"}`}>{words(option)}</Text>
            </Pressable>
          );
        })}
      </View>
      {problem ? (
        <Text accessibilityLiveRegion="polite" className="mt-stack text-[13px] leading-[18px] text-destructive">
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

/** Starting a team: three answers, then its code to hand out. */
export default function NewTeamScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const { selectTeam } = useClub();
  const [name, setName] = useState("");
  const [age, setAge] = useState<(typeof AGE_GROUPS)[number] | null>(null);
  // Follows the age group until the person picks one themselves.
  const [picked, setPicked] = useState<Format | null>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<{ name?: string; age?: string; form?: string }>({});
  const [made, setMade] = useState<{ name: string; joinCode: string | null } | null>(null);
  const format = picked ?? (age ? usualFormat(age) : null);

  const create = async () => {
    if (!name.trim() || !age || !format) {
      return setProblems({ ...(name.trim() ? {} : { name: "Give the team a name." }), ...(age ? {} : { age: "Choose an age group." }) });
    }
    setBusy(true);
    setProblems({});
    try {
      const { teamId, joinCode } = await createTeam({ name: name.trim(), ageGroup: age, format });
      setMade({ name: name.trim(), joinCode });
      selectTeam(teamId);
    } catch (error) {
      setProblems({ form: error instanceof ApiError && error.status === 403 ? "Your account can't start a team." : "The team wasn't created. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const share = (code: string, team: string) => {
    void Share.share({ message: `Join ${team} on Origin Sports.\n\nCoaches: use the team code ${code}.\nParents and players: we'll send you your own code.` }).catch(() => undefined);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        {made ? (
          <View>
            <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
              {made.name.toUpperCase()} IS READY
            </Text>
            <Text accessibilityLiveRegion="polite" className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
              You are its manager. Add your players next: each one gets a code for their parents.
            </Text>
            <Button className="mt-group min-h-[52px]" onPress={() => router.replace("/player/edit")}>
              Add the first player
            </Button>
            <Button variant="ghost" className="mt-stack" onPress={() => (router.canDismiss() ? router.dismissAll() : router.replace("/"))}>
              Go to the team
            </Button>
            {made.joinCode ? (
              <View className="mt-group rounded-control bg-card p-inset">
                <Text className="text-[15px] leading-[20px] text-muted-foreground">Team code, for your coaches</Text>
                <Text selectable accessibilityLabel={`Team code ${made.joinCode.split("").join(" ")}`} className="mt-inline font-display text-[40px] leading-[46px] text-foreground" style={{ letterSpacing: 3 }}>
                  {made.joinCode}
                </Text>
                <Button variant="tinted" className="mt-item" onPress={() => share(made.joinCode!, made.name)}>
                  Share the code
                </Button>
                <Text className="mt-item text-[13px] leading-[18px] text-muted-foreground">You approve each coach before they see anything. The code stays in Team settings.</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View>
            <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
              START A TEAM
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">You can change all of this later.</Text>
            <View className="mt-group gap-group">
              <Field
                label="Team name"
                value={name}
                onChangeText={(text) => {
                  setName(text);
                  setProblems(({ name: _fixed, ...rest }) => rest);
                }}
                problem={problems.name}
                placeholder="Riverside U12"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={100}
                returnKeyType="done"
              />
              <Choices
                label="Age group"
                options={AGE_GROUPS}
                value={age}
                onChange={(next) => {
                  setAge(next);
                  setProblems(({ age: _fixed, ...rest }) => rest);
                }}
                problem={problems.age}
              />
              {format ? <Choices label="Players a side" options={FORMATS} value={format} onChange={setPicked} words={(option) => option.replace("-a-side", "")} /> : null}
            </View>
            {problems.form ? (
              <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
                {problems.form}
              </Text>
            ) : null}
            <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void create()}>
              {busy ? "Creating…" : "Create team"}
            </Button>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
