import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { InviteByEmail } from "@/components/InviteByEmail";
import { MenuButton, SegmentedControl } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeTeamStaff, listTeamStaff, type ListTeamStaffOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";
import { serverReason } from "@/lib/problem";

type Role = "team_manager" | "team_assistant_manager" | "team_coach";
const ROLES: { value: Role; label: string }[] = [
  { value: "team_coach", label: "Coach" },
  { value: "team_assistant_manager", label: "Assistant" },
  { value: "team_manager", label: "Manager" },
];
const WORD: Record<Role, string> = { team_coach: "Coach", team_assistant_manager: "Assistant manager", team_manager: "Manager" };

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[22px] leading-[28px] text-foreground">
      {children}
    </Text>
  );
}

/** What someone says they have trained in, under their name. */
function Trained({ items }: { items: ListTeamStaffOutput["academyStaff"][number]["qualifications"] }) {
  return items.map((item) => (
    <View key={item.id} accessible className="mt-stack">
      <Text className="text-[15px] leading-[20px] text-foreground">{item.title}</Text>
      <Text className="text-[13px] leading-[18px] text-muted-foreground">{item.detail}</Text>
      {item.when ? <Text className={`text-[13px] leading-[18px] ${item.state === "over" ? "text-destructive" : item.state === "soon" ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{item.when}</Text> : null}
    </View>
  ));
}

/** A team's staff: who they are, requests to join them, and for the manager, approving, changing and removing. */
export default function StaffScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const router = useRouter();
  const { team } = useClub();
  const teamId = team?.id ?? null;
  const [data, setData] = useState<ListTeamStaffOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "staff" | null>(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("team_coach");
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!teamId) return;
    setFailed(null);
    try {
      setData(await listTeamStaff({ teamId }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && error.status === 403 ? "staff" : "error");
    }
  }, [teamId]);
  // Read again on coming back, so what was just added to your own list is here.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const change = async (work: Parameters<typeof changeTeamStaff>[0]["change"], done: string): Promise<boolean> => {
    if (!teamId) return false;
    try {
      setData(await changeTeamStaff({ teamId, change: work }));
      toast.show({ message: done });
      return true;
    } catch (error) {
      // The server's own words say why a manager can't be removed or a role can't change.
      toast.show({ message: error instanceof ApiError && (error.status === 403 || error.status === 400) ? `${serverReason(error)}.` : "That wasn't saved. Check your connection and try again." });
      return false;
    }
  };

  const list = async () => {
    if (!name.trim()) return setProblem("Add their name.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setProblem("Add their email address, so they are linked when they sign up.");
    setProblem(null);
    if (await change({ kind: "list", name, email: email.trim(), role }, `${name.trim()} added to the staff list`)) {
      setName("");
      setEmail("");
      setAdding(false);
    }
  };

  const yours = (some: boolean) => (
    <Button variant="ghost" className="-ml-4 mt-inline self-start" onPress={() => router.push("/qualifications")}>
      {some ? "Change your qualifications" : "Add your qualifications"}
    </Button>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          STAFF
        </Text>
        {team ? <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{team.name}</Text> : null}
        {!data ? (
          <View className="-mx-margin mt-group">
            {failed === "staff" ? (
              <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">The staff list is for the team's manager and coaches.</Text>
            ) : failed ? (
              <LoadFailed what="the staff list" unavailable={failed === "unavailable"} onRetry={() => void load()} />
            ) : (
              <ListSkeleton hero={false} />
            )}
          </View>
        ) : (
          <>
            {data.requests.length > 0 ? <Heading>WAITING TO JOIN</Heading> : null}
            {data.requests.map((request, index) => (
              <View key={request.id} className="py-stack" style={{ zIndex: data.requests.length - index + 50 }}>
                <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{request.name}</Text>
                <Text className="text-[13px] leading-[16px] text-muted-foreground">{request.email}</Text>
                {data.canManage ? (
                  <View className="mt-stack min-h-[44px] flex-row flex-wrap items-center gap-inset">
                    <MenuButton
                      label="Approve as"
                      actions={ROLES.map((option) => ({
                        label: WORD[option.value],
                        onPress: () => void change({ kind: "setRole", userId: request.userId, role: option.value }, `${request.name} joined the staff as ${WORD[option.value].toLowerCase()}`),
                      }))}
                    />
                    <Button variant="ghost" accessibilityLabel={`Turn down ${request.name}`} onPress={() => void change({ kind: "decline", requestId: request.id }, `${request.name}'s request turned down`)}>
                      Turn down
                    </Button>
                  </View>
                ) : (
                  <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">The team's manager approves requests.</Text>
                )}
              </View>
            ))}

            {data.requests.length > 0 ? <Heading>ON THE STAFF</Heading> : <View className="mt-group" />}
            {data.staff.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">Nobody is listed as staff yet.</Text> : null}
            {data.staff.map((person, index) => (
              <View key={person.userId ?? person.staffId ?? person.name} className="min-h-[56px] flex-row items-start gap-item py-stack" style={{ zIndex: data.staff.length - index }}>
                <View className="flex-1">
                  <Text className="text-[17px] leading-[22px] text-foreground">
                    {person.name}
                    {person.you ? " (you)" : ""}
                  </Text>
                  <Text className="text-[13px] leading-[16px] text-muted-foreground">
                    {[person.roleLabel, person.hasAccount ? null : "No account yet", person.email].filter(Boolean).join(" · ")}
                  </Text>
                  <Trained items={person.qualifications} />
                  {person.you ? yours(person.qualifications.length > 0) : null}
                </View>
                {data.canManage && !person.you ? (
                  <MenuButton
                    label="Change"
                    actions={
                      person.userId
                        ? [
                            ...ROLES.map((option) => ({
                              label: `Make ${WORD[option.value].toLowerCase()}`,
                              onPress: () => void change({ kind: "setRole", userId: person.userId ?? "", role: option.value }, `${person.name} is now ${WORD[option.value].toLowerCase()}`),
                            })),
                            { label: "Remove from the staff", destructive: true, onPress: () => void change({ kind: "remove", userId: person.userId ?? "" }, `${person.name} removed from the staff`) },
                          ]
                        : [{ label: "Take off the list", destructive: true, onPress: () => void change({ kind: "unlist", staffId: person.staffId ?? "" }, `${person.name} taken off the list`) }]
                    }
                  />
                ) : null}
              </View>
            ))}

            {data.academyStaff.length > 0 ? <Heading>FROM THE ACADEMY</Heading> : null}
            {data.academyStaff.map((person) => (
              <View key={person.id} className="py-stack">
                <Text className="text-[17px] leading-[22px] text-foreground">
                  {person.name}
                  {person.you ? " (you)" : ""}
                </Text>
                <Text className="text-[13px] leading-[16px] text-muted-foreground">{person.roleLabel}</Text>
                <Trained items={person.qualifications} />
                {person.you ? yours(person.qualifications.length > 0) : null}
              </View>
            ))}
            {data.qualificationsNote ? <Text className="mt-item text-[13px] leading-[18px] text-muted-foreground">{data.qualificationsNote}</Text> : null}

            {data.canManage && teamId ? <InviteByEmail label="Invite a coach by email" roles={ROLES} to={team?.name ?? "the team"} teamId={teamId} /> : null}
            {adding ? (
              <View className="mt-group">
                <Text className="mb-stack text-[15px] leading-[20px] text-muted-foreground">
                  For someone who has no account yet. They join the staff when they sign up with this email. Someone with an account joins with the team's code instead.
                </Text>
                <Input accessibilityLabel="Staff name" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" />
                <Input className="mt-stack" accessibilityLabel="Staff email" value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
                <View className="mt-item">
                  <SegmentedControl options={ROLES} value={role} onChange={setRole} />
                </View>
                {problem ? (
                  <Text accessibilityLiveRegion="polite" className="mt-stack text-[15px] leading-[20px] text-destructive">
                    {problem}
                  </Text>
                ) : null}
                <Button className="mt-item min-h-[52px]" onPress={() => void list()}>
                  Add to the staff list
                </Button>
                <Button variant="ghost" onPress={() => setAdding(false)}>
                  Cancel
                </Button>
              </View>
            ) : (
              <Button variant="tinted" className="mt-group min-h-[52px]" onPress={() => setAdding(true)}>
                List someone without an account
              </Button>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
