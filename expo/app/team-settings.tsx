import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, MenuButton, Stepper, Toggle } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getTeamSettings, type GetTeamSettingsOutput, saveTeamSettings } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { atTime, monthShort } from "@/lib/format";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

const FORMATS = ["3-a-side", "4-a-side", "5-a-side", "7-a-side", "9-a-side", "11-a-side"] as const;
type Format = (typeof FORMATS)[number];
const NAMES = [
  { value: "firstName", label: "First name" },
  { value: "surname", label: "Surname" },
  { value: "fullName", label: "Full name" },
  { value: "initials", label: "Initials" },
] as const;
type NameDisplay = (typeof NAMES)[number]["value"];
const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">{children}</Text>;
}

const MORE = [
  { path: "/team/look", label: "Logo and header", detail: "The team's badge and the top of its website pages" },
  { path: "/team/kits", label: "Kit designs", detail: "Home, away, training and goalkeeper kits" },
  { path: "/team/kit-items", label: "Kit items and sizes", detail: "What the team hands out, and the sizes it comes in" },
  { path: "/team/kit-issued", label: "Kit handed out", detail: "Who has been given what" },
  { path: "/team/kit-sizes", label: "Squad sizes", detail: "What each player takes, ready for an order" },
  { path: "/team/equipment", label: "Equipment", detail: "Balls, bibs, cones and their condition" },
  { path: "/team/categories", label: "Performance categories", detail: "The groups a game's teams are picked into" },
  { path: "/team/attributes", label: "Player attributes", detail: "What coaches rate players on" },
  { path: "/team/club", label: "Club", detail: "Join a club with its serial number, or leave it" },
  { path: "/team/split", label: "Split the team", detail: "Make a second team and move some players to it" },
] as const;

