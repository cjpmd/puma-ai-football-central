import { useMemo, useRef, useState } from "react";
import { ScrollView, type ScrollViewInstance, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DrillPlayer } from "@/components/DrillDrawing";
import { Button } from "@/components/ui/Button";
import { readable } from "@/lib/layout";
import { boardOf, type MatchTactic, namesOf } from "@/lib/tactics";
import { space } from "@/lib/theme";

interface TacticViewProps {
  name: string;
  message: string;
  drawing: string;
  jobs: { line: string; name: string; text: string }[];
  names?: Record<string, string>;
  mine?: string[];
  ownJobs?: { name: string | null; line: string; text: string }[];
}

/** One tactic to watch: the message, the pitch, the viewer's own job when they are in the team, and everyone else's. */
export function TacticView({ name, message, drawing, jobs, names = {}, mine = [], ownJobs = [] }: TacticViewProps) {
  const board = useMemo(() => boardOf(drawing), [drawing]);
  const rest = jobs.filter((job) => !ownJobs.some((own) => own.line === job.line));
  return (
    <View className="gap-inset">
      <View>
        <Text accessibilityRole="header" className="font-display text-[34px] leading-[38px] text-foreground">
          {name.toUpperCase()}
        </Text>
        {message ? <Text className="mt-inline text-[17px] leading-[24px] text-foreground">{message}</Text> : null}
      </View>
      {board ? <DrillPlayer key={drawing} board={board} autoPlay talk={{ about: message }} tactic={{ names, mine }} /> : <Text className="text-[17px] leading-[24px] text-muted-foreground">This one was drawn with a newer version of Origin. Update the app to watch it.</Text>}
      {ownJobs.map((job, index) => (
        <View key={index} className="rounded-card bg-primary/15 p-inset">
          <Text className="text-[15px] leading-[20px] text-muted-foreground">{job.name ? `Your job, ${job.name}` : "Your job"}</Text>
          <Text className="text-[17px] font-semibold leading-[24px] text-foreground">{job.text}</Text>
        </View>
      ))}
      {rest.length > 0 ? (
        <View className="gap-item">
          {rest.map((job) => (
            <View key={job.line}>
              <Text className="text-[15px] font-semibold leading-[20px] text-foreground">{job.name}</Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">{job.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A match's tactics to watch, one at a time. */
export function MatchTacticViewer({ title, tactics }: { title: string; tactics: MatchTactic[] }) {
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, Math.min(at, tactics.length - 1));
  const tactic = tactics[index];
  const go = (to: number) => {
    setAt(to);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  return (
    <ScrollView ref={scroll} className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}>
      <Text className="text-[15px] leading-[20px] text-muted-foreground">{[title, tactics.length > 1 ? `${index + 1} of ${tactics.length}` : null].filter(Boolean).join("  ·  ")}</Text>
      {tactic ? <TacticView key={tactic.id} name={tactic.name} message={tactic.message} drawing={tactic.shown} jobs={tactic.jobs} names={namesOf(tactic)} mine={tactic.mine} ownJobs={tactic.ownJobs} /> : <Text className="mt-inset text-[17px] leading-[24px] text-foreground">Nothing is shared for this match yet.</Text>}
      {tactics.length > 1 ? (
        <View className="mt-group flex-row gap-stack">
          <Button variant="tinted" className="min-h-[52px] flex-1" disabled={index === 0} onPress={() => go(index - 1)}>Previous</Button>
          <Button className="min-h-[52px] flex-1" disabled={index === tactics.length - 1} onPress={() => go(index + 1)}>Next</Button>
        </View>
      ) : null}
    </ScrollView>
  );
}
