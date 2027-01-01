import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Text, View } from "react-native";

import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Row } from "@/components/trip/parts";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { stepName, useCare } from "@/lib/academy-care";
import { lastWeek, lengthWords, skillWords, useGrowing } from "@/lib/academy-growing";
import { useChildName } from "@/lib/child";
import { dayWords, goalWord, storedDay } from "@/lib/academy";
import { changeAcademyPlan, getAcademyPlan, type GetAcademyPlanOutput } from "@/lib/api.gen";
import { homeChanged } from "@/lib/freshness";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { serverReason } from "@/lib/problem";

type Change = Parameters<typeof changeAcademyPlan>[0]["change"];

/** A child's academy plan, for the player and their family. */
export default function AcademyPlanScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const router = useRouter();
  const toast = useToast();
  const who = useChildName(playerId);
  const [plan, setPlan] = useState<GetAcademyPlanOutput["plan"] | undefined>(undefined);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  // Null until something is typed, so a reload never wipes a half-written message.
  const [words, setWords] = useState<string | null>(null);
  const { care, failed: careFailed, reload: reloadCare } = useCare(playerId);
  const { growing, failed: growingFailed, reload: reloadGrowing } = useGrowing(playerId);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setPlan((await getAcademyPlan({ playerId })).plan);
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [playerId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const send = async (change: Change, done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await changeAcademyPlan({ playerId, change });
      homeChanged();
      toast.show({ message: done });
      if (change.kind === "words") setWords(null);
      await load();
    } catch (error) {
      setProblem(`Not saved. ${serverReason(error)}.`);
    } finally {
      setBusy(false);
    }
  };

  if (!plan) {
    return (
      <FormScreen title="ACADEMY PLAN" who={who}>
        <View className="mt-group">
          {plan === null ? (
            <>
              <Text className="text-[17px] leading-[22px] text-muted-foreground">This player isn't in an academy squad. If they were before, their development passport is still here.</Text>
              <Button variant="tinted" className="mt-item min-h-[52px]" onPress={() => router.push({ pathname: "/academy/passport", params: { playerId } })}>
                Development passport
              </Button>
            </>
          ) : failed ? (
            <LoadFailed what="the plan" unavailable={failed === "unavailable"} onRetry={() => void load()} />
          ) : (
            <ListSkeleton hero={false} />
          )}
        </View>
      </FormScreen>
    );
  }

  const next = plan.nextReview;
  const week = lastWeek(growing?.practice ?? [], storedDay(new Date()));
  const waiting = (growing?.clips ?? []).filter((clip) => !clip.answer).length;
  const typed = words ?? next?.myWords ?? "";
  return (
    <FormScreen title="ACADEMY PLAN" who={who}>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {plan.teamName}, {plan.academyName}
      </Text>
      {failed ? <Problem>This may be out of date. The latest couldn't be loaded.</Problem> : null}

      {plan.change ? (
        <View accessible className="mt-group rounded-card bg-secondary p-inset">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">Changed training until {dayWords(plan.change.until)}</Text>
          <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{plan.change.what}</Text>
        </View>
      ) : null}

      {care && (care.recovery.length > 0 || care.checkin || care.food.length > 0) ? (
        <View className="mt-group rounded-card bg-card px-inset py-stack">
          {care.recovery.map((recovery) => (
            <Row key={recovery.injuryId} title="Getting back to playing" detail={stepName(recovery.step, recovery.concussion)} onPress={() => router.push({ pathname: "/academy/recovery", params: { playerId, injuryId: recovery.injuryId } })} />
          ))}
          {care.checkin ? (
            <Row
              title="How are you today?"
              detail={!care.checkin.agreed ? "Not switched on" : care.checkin.latest?.day === storedDay(new Date()) ? "Done today" : "Four quick questions"}
              onPress={() => router.push({ pathname: "/academy/checkin", params: { playerId } })}
            />
          ) : null}
          {care.food.length > 0 ? <Row title="Food" detail="What to eat and drink, and when" onPress={() => router.push({ pathname: "/academy/food", params: { playerId } })} /> : null}
        </View>
      ) : careFailed && !care ? (
        <View className="mt-group rounded-card bg-card px-inset py-stack">
          <Row title="Recovery, check-ins and food" detail="Couldn't be loaded. Try again" onPress={() => void reloadCare()} />
        </View>
      ) : null}

      {(growing?.groups ?? []).map((group) => (
        <View key={group.id} accessible className="mt-group rounded-card bg-card p-inset">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{group.title}</Text>
          <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{[dayWords(group.day), group.time, group.place].filter(Boolean).join(", ")}</Text>
        </View>
      ))}

      {growing ? (
        <View className="mt-group rounded-card bg-card px-inset py-stack">
          {growing.clips.length > 0 ? (
            <Row
              title="Coach's questions"
              detail={waiting === 0 ? "All answered" : waiting === 1 ? "One clip to answer" : `${waiting} clips to answer`}
              onPress={() => router.push({ pathname: "/academy/clips", params: { playerId } })}
            />
          ) : null}
          {growing.practice ? <Row title="Time on the ball" detail={week.days === 0 ? "Nothing logged this week" : `${lengthWords(week.minutes)} on ${week.days} ${week.days === 1 ? "day" : "days"} this week`} onPress={() => router.push({ pathname: "/academy/practice", params: { playerId } })} /> : null}
          {growing.mind ? <Row title="Mind skill" detail={skillWords[growing.mind.skill] ?? "One to practise"} onPress={() => router.push({ pathname: "/academy/mind", params: { playerId } })} /> : null}
          {growing.exams ? <Row title="Exams" detail={growing.exams[0] ? `${growing.exams[0].what}, ${dayWords(growing.exams[0].from)}` : "Tell the coaches the dates"} onPress={() => router.push({ pathname: "/academy/exams", params: { playerId } })} /> : null}
          <Row title="Progress" detail="Steps, fitness tests and workshops" onPress={() => router.push({ pathname: "/academy/progress", params: { playerId } })} />
        </View>
      ) : growingFailed ? (
        <View className="mt-group rounded-card bg-card px-inset py-stack">
          <Row title="Practice, exams and progress" detail="Couldn't be loaded. Try again" onPress={() => void reloadGrowing()} />
        </View>
      ) : null}

      {next ? (
        <>
          <Heading>{`${next.dueOn < storedDay(new Date()) ? "REVIEW WAS DUE" : "NEXT REVIEW,"} ${dayWords(next.dueOn).toUpperCase()}`}</Heading>
          <Text className="text-[17px] leading-[22px] text-foreground">{[next.time, next.place].filter(Boolean).join(", ") || "The coach will confirm the time and place."}</Text>
          {next.withParent && plan.isParent ? (
            <Button
              variant={next.coming ? "tinted" : undefined}
              className="mt-item min-h-[52px]"
              disabled={busy}
              onPress={() => void send({ kind: "coming", reviewId: next.id, coming: !next.coming }, next.coming ? "The coach knows you can't make it" : "The coach knows you're coming")}
            >
              {next.coming ? "You're coming. Change" : "I'll be there"}
            </Button>
          ) : null}
          <View className="mt-group">
            <Field label="Anything the coaches should know before it?" value={typed} onChangeText={setWords} multiline maxLength={2000} className="min-h-[100px]" style={{ textAlignVertical: "top" }} />
          </View>
          <Button variant="tinted" className="mt-item min-h-[52px]" disabled={busy || !typed.trim() || typed === next.myWords} onPress={() => void send({ kind: "words", reviewId: next.id, body: typed }, "Sent to the coaches")}>
            Send to the coaches
          </Button>
        </>
      ) : null}
      <Problem>{problem}</Problem>

      <Heading>WORKING ON</Heading>
      {plan.goals.length === 0 ? <Text className="text-[17px] leading-[22px] text-muted-foreground">No goals have been set yet.</Text> : null}
      {plan.goals.map((goal) => (
        <View key={goal.id} className="py-stack">
          <View accessible className="flex-row items-baseline justify-between gap-item">
            <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{goal.title}</Text>
            <Text className={`text-[15px] leading-[20px] ${goal.status === "achieved" ? "text-success" : "text-primary"}`}>{goalWord(goal.status)}</Text>
          </View>
          {(care?.clips ?? []).filter((clip) => clip.goalId === goal.id).map((clip) => (
            <Text key={clip.id} accessibilityRole="link" className="py-stack text-[17px] leading-[22px] text-primary" onPress={() => void Linking.openURL(clip.url)}>
              Watch: {clip.title}
            </Text>
          ))}
        </View>
      ))}

      <Button variant="tinted" className="mt-group min-h-[52px]" onPress={() => router.push({ pathname: "/academy/session", params: { playerId } })}>
        Log how a session felt
      </Button>

      {plan.notes.length > 0 ? <Heading>FROM THE COACHES</Heading> : null}
      {plan.notes.map((note) => (
        <View key={note.id} accessible className="py-stack">
          <Text className="text-[17px] leading-[24px] text-foreground">{note.body}</Text>
          <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">
            {note.author}, {dayWords(note.at)}
          </Text>
        </View>
      ))}

      {plan.reviews.length > 0 ? <Heading>PAST REVIEWS</Heading> : null}
      {plan.reviews.map((review) => (
        <View key={review.id} className="py-stack">
          <Text className="text-[15px] font-semibold leading-[20px] text-foreground">
            {dayWords(review.on)}, with {review.coach}
          </Text>
          <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{review.agreed}</Text>
          {review.parentSigned ? (
            <Text className="mt-inline text-[15px] leading-[20px] text-success">Signed by a parent</Text>
          ) : plan.isParent ? (
            <Button className="mt-stack" disabled={busy} onPress={() => void send({ kind: "sign", reviewId: review.id }, "Signed")}>
              Sign this review
            </Button>
          ) : null}
        </View>
      ))}

      <Button variant="tinted" className="mt-group min-h-[52px]" onPress={() => router.push({ pathname: "/academy/passport", params: { playerId } })}>
        Development passport
      </Button>

      {plan.concernsOpen ? (
        <Button variant="ghost" className="mt-pause min-h-[52px]" onPress={() => router.push({ pathname: "/academy/concern", params: { academyId: plan.academyId, playerId } })}>
          Raise a wellbeing concern
        </Button>
      ) : null}
    </FormScreen>
  );
}