/** A team's settings for its staff: its details, how names are shown, the join code and who sees what. */
export default function TeamSettingsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const router = useRouter();
  const c = useThemeColors();
  const { team, refresh } = useClub();
  const teamId = team?.id ?? null;
  const [settings, setSettings] = useState<GetTeamSettingsOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [draft, setDraft] = useState<GetTeamSettingsOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const take = useCallback((next: GetTeamSettingsOutput) => {
    setSettings(next);
    setDraft(next);
  }, []);
  const load = useCallback(async () => {
    if (!teamId) return;
    setFailed(null);
    try {
      take(await getTeamSettings({ teamId }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [teamId, take]);
  useEffect(() => {
    void load();
  }, [load]);

  const send = async (input: Omit<Parameters<typeof saveTeamSettings>[0], "teamId">, done: string, keepDraft = false) => {
    if (!teamId) return;
    setBusy(true);
    setProblem(null);
    try {
      const next = await saveTeamSettings({ teamId, ...input });
      // A switch or a new code leaves details that are typed but not yet saved as they are.
      if (keepDraft) {
        setSettings(next);
        setDraft((before) => (before ? { ...before, privacy: next.privacy, playerCards: next.playerCards, joinCode: next.joinCode, joinCodeExpires: next.joinCodeExpires } : next));
      } else take(next);
      void refresh();
      toast.show({ message: done });
    } catch (error) {
      setProblem(
        error instanceof ApiError && error.status === 403 ? "Only the team's manager and coaches can change its settings." : error instanceof ApiError && error.status === 400 ? `${serverReason(error)}.` : "That wasn't saved. Check your connection and try again.",
      );
      if (keepDraft && settings) setDraft((before) => (before ? { ...before, privacy: settings.privacy, playerCards: settings.playerCards } : before));
    } finally {
      setBusy(false);
    }
  };

  if (!settings || !draft) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed ? <LoadFailed what="the team's settings" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}
      </View>
    );
  }

  const edit = (patch: Partial<GetTeamSettingsOutput>) => setDraft((before) => (before ? { ...before, ...patch } : before));
  const format = FORMATS.find((option) => option === draft.gameFormat) ?? ("7-a-side" as Format);
  const nameDisplay: NameDisplay = NAMES.find((option) => option.value === draft.nameDisplay)?.value ?? "firstName";
  const expires = settings.joinCodeExpires ? new Date(settings.joinCodeExpires) : null;

  if (!settings.canEdit) {
    return (
      <View className="flex-1 bg-background px-margin" style={{ paddingTop: space.inset }}>
        <Text className="text-[17px] leading-[22px] text-muted-foreground">Team settings are for the team's manager and coaches.</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          TEAM SETTINGS
        </Text>

        <Label>MORE SETTINGS</Label>
        {MORE.map((entry, index) => (
          <View key={entry.path}>
            {index > 0 ? <View className="h-hairline bg-border" /> : null}
            <Pressable accessibilityRole="button" onPress={() => router.push(entry.path)} className="min-h-[56px] flex-row items-center gap-item py-2 active:bg-secondary">
              <View className="flex-1">
                <Text className="text-[17px] leading-[22px] text-foreground">{entry.label}</Text>
                <Text className="text-[15px] leading-[20px] text-muted-foreground">{entry.detail}</Text>
              </View>
              <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
            </Pressable>
          </View>
        ))}

        <Label>TEAM NAME</Label>
        <Input accessibilityLabel="Team name" value={draft.name} onChangeText={(name) => edit({ name })} />
        <Label>AGE GROUP</Label>
        <Input accessibilityLabel="Age group" value={draft.ageGroup} onChangeText={(ageGroup) => edit({ ageGroup })} placeholder="2015s" />
        <View className="mt-item" style={{ zIndex: 3 }}>
          <View className="min-h-[48px] flex-row items-center justify-between">
            <Text className="text-[17px] leading-[22px] text-foreground">Game format</Text>
            <MenuButton label={format} actions={FORMATS.map((option) => ({ label: option, onPress: () => edit({ gameFormat: option }) }))} />
          </View>
        </View>
        <Stepper label="Match length" value={draft.gameMinutes ?? 50} min={10} max={200} step={5} onChange={(gameMinutes) => edit({ gameMinutes })} format={(value) => `${value} min`} />
        <View style={{ zIndex: 2 }}>
          <View className="min-h-[48px] flex-row items-center justify-between">
            <Text className="text-[17px] leading-[22px] text-foreground">Player names shown as</Text>
            <MenuButton label={NAMES.find((option) => option.value === nameDisplay)?.label ?? "First name"} actions={NAMES.map((option) => ({ label: option.label, onPress: () => edit({ nameDisplay: option.value }) }))} />
          </View>
        </View>
        <DateField label="Season starts" value={atTime(draft.seasonStart ?? dayOf(new Date()), null)} onChange={(d) => edit({ seasonStart: dayOf(d) })} />
        <DateField label="Season ends" value={atTime(draft.seasonEnd ?? dayOf(new Date()), null)} onChange={(d) => edit({ seasonEnd: dayOf(d) })} />
        <Label>HOME GROUND</Label>
        <Input accessibilityLabel="Home ground" value={draft.homeGround} onChangeText={(homeGround) => edit({ homeGround })} placeholder="Pitch or address" />
        <Label>MANAGER CONTACT</Label>
        <Input accessibilityLabel="Manager name" value={draft.managerName} onChangeText={(managerName) => edit({ managerName })} placeholder="Name" autoCapitalize="words" />
        <Input className="mt-stack" accessibilityLabel="Manager email" value={draft.managerEmail} onChangeText={(managerEmail) => edit({ managerEmail })} placeholder="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
        <Input className="mt-stack" accessibilityLabel="Manager phone" value={draft.managerPhone} onChangeText={(managerPhone) => edit({ managerPhone })} placeholder="Phone" keyboardType="phone-pad" />
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button
          className="mt-inset min-h-[52px]"
          disabled={busy || !draft.name.trim()}
          accessibilityState={{ disabled: busy || !draft.name.trim() }}
          onPress={() =>
            void send(
              {
                details: {
                  name: draft.name,
                  ageGroup: draft.ageGroup,
                  seasonStart: draft.seasonStart,
                  seasonEnd: draft.seasonEnd,
                  gameFormat: format,
                  gameMinutes: draft.gameMinutes ?? 50,
                  homeGround: draft.homeGround,
                  managerName: draft.managerName,
                  managerEmail: draft.managerEmail,
                  managerPhone: draft.managerPhone,
                  nameDisplay,
                },
              },
              "Team details saved",
            )
          }
        >
          {busy ? "Saving…" : "Save team details"}
        </Button>

        <Label>PLAYER CARDS</Label>
        <Toggle
          label="Show players as cards"
          value={draft.playerCards}
          disabled={busy}
          onChange={(on) => {
            edit({ playerCards: on });
            void send({ playerCards: on }, `Player cards: ${on ? "on" : "off"}`, true);
          }}
        />
        <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">Off gives everyone a plain profile, which older squads may prefer. Ratings and designs are kept.</Text>

        <Label>JOIN CODE</Label>
        <Text selectable className="font-display text-[34px] leading-[40px] text-foreground">
          {settings.joinCode ?? "None yet"}
        </Text>
        {expires ? (
          <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
            {expires.getTime() < Date.now() ? "Expired" : "Works until"} {expires.getDate()} {monthShort(expires)} {expires.getFullYear()}. For coaches and staff only. You approve each person before they join. Parents and players need their own code, on the player's page.
          </Text>
        ) : null}
        <Button variant="tinted" className="mt-stack" disabled={busy} onPress={() => void send({ newJoinCode: true }, "New join code made. The old one no longer works.", true)}>
          Make a new code
        </Button>

        <Label>PLAN</Label>
        <Text className="text-[17px] leading-[22px] text-foreground">{settings.plan.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase())}</Text>

        <Label>WHO SEES WHAT</Label>
        {draft.privacy.map((entry) => (
          <Toggle
            key={entry.key}
            label={entry.label}
            value={entry.on}
            disabled={busy}
            onChange={(on) => {
              setDraft((before) => (before ? { ...before, privacy: before.privacy.map((other) => (other.key === entry.key ? { ...other, on } : other)) } : before));
              void send({ privacy: [{ key: entry.key as Parameters<typeof saveTeamSettings>[0] extends { privacy?: (infer P)[] } ? (P extends { key: infer K } ? K : never) : never, on }] }, `${entry.label}: ${on ? "on" : "off"}`, true);
            }}
          />
        ))}
        <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">Staff always see everything. Splitting a team into two is on the website.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
