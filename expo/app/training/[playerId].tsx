import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ApiError, changeTrainingPlan, listTrainingPlans, type ListTrainingPlansOutput } from "@/lib/api.gen";
import { atTime, monthShort, weekdayShort } from "@/lib/format";
import { success } from "@/lib/haptics";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { symbolProps } from "@/lib/symbols";
import { space, useThemeColors } from "@/lib/theme";

const PLACE: Record<string, string> = { home: "At home", pitch: "On a pitch", gym: "In the gym" };
const day = (date: string) => {
  const d = atTime(date, null);
  return `${weekdayShort(d)} ${d.getDate()} ${monthShort(d)}`;
};

/** A player's individual training: each plan, its sessions, and a tick for the ones done. */
export default function PlayerTrainingScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const c = useThemeColors();
  const [data, setData] = useState<ListTrainingPlansOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | "private" | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setData(await listTrainingPlans({ playerId }));
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : error instanceof ApiError && error.status === 403 ? "private" : "error");
    }
  }, [playerId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const mark = (sessionId: string, done: boolean) => {
    // Shown at once; the server's answer replaces it, and a failure puts it back.
    const before = data;
    setData((current) =>
      current
        ? { ...current, plans: current.plans.map((plan) => ({ ...plan, sessions: plan.sessions.map((session) => (session.id === sessionId ? { ...session, done } : session)) })) }
        : current,
    );
    if (done) success();
    void changeTrainingPlan({ playerId, change: { kind: "done", sessionId, done } })
      .then((next) => {
        setData(next);
        if (done) toast.show({ message: "Session done", action: { label: "Undo", onPress: () => mark(sessionId, false) } });
      })
      .catch(() => {
        setData(before);
        toast.show({ message: "That wasn't saved. Check your connection and try again." });
      });
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        INDIVIDUAL TRAINING
      </Text>
      {!data ? (
        <View className="-mx-margin mt-group">
          {failed === "private" ? (
            <Text className="px-margin text-[17px] leading-[22px] text-muted-foreground">A player's training is shared with the team's staff and the player's own family.</Text>
          ) : failed ? (
            <LoadFailed what="the training plans" unavailable={failed === "unavailable"} onRetry={() => void load()} />
          ) : (
            <ListSkeleton hero={false} />
          )}
        </View>
      ) : (
        <>
          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{data.playerName}</Text>
          {data.plans.length === 0 ? (
            <Text className="mt-group text-[17px] leading-[22px] text-muted-foreground">
              No training plan yet. A plan is a few sessions to do away from the team, with a tick for each one done.
            </Text>
          ) : null}
          {data.plans.map((plan) => (
            <View key={plan.id} className="mt-group">
              <Text accessibilityRole="header" className="font-display text-[28px] leading-[32px] text-foreground">
                {plan.title.toUpperCase()}
              </Text>
              <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
                {[plan.setBy === "coach" ? "Set by the coach" : "Own plan", `${day(plan.startDate)} to ${day(plan.endDate)}`, plan.weeklySessions ? `${plan.weeklySessions} a week` : null].filter(Boolean).join(" · ")}
              </Text>
              {plan.objective ? <Text className="mt-stack text-[17px] leading-[24px] text-foreground">{plan.objective}</Text> : null}
              <View accessible accessibilityLabel={`${plan.progress.done} of ${plan.progress.total} sessions done`} className="mt-item">
                <View className="h-[8px] overflow-hidden rounded-full bg-secondary">
                  <View className="h-[8px] rounded-full bg-success" style={{ width: `${plan.progress.percent}%` }} />
                </View>
                <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
                  {plan.progress.done} of {plan.progress.total} sessions done
                </Text>
              </View>
              {plan.sessions.map((session) => (
                <View key={session.id} className="flex-row items-start gap-item border-b-hairline border-border py-item">
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: session.done }}
                    accessibilityLabel={`${session.title}, ${session.done ? "done" : "not done"}`}
                    onPress={() => mark(session.id, !session.done)}
                    className="min-h-[44px] min-w-[44px] items-center justify-center"
                  >
                    <SymbolView {...symbolProps(session.done ? "checkmark.circle.fill" : "checkmark.circle")} size={30} tintColor={session.done ? c.success : c.mutedForeground} />
                  </Pressable>
                  <View className="flex-1">
                    <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{session.title}</Text>
                    <Text className="text-[13px] leading-[16px] text-muted-foreground">
                      {[session.plannedDate ? day(session.plannedDate) : null, session.minutes ? `${session.minutes} min` : null, PLACE[session.location] ?? null, `Effort ${session.intensity} of 5`].filter(Boolean).join(" · ")}
                    </Text>
                    {session.description ? <Text className="mt-inline text-[15px] leading-[21px] text-foreground">{session.description}</Text> : null}
                    {session.drills.map((drill, index) => (
                      <Pressable
                        key={`${drill.name}-${index}`}
                        accessibilityRole={drill.drillId ? "button" : undefined}
                        disabled={!drill.drillId}
                        onPress={() => drill.drillId && router.push({ pathname: "/drill/[id]", params: { id: drill.drillId } })}
                        className="min-h-[44px] justify-center"
                      >
                        <Text className={drill.drillId ? "text-[15px] leading-[20px] text-primary" : "text-[15px] leading-[20px] text-foreground"}>{drill.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
              <View className="mt-stack flex-row flex-wrap gap-stack">
                <Button variant="tinted" onPress={() => router.push({ pathname: "/training/session", params: { playerId, planId: plan.id } })}>
                  Add a session
                </Button>
                <Button
                  variant="ghost"
                  onPress={() =>
                    void changeTrainingPlan({ playerId, change: { kind: "archive", planId: plan.id } })
                      .then((next) => {
                        setData(next);
                        toast.show({ message: "Plan put away" });
                      })
                      .catch(() => toast.show({ message: "That wasn't saved. Check your connection and try again." }))
                  }
                >
                  Put this plan away
                </Button>
              </View>
            </View>
          ))}
          <Button className="mt-pause min-h-[52px]" onPress={() => router.push({ pathname: "/training/plan", params: { playerId } })}>
            {data.asCoach ? "Set a new plan" : "Start a new plan"}
          </Button>
        </>
      )}
    </ScrollView>
  );
}
