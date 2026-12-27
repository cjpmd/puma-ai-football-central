import * as Linking from "expo-linking";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { clubProblem } from "@/components/ClubSetup";
import { MenuButton, SegmentedControl } from "@/components/native";
import { NationChoice, type ClubNation } from "@/components/NationChoice";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeClubMember, changeClubSetup, getClub, type GetClubOutput, saveClub } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

type Level = "grassroots_junior" | "amateur_professional";
const ROLES = [
  { value: "club_admin", label: "Admin" },
  { value: "club_chair", label: "Chair" },
  { value: "club_secretary", label: "Secretary" },
  { value: "club_member", label: "Member" },
] as const;

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
      {children}
    </Text>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} className="flex-1">
      <Text className="font-display text-[44px] leading-[48px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
        {value}
      </Text>
      <Text className="text-[13px] leading-[16px] text-muted-foreground">{label}</Text>
    </View>
  );
}

/** A club: its teams in numbers, the people who run it, its academies, and its details for its admins. */
export default function ClubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [club, setClub] = useState<GetClubOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "member" | null>(null);
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>("grassroots_junior");
  const [nation, setNation] = useState<ClubNation | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number]["value"]>("club_member");
  const [adding, setAdding] = useState(false);
  const [addProblem, setAddProblem] = useState<string | null>(null);

  const take = useCallback((next: GetClubOutput) => {
    setClub(next);
    setName(next.name);
    setNation((next.nation ?? null) as ClubNation | null);
    setLevel(next.level === "amateur_professional" ? "amateur_professional" : "grassroots_junior");
  }, []);
  const load = useCallback(async () => {
    setFailed(null);
    try {
      take(await getClub({ id }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && (error.status === 403 || error.status === 404) ? "member" : "error");
    }
  }, [id, take]);
  useEffect(() => {
    void load();
  }, [load]);

  const member = (change: Parameters<typeof changeClubMember>[0]["change"], done: string) => {
    void changeClubMember({ id, change })
      .then((next) => {
        take(next);
        toast.show({ message: done });
      })
      .catch((error: unknown) =>
        toast.show({ message: error instanceof ApiError && (error.status === 400 || error.status === 403) ? `${serverReason(error)}.` : "That wasn't saved. Check your connection and try again." }),
      );
  };

  const addPerson = async () => {
    setAdding(true);
    setAddProblem(null);
    try {
      await changeClubSetup({ clubId: id, change: { kind: "addMember", email: email.trim(), role } });
      setEmail("");
      await load();
      toast.show({ message: "Added to the club" });
    } catch (error) {
      setAddProblem(clubProblem(error));
    } finally {
      setAdding(false);
    }
  };

  const saveDetails = async () => {
    setBusy(true);
    try {
      await saveClub({ id, name, level, ...(nation ? { nation } : {}), ...(club?.referenceNumber ? { referenceNumber: club.referenceNumber } : {}) });
      await load();
      toast.show({ message: "Club details saved" });
    } catch (error) {
      toast.show({ message: error instanceof ApiError && (error.status === 400 || error.status === 403) ? `${serverReason(error)}.` : "That wasn't saved. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  if (!club) {
    return (
      <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>
        {failed === "member" ? (
          <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">This club is shown to the people who are part of it.</Text>
        ) : failed ? (
          <LoadFailed what="this club" unavailable={failed === "unavailable"} onRetry={() => void load()} />
        ) : (
          <ListSkeleton hero={false} />
        )}
      </View>
    );
  }

  const changed = name.trim() !== club.name || level !== club.level || nation !== (club.nation ?? null);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[44px] text-foreground">
          {club.name.toUpperCase()}
        </Text>
        <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
          {[club.level === "amateur_professional" ? "Amateur and professional" : "Grassroots and junior", `${club.plan.replace(/^./, (first) => first.toUpperCase())} plan`].join("  ·  ")}
        </Text>
        <View className="mt-group flex-row">
          <Total label="Teams" value={club.totals.teams} />
          <Total label="Players" value={club.totals.players} />
          <Total label="Staff" value={club.totals.staff} />
        </View>

        <Heading>TEAMS</Heading>
        {club.teams.length === 0 ? (
          <Text className="text-[17px] leading-[22px] text-muted-foreground">No team has joined this club yet. A team joins from its settings, under Club, with the club's serial number.</Text>
        ) : null}
        {club.teams.map((team) => (
          <View key={team.id} accessible className="min-h-[52px] flex-row items-center gap-item py-stack">
            <View className="flex-1">
              <Text className="text-[17px] leading-[22px] text-foreground">{team.name}</Text>
              {team.ageGroup ? <Text className="text-[13px] leading-[16px] text-muted-foreground">{team.ageGroup}</Text> : null}
            </View>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">
              {team.players} players · {team.staff} staff
            </Text>
          </View>
        ))}
        {club.canManage && club.serialNumber ? (
          <View accessible className="mt-stack">
            <Text className="text-[13px] leading-[16px] text-muted-foreground">Serial number for teams to join</Text>
            <Text selectable className="font-display text-[28px] leading-[32px] text-foreground">
              {club.serialNumber}
            </Text>
          </View>
        ) : null}

        <Heading>PEOPLE</Heading>
        {club.members.map((person, index) => (
          <View key={person.id} className="min-h-[56px] flex-row items-center gap-item py-stack" style={{ zIndex: club.members.length - index }}>
            <View className="flex-1">
              <Text className="text-[17px] leading-[22px] text-foreground">
                {person.name}
                {person.you ? " (you)" : ""}
              </Text>
              <Text className="text-[13px] leading-[16px] text-muted-foreground">{[person.roleLabel, person.email].filter(Boolean).join(" · ")}</Text>
            </View>
            {club.canManage ? (
              <MenuButton
                label="Change"
                actions={[
                  ...ROLES.filter((option) => option.value !== person.role).map((option) => ({
                    label: `Make ${option.label.toLowerCase()}`,
                    onPress: () => member({ kind: "setRole", memberId: person.id, role: option.value }, `${person.name} is now ${option.label.toLowerCase()}`),
                  })),
                  { label: "Remove from the club", destructive: true, onPress: () => member({ kind: "remove", memberId: person.id }, `${person.name} removed from the club`) },
                ]}
              />
            ) : null}
          </View>
        ))}

        {club.canManage ? (
          <View className="mt-item" style={{ zIndex: 0 }}>
            <Text className="mb-stack text-[15px] leading-[20px] text-muted-foreground">Add someone by email. They need an Origin Sports account with this email already.</Text>
            <Input
              accessibilityLabel="Their email"
              placeholder="Their email"
              value={email}
              onChangeText={(text) => {
                setAddProblem(null);
                setEmail(text);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />
            <View className="mt-stack">
              <SegmentedControl options={ROLES.map((option) => ({ label: option.label, value: option.value }))} value={role} onChange={setRole} />
            </View>
            {addProblem ? (
              <Text accessibilityLiveRegion="polite" className="mt-stack text-[15px] leading-[20px] text-destructive">
                {addProblem}
              </Text>
            ) : null}
            <Button variant="tinted" className="mt-item min-h-[52px]" disabled={adding || !email.trim()} accessibilityState={{ disabled: adding || !email.trim() }} onPress={() => void addPerson()}>
              {adding ? "Adding…" : "Add to the club"}
            </Button>
          </View>
        ) : null}

        <Heading>MORE</Heading>
        {[
          ...(club.canManage
            ? [
                { path: "/club/officials" as const, label: "Officials", detail: "The club's admin, chair and secretary" },
                { path: "/club/year-groups" as const, label: "Year groups", detail: club.yearGroups.length > 0 ? club.yearGroups.map((group) => group.name).join(", ") : "Group the club's teams by age" },
              ]
            : []),
          { path: "/club/facilities" as const, label: "Facilities", detail: "Pitches, halls and rooms, and their bookings" },
          ...(club.canManage ? [{ path: "/club/report" as const, label: "Summary, kit and equipment", detail: "The club in numbers, across every team" }] : []),
        ].map((entry) => (
          <Pressable key={entry.path} accessibilityRole="button" onPress={() => router.push({ pathname: entry.path, params: { id } })} className="min-h-[56px] justify-center py-2 active:bg-secondary">
            <Text className="text-[17px] leading-[22px] text-foreground">{entry.label}</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">{entry.detail}</Text>
          </Pressable>
        ))}

        {club.academies.length > 0 ? <Heading>ACADEMY</Heading> : null}
        {club.academies.map((academy) => (
          <View key={academy.id} className="py-stack">
            <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{academy.name}</Text>
            {academy.category ? <Text className="text-[13px] leading-[16px] text-muted-foreground">Category {academy.category}</Text> : null}
            {academy.performanceAppUrl ? (
              <Button
                variant="tinted"
                className="mt-stack"
                onPress={() => void Linking.openURL(academy.performanceAppUrl ?? "").catch(() => toast.show({ message: "The performance app couldn't be opened." }))}
              >
                Open the performance app
              </Button>
            ) : null}
          </View>
        ))}

        {club.canManage ? (
          <>
            <Heading>CLUB DETAILS</Heading>
            <Input accessibilityLabel="Club name" value={name} onChangeText={setName} autoCapitalize="words" />
            <View className="mt-item">
              <SegmentedControl
                options={[
                  { label: "Grassroots", value: "grassroots_junior" },
                  { label: "Amateur and pro", value: "amateur_professional" },
                ]}
                value={level}
                onChange={setLevel}
              />
            </View>
            <View className="mt-item"><NationChoice value={nation} onChange={setNation} /></View>
            <Button className="mt-item min-h-[52px]" disabled={busy || !changed || !name.trim()} accessibilityState={{ disabled: busy || !changed || !name.trim() }} onPress={() => void saveDetails()}>
              {busy ? "Saving…" : "Save club details"}
            </Button>
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
