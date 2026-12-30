import { type Href, router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { DayBlock } from "@/components/ResultCard";
import { Button } from "@/components/ui/Button";
import { getSessionPlan, type GetSessionPlanOutput, listTrainingPlans, type ListTrainingPlansOutput } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { fixtureStart, longDay } from "@/lib/format";
import { readable } from "@/lib/layout";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";
import { nextUp } from "@/lib/training";

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-group font-display text-[22px] leading-[28px] text-foreground">
      {children}
    </Text>
  );
}

function Row({ title, detail, percent, to }: { title: string; detail: string; percent?: number | undefined; to: Href }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} onPress={() => router.push(to)} className="min-h-[64px] flex-row items-center gap-item rounded-control bg-card px-inset py-item active:bg-secondary">
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
          {title}
        </Text>
        <Text className="mt-[2px] text-[15px] leading-[20px] text-muted-foreground" numberOfLines={1}>
          {detail}
        </Text>
        {percent !== undefined ? (
          <View className="mt-stack h-[6px] overflow-hidden rounded-full bg-secondary">
            <View className="h-[6px] rounded-full bg-success" style={{ width: `${percent}%` }} />
          </View>
        ) : null}
      </View>
      <SymbolView {...symbolProps("chevron.right")} size={18} tintColor={c.mutedForeground} />
    </Pressable>
  );
}

/** Training at a glance: the team's next session, what each of the person's own players does next, and the way to the drills and tactics. */
export default function TrainingScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const { me, team, upcoming, now } = useClub();
  const [plans, setPlans] = useState<Record<string, ListTrainingPlansOutput>>({});
  const [session, setSession] = useState<GetSessionPlanOutput | null>(null);
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  const next = upcoming.find((fixture) => fixture.typeLabel === "Training") ?? null;
  const nextId = next?.id ?? null;
  const players = me?.players ?? [];
  const playerIds = players.map((player) => player.id).join(",");

  // Each line fills in as its own answer arrives; one that can't be read still opens its screen, which says why.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      for (const id of playerIds ? playerIds.split(",") : []) {
        listTrainingPlans({ playerId: id })
          .then((found) => {
            if (live) setPlans((before) => ({ ...before, [id]: found }));
          })
          .catch(() => undefined);
      }
      if (nextId) {
        getSessionPlan({ eventId: nextId })
          .then((found) => {
            if (live) setSession(found);
          })
          .catch(() => undefined);
      }
      return () => {
        live = false;
      };
    }, [playerIds, nextId]),
  );

  const lineFor = (id: string): { detail: string; percent?: number } => {
    const found = plans[id]?.plans;
    if (!found) return { detail: "Training plan" };
    if (found.length === 0) return { detail: "No plan yet" };
    const sessions = found.flatMap((plan) => plan.sessions);
    const up = nextUp(found);
    const percent = sessions.length > 0 ? Math.round((100 * sessions.filter((one) => one.done).length) / sessions.length) : 0;
    if (!up) return { detail: sessions.length > 0 ? "All sessions done" : "No sessions yet", ...(sessions.length > 0 ? { percent } : {}) };
    return { detail: `Next: ${up.session.title}`, percent };
  };

  const plan = session && session.eventId === nextId ? session : null;
  const planned = plan ? plan.drills.length : 0;
  const start = next ? fixtureStart(next) : null;
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        TRAINING
      </Text>

      {team ? (
        <>
          <Heading>NEXT SESSION</Heading>
          {next && start ? (
            <View className="rounded-control bg-card p-item">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${next.title}, ${longDay(start, now)}${next.startTime ? ` at ${next.startTime}` : ""}. Open`}
                onPress={() => router.push({ pathname: "/event/[id]", params: { id: next.id } })}
                className="flex-row gap-item active:opacity-70"
              >
                <DayBlock date={start} />
                <View className="w-[4px] self-stretch rounded-full bg-primary" />
                <View className="flex-1 justify-center">
                  <Text className="text-[17px] font-semibold leading-[22px] text-foreground" numberOfLines={1}>
                    {next.title}
                  </Text>
                  <Text className="text-[15px] leading-[20px] text-foreground" numberOfLines={2}>
                    {[longDay(start, now), next.startTime].filter(Boolean).join(" at ")}
                  </Text>
                  {next.place ? (
                    <Text className="text-[13px] leading-[18px] text-muted-foreground" numberOfLines={1}>
                      {next.place}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
              {plan && (plan.canEdit || planned > 0) ? (
                <Button variant="tinted" className="mt-item" onPress={() => router.push({ pathname: "/session-plan/[id]", params: { id: next.id } })}>
                  {planned > 0 ? `See the plan: ${planned} ${planned === 1 ? "drill" : "drills"}, ${plan.totalMinutes} min` : "Plan this session"}
                </Button>
              ) : null}
            </View>
          ) : (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">No training in the calendar yet.</Text>
          )}
        </>
      ) : null}

      {players.length > 0 || team?.isStaff ? (
        <>
          <Heading>PLAYER PLANS</Heading>
          <View className="gap-stack">
            {players.map((player) => (
              <Row key={player.id} title={player.name} {...lineFor(player.id)} to={{ pathname: "/training/[playerId]", params: { playerId: player.id } }} />
            ))}
            {team?.isStaff ? <Row title="Plans for the squad" detail="Open a player, then tap Training" to="/squad" /> : null}
          </View>
        </>
      ) : null}

      <Heading>DRILLS</Heading>
      <Row title="Drill library" detail="Search by name or subject, and watch" to="/drills" />
      {team?.isStaff ? (
        <Button className="mt-item min-h-[52px]" onPress={() => router.push("/draw")}>
          Draw your own drill
        </Button>
      ) : null}
      {team?.isStaff ? (
        <>
          <Heading>TACTICS</Heading>
          <Row title="Tactics" detail="Our shape, the press and set pieces" to="/tactics" />
        </>
      ) : null}
    </ScrollView>
  );
}
