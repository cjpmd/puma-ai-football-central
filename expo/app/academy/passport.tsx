import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { dayWords, goalWord } from "@/lib/academy";
import { stepWords } from "@/lib/academy-growing";
import { getAppLinks, getDevelopmentPassport, savePassportWords, type GetDevelopmentPassportOutput } from "@/lib/api.gen";
import { useChildName } from "@/lib/child";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { areaWords, byArea, bySeason, footOf, footWords, lowerIsFaster, plot, testLines } from "@/lib/passport";
import { reasonOrSignal } from "@/lib/problem";
import { useThemeColors } from "@/lib/theme";

type Passport = GetDevelopmentPassportOutput["passport"];
const body = "text-[17px] leading-[24px] text-foreground";
const small = "text-[15px] leading-[21px] text-muted-foreground";

const Bar = ({ share }: { share: number }) => (
  <View className="mt-inline h-[8px] overflow-hidden rounded-full bg-secondary">
    <View className="h-full rounded-full bg-primary" style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }} />
  </View>
);

/** One test over time, against the player's own earlier results and nobody else's. */
function TestChart({ line }: { line: ReturnType<typeof testLines>[number] }) {
  const c = useThemeColors();
  const first = line.points[0]!;
  const last = line.points[line.points.length - 1]!;
  const dots = plot(line.points, 300, 90, 10);
  return (
    <View accessible accessibilityLabel={`${line.test}. ${line.points.map((point) => `${dayWords(point.day)}: ${point.value} ${line.unit}`).join(". ")}`} className="mt-stack rounded-card bg-card p-inset">
      <View className="flex-row items-baseline justify-between gap-item">
        <Text className="flex-1 text-[17px] font-semibold leading-[22px] text-foreground">{line.test}</Text>
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{`${last.value} ${line.unit}`.trim()}</Text>
      </View>
      {line.points.length > 1 ? (
        <>
          <Svg width="100%" height={90} viewBox="0 0 300 90">
            <Polyline points={dots.map((dot) => `${dot.x},${dot.y}`).join(" ")} fill="none" stroke={c.primary} strokeWidth={2.5} />
            {dots.map((dot, at) => (
              <Circle key={at} cx={dot.x} cy={dot.y} r={4} fill={c.primary} />
            ))}
          </Svg>
          <View className="flex-row justify-between">
            <Text className={small}>{`${first.value}, ${dayWords(first.day)}`}</Text>
            <Text className={small}>{`${last.value}, ${dayWords(last.day)}`}</Text>
          </View>
          {lowerIsFaster(line.test) ? <Text className={small}>Lower is faster</Text> : null}
        </>
      ) : (
        <Text className={small}>{dayWords(last.day)}</Text>
      )}
    </View>
  );
}

/** The player's own part, written by them or their family. */
function Words({ playerId, passport, onSaved }: { playerId: string; passport: Passport; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [about, setAbout] = useState(passport.about ?? "");
  const [foot, setFoot] = useState(footOf(passport.foot));
  const [likes, setLikes] = useState(passport.likesToPlay ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const same = about === (passport.about ?? "") && foot === footOf(passport.foot) && likes === (passport.likesToPlay ?? "");
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await savePassportWords({ playerId, about, foot, likesToPlay: likes });
      toast.show({ message: "Saved" });
      await onSaved();
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Heading>YOUR WORDS</Heading>
      <Field label="About me as a player" value={about} onChangeText={setAbout} multiline maxLength={1000} className="min-h-[100px]" style={{ textAlignVertical: "top" }} />
      <Text className={`mt-inline ${small}`}>What you enjoy, what you're good at and what you're working on. Leave out your address, school and phone number. Your coaches can read it.</Text>
      <Text className="mb-stack mt-group text-[15px] font-semibold leading-[20px] text-foreground">Strongest foot</Text>
      <View className="flex-row flex-wrap gap-stack">
        {(["right", "left", "both"] as const).map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: foot === value }}
            onPress={() => setFoot((now) => (now === value ? null : value))}
            className={`min-h-[44px] justify-center rounded-control px-4 active:opacity-70 ${foot === value ? "bg-primary" : "bg-secondary"}`}
          >
            <Text className={`text-[15px] leading-[20px] ${foot === value ? "text-primary-foreground" : "text-foreground"}`}>{footWords[value]}</Text>
          </Pressable>
        ))}
      </View>
      <View className="mt-group">
        <Field label="Where I like to play" value={likes} onChangeText={setLikes} maxLength={120} />
      </View>
      <Problem>{problem}</Problem>
      <Button variant="tinted" className="mt-item min-h-[52px]" disabled={busy || same} onPress={() => void save()}>
        {busy ? "Saving…" : "Save my words"}
      </Button>
    </>
  );
}

