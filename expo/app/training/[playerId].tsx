import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Disclosure } from "@/components/Disclosure";
import { MenuButton } from "@/components/native";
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
import { inOrder, type Session } from "@/lib/training";

const PLACE: Record<string, string> = { home: "At home", pitch: "On a pitch", gym: "In the gym" };
const day = (date: string) => {
  const d = atTime(date, null);
  const weekday = weekdayShort(d);
  return `${weekday.slice(0, 1)}${weekday.slice(1).toLowerCase()} ${d.getDate()} ${monthShort(d)}`;
};

/** A session as someone reads it before starting: when, how long, what to do and its drills. */
function SessionDetail({ session, large = false }: { session: Session; large?: boolean }) {
  return (
    <View className="flex-1">
      <Text className={large ? "text-[22px] font-semibold leading-[28px] text-foreground" : "text-[17px] font-semibold leading-[22px] text-foreground"}>{session.title}</Text>
      <Text className="text-[15px] leading-[20px] text-muted-foreground">
        {[session.plannedDate ? day(session.plannedDate) : null, session.minutes ? `${session.minutes} min` : null, PLACE[session.location] ?? null].filter(Boolean).join(" · ")}
      </Text>
      {large && session.description ? <Text className="mt-stack text-[17px] leading-[24px] text-foreground">{session.description}</Text> : null}
      {large
        ? session.drills.map((drill, index) => (
            <Pressable
              key={`${drill.name}-${index}`}
              accessibilityRole={drill.drillId ? "button" : undefined}
              disabled={!drill.drillId}
              onPress={() => drill.drillId && router.push({ pathname: "/drill/[id]", params: { id: drill.drillId } })}
              className="min-h-[44px] justify-center"
            >
              <Text className={drill.drillId ? "text-[17px] leading-[22px] text-primary" : "text-[17px] leading-[22px] text-foreground"}>{drill.name}</Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}

/** One of the other sessions: a tick and a name, with what to do a tap away. */
function SessionRow({ session, onMark }: { session: Session; onMark?: (id: string, done: boolean) => void }) {
  const c = useThemeColors();
  const [open, setOpen] = useState(false);
  const more = session.description !== null || session.drills.length > 0;
  return (
    <View className="flex-row items-start gap-stack border-t-hairline border-border py-stack">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: session.done }}
        aria-checked={session.done}
        accessibilityLabel={`${session.title}, ${session.done ? "done" : "not done"}`}
        disabled={!onMark}
        onPress={() => onMark?.(session.id, !session.done)}
        className="min-h-[44px] min-w-[44px] items-center justify-center"
      >
        <SymbolView {...symbolProps(session.done ? "checkmark.circle.fill" : "circle")} size={28} tintColor={session.done ? c.success : c.mutedForeground} />
      </Pressable>
      <Pressable accessibilityRole={more ? "button" : undefined} accessibilityState={more ? { expanded: open } : undefined} aria-expanded={more ? open : undefined} disabled={!more} onPress={() => setOpen((was) => !was)} className="min-h-[44px] flex-1 justify-center active:opacity-60">
        <SessionDetail session={session} />
        {open && session.description ? <Text className="mt-inline text-[15px] leading-[21px] text-foreground">{session.description}</Text> : null}
        {open && session.drills.length > 0 ? <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">{session.drills.map((drill) => drill.name).join(", ")}</Text> : null}
      </Pressable>
    </View>
  );
}

/** A player's individual training: for each plan the one session to do next, with the rest folded away. */
export default function PlayerTrainingScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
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

  const putAway = (planId: string) => {
    void changeTrainingPlan({ playerId, change: { kind: "archive", planId } })
      .then((next) => {
        setData(next);
        toast.show({ message: "Plan put away" });
      })
      .catch(() => toast.show({ message: "That wasn't saved. Check your connection and try again." }));
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        {data ? `${data.playerName.toUpperCase()}'S TRAINING` : "TRAINING"}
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
          {data.plans.length === 0 ? (
            <Text className="mt-group text-[17px] leading-[22px] text-muted-foreground">
              No training plan yet. A plan is a few sessions to do away from the team, with a tick for each one done.
            </Text>
          ) : null}
          {data.plans.map((plan) => {
            const { next, later, done } = inOrder(plan.sessions);
            return (
              <View key={plan.id} className="mt-group">
                {/* Above what follows, so its menu opens over it. */}
                <View className="flex-row items-start gap-item" style={{ zIndex: 1 }}>
                  <View className="flex-1">
                    <Text accessibilityRole="header" className="font-display text-[24px] leading-[30px] text-foreground">
                      {plan.title.toUpperCase()}
                    </Text>
                    <Text className="text-[15px] leading-[20px] text-muted-foreground">
                      {plan.progress.total > 0 ? `${plan.progress.done} of ${plan.progress.total} done · ` : ""}until {day(plan.endDate)}
                    </Text>
                  </View>
                  {plan.canChange ? <MenuButton
                    label="Edit"
                    actions={[
                      { label: "Add a session", onPress: () => router.push({ pathname: "/training/session", params: { playerId, planId: plan.id } }) },
                      { label: "Put this plan away", onPress: () => putAway(plan.id) },
                    ]}
                  /> : null}
                </View>
                <View accessible accessibilityLabel={`${plan.progress.done} of ${plan.progress.total} sessions done`} className="mt-stack h-[8px] overflow-hidden rounded-full bg-secondary">
                  <View className="h-[8px] rounded-full bg-success" style={{ width: `${plan.progress.percent}%` }} />
                </View>

                {next ? (
                  <View className="mt-item rounded-card bg-card p-inset">
                    <Text className="font-display-semi text-[15px] leading-[20px] text-primary">NEXT</Text>
                    <SessionDetail session={next} large />
                    {plan.canChange ? (
                      <Button className="mt-item min-h-[52px]" onPress={() => mark(next.id, true)}>
                        Mark as done
                      </Button>
                    ) : null}
                  </View>
                ) : (
                  <Text className="mt-item text-[17px] leading-[22px] text-foreground">{plan.sessions.length === 0 ? "No sessions yet." : "Every session is done. Well played."}</Text>
                )}
                {plan.sessions.length === 0 && plan.canChange ? (
                  <Button variant="tinted" className="mt-item" onPress={() => router.push({ pathname: "/training/session", params: { playerId, planId: plan.id } })}>
                    Add the first session
                  </Button>
                ) : null}

                {later.length > 0 ? (
                  <View className="mt-stack">
                    <Disclosure label={`${later.length} more to do`} detail={`Then ${later[0]!.title}`}>
                      {later.map((session) => (
                        <SessionRow key={session.id} session={session} {...(plan.canChange ? { onMark: mark } : {})} />
                      ))}
                    </Disclosure>
                  </View>
                ) : null}
                {done.length > 0 ? (
                  <Disclosure label={`${done.length} done`}>
                    {done.map((session) => (
                      <SessionRow key={session.id} session={session} {...(plan.canChange ? { onMark: mark } : {})} />
                    ))}
                  </Disclosure>
                ) : null}
                {plan.objective ? (
                  <Disclosure label="About this plan">
                    <Text className="text-[17px] leading-[24px] text-foreground">{plan.objective}</Text>
                    <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">
                      {[plan.setBy === "coach" ? "Set by the coach" : "Own plan", `From ${day(plan.startDate)}`, plan.weeklySessions ? `${plan.weeklySessions} a week` : null].filter(Boolean).join(" · ")}
                    </Text>
                  </Disclosure>
                ) : null}
              </View>
            );
          })}
          <Button variant={data.plans.length > 0 ? "tinted" : "default"} className="mt-pause min-h-[52px]" onPress={() => router.push({ pathname: "/training/plan", params: { playerId } })}>
            {data.asCoach ? "Set a new plan" : "Start a new plan"}
          </Button>
        </>
      )}
    </ScrollView>
  );
}
