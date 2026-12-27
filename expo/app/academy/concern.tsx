import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";

import { FormScreen, Problem } from "@/components/FormScreen";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useChildName } from "@/lib/child";
import { reportAcademyConcern } from "@/lib/api.gen";
import { serverReason } from "@/lib/problem";

/** Gives a concern to the academy's wellbeing officer, and says plainly whether they have been told. */
export default function ConcernScreen() {
  const { academyId, playerId } = useLocalSearchParams<{ academyId: string; playerId?: string }>();
  const router = useRouter();
  const who = useChildName(playerId);
  const [about, setAbout] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [alerted, setAlerted] = useState<boolean | null>(null);

  const send = async () => {
    if (!body.trim()) return setProblem("Write what you saw or heard first.");
    setBusy(true);
    setProblem(null);
    try {
      setAlerted((await reportAcademyConcern({ academyId, playerId: playerId || null, about, body })).alerted);
    } catch (error) {
      setProblem(`Not sent. ${serverReason(error)}.`);
      setBusy(false);
    }
  };

  if (alerted !== null) {
    return (
      <FormScreen title="CONCERN RECEIVED">
        <Text accessibilityLiveRegion="polite" className="mt-group text-[17px] leading-[24px] text-foreground">
          {alerted
            ? "The wellbeing officer has been emailed that it's waiting. The email has no details in it."
            : "Your concern is saved, but the email alert didn't go. Please tell the wellbeing officer in person or by phone that it's waiting."}
        </Text>
        <Button className="mt-group min-h-[52px]" onPress={() => router.back()}>
          Done
        </Button>
      </FormScreen>
    );
  }
  return (
    <FormScreen title="RAISE A CONCERN" who={who ? `About ${who}` : null}>
      <View className="mt-group rounded-card bg-secondary p-inset">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">If a child is in immediate danger, call 999 first.</Text>
        <Button variant="ghost" onPress={() => void Linking.openURL("tel:999")}>
          Call 999
        </Button>
      </View>
      {playerId ? null : (
        <View className="mt-group">
          <Field label="Who or what is it about?" value={about} onChangeText={setAbout} maxLength={200} />
        </View>
      )}
      <View className="mt-group">
        <Field
          label="What did you see or hear?"
          hint="Use their own words where you can. Stick to what happened and when."
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={4000}
          className="min-h-[160px]"
          style={{ textAlignVertical: "top" }}
        />
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void send()}>
        {busy ? "Sending…" : "Send to the wellbeing officer"}
      </Button>
      <Text className="mt-item text-[13px] leading-[18px] text-muted-foreground">
        Only the academy's wellbeing officers can read this, and you can't read it back afterwards. If it concerns the officer, don't use this form: contact the safeguarding team at your national football association, the NSPCC on 0808 800 5000, or the police on 101. Sending this doesn't report it to the police or the council.
      </Text>
    </FormScreen>
  );
}