/** Who a player is, what they have played and how they have come on. Theirs to keep, also after they leave. */
export default function PassportScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  const who = useChildName(playerId);
  const [passport, setPassport] = useState<Passport | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    setFailed(null);
    try {
      setPassport((await getDevelopmentPassport({ playerId })).passport);
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [playerId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const print = async () => {
    setProblem(null);
    try {
      await Linking.openURL(`${(await getAppLinks()).siteUrl.replace(/\/$/, "")}/passport/${playerId}`);
    } catch {
      setProblem("The website couldn't be opened. Try again.");
    }
  };

  if (!passport) {
    return (
      <FormScreen title="DEVELOPMENT PASSPORT" who={who}>
        <View className="mt-group">{failed ? <LoadFailed what="the passport" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}</View>
      </FormScreen>
    );
  }
  const seasons = bySeason(passport);
  const foot = footOf(passport.foot);
  const most = Math.max(1, ...seasons.map((season) => season.minutes));
  return (
    <FormScreen title="DEVELOPMENT PASSPORT" who={who}>
      <Text className={`mt-inline ${small}`}>{[passport.teamName, passport.clubName, foot ? footWords[foot] : null].filter(Boolean).join(", ")}</Text>
      {failed ? <Problem>This may be out of date. The latest couldn't be loaded.</Problem> : null}
      <Button className="mt-group min-h-[52px]" onPress={() => void print()}>
        Choose what to include and print
      </Button>
      <Text className={`mt-stack ${small}`}>Opens the website, where you can save it as a PDF. You may need to sign in.</Text>
      <Problem>{problem}</Problem>

      {passport.mayWrite ? <Words playerId={playerId} passport={passport} onSaved={load} /> : null}

      {passport.summary ? (
        <>
          <Heading>FROM THE ACADEMY</Heading>
          <Text className={body}>{passport.summary}</Text>
          <Text className={small}>{[passport.summaryBy, passport.summaryAt ? dayWords(passport.summaryAt) : null].filter(Boolean).join(", ")}</Text>
        </>
      ) : null}

      <Heading>DEVELOPMENT</Heading>
      {passport.goals.length === 0 ? <Text className={small}>Goals set with the coaches will show here.</Text> : null}
      {byArea(passport.goals).map((area) => (
        <View key={area.corner} accessible className="py-stack">
          <View className="flex-row items-baseline justify-between gap-item">
            <Text className={body}>{areaWords[area.corner] ?? area.corner}</Text>
            <Text className={small}>{`${area.achieved} of ${area.worked} achieved`}</Text>
          </View>
          <Bar share={area.achieved / area.worked} />
        </View>
      ))}
      {passport.goals.map((goal, at) => (
        <View key={at} accessible className="py-stack">
          <Text className={body}>{goal.title}</Text>
          <Text className={small}>{`${goalWord(goal.status)}, ${goal.status === "achieved" ? dayWords(goal.changed) : `since ${dayWords(goal.since)}`}`}</Text>
        </View>
      ))}

      {seasons.length > 0 ? <Heading>MATCHES AND MINUTES</Heading> : null}
      {seasons.map((season) => (
        <View key={season.season} accessible className="py-stack">
          <View className="flex-row items-baseline justify-between gap-item">
            <Text className={`${body} font-semibold`}>{season.label}</Text>
            <Text className={small}>{`${season.matches} ${season.matches === 1 ? "match" : "matches"}, ${season.minutes.toLocaleString("en-GB")} min`}</Text>
          </View>
          <Text className={small}>{[season.teams.join(", "), season.positions.join(", ")].filter(Boolean).join(" · ")}</Text>
          <Bar share={season.minutes / most} />
        </View>
      ))}

      {passport.tests.length > 0 ? <Heading>FITNESS TESTS</Heading> : null}
      {testLines(passport.tests).map((line) => (
        <TestChart key={line.test} line={line} />
      ))}

      {passport.milestones.length > 0 ? <Heading>STEPS</Heading> : null}
      {passport.milestones.map((step, at) => (
        <View key={at} accessible className="py-stack">
          <Text className={body}>{stepWords[step.kind] ?? "A step forward"}</Text>
          <Text className={small}>{[dayWords(step.day), step.detail, step.until ? `until ${dayWords(step.until)}` : null].filter(Boolean).join(", ")}</Text>
        </View>
      ))}

      {passport.clips.length > 0 ? <Heading>VIDEO CLIPS</Heading> : null}
      {passport.clips.map((clip) => (
        <Pressable key={clip.id} accessibilityRole="link" className="min-h-[44px] justify-center py-stack active:opacity-70" onPress={() => void Linking.openURL(clip.url)}>
          <Text className="text-[17px] leading-[22px] text-primary">{clip.title}</Text>
          <Text className={small}>{clip.goal}</Text>
        </Pressable>
      ))}

      {passport.reviews.length > 0 ? <Heading>REVIEWS</Heading> : null}
      {passport.reviews.map((review, at) => (
        <View key={at} className="py-stack">
          <Text className="text-[15px] font-semibold leading-[20px] text-foreground">{[dayWords(review.on), review.coach ? `with ${review.coach}` : null].filter(Boolean).join(", ")}</Text>
          <Text className={body}>{review.agreed}</Text>
        </View>
      ))}
      {passport.notes.length > 0 ? <Heading>FROM THE COACHES</Heading> : null}
      {passport.notes.map((note, at) => (
        <View key={at} accessible className="py-stack">
          <Text className={body}>{note.body}</Text>
          <Text className={small}>{`${note.author}, ${dayWords(note.at)}`}</Text>
        </View>
      ))}
      <Text className={`mt-group ${small}`}>Injuries, growth and staff-only notes are never included.</Text>
    </FormScreen>
  );
}
