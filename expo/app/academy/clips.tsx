import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";

import { Problem } from "@/components/FormScreen";
import { GrowingScreen, type Sending } from "@/components/GrowingScreen";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { timeWords, type Growing } from "@/lib/academy-growing";

const body = "text-[17px] leading-[24px] text-foreground";

function Clip({ clip, busy, send }: { clip: Growing["clips"][number] } & Sending) {
  const [answer, setAnswer] = useState(clip.answer ?? "");
  return (
    <View className="mt-group rounded-card bg-card p-inset">
      <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{clip.title}</Text>
      <Button variant="tinted" className="mt-item" onPress={() => void Linking.openURL(clip.url)}>
        {clip.startsAt ? `Watch it, from ${timeWords(clip.startsAt)}` : "Watch it"}
      </Button>
      <Text className={`mb-stack mt-item ${body}`}>{clip.question}</Text>
      <Field label="Your answer" value={answer} onChangeText={setAnswer} multiline maxLength={1000} className="min-h-[100px]" style={{ textAlignVertical: "top" }} />
      <Button className="mt-item min-h-[52px]" disabled={busy || !answer.trim() || answer === clip.answer} onPress={() => void send({ kind: "answer", clipId: clip.id, answer }, "Sent to the coach")}>
        {clip.answer ? "Change my answer" : "Send my answer"}
      </Button>
    </View>
  );
}

/** Clips the coach asked a question about. */
export default function ClipsScreen() {
  const { playerId } = useLocalSearchParams<{ playerId: string }>();
  return (
    <GrowingScreen playerId={playerId} title="COACH'S QUESTIONS">
      {(growing, sending) => (
        <>
          <Problem>{sending.problem}</Problem>
          {growing.clips.length === 0 ? <Text className={`mt-group ${body}`}>No questions just now.</Text> : null}
          {growing.clips.map((clip) => (
            <Clip key={clip.id} clip={clip} {...sending} />
          ))}
        </>
      )}
    </GrowingScreen>
  );
}
