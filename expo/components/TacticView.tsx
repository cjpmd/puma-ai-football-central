import { useMemo } from "react";
import { Text, View } from "react-native";

import { DrillPlayer } from "@/components/DrillDrawing";
import { boardOf } from "@/lib/tactics";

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
