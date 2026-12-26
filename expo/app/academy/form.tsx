import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AcademyField } from "@/components/academy/AcademyFields";
import { FormScreen, Problem } from "@/components/FormScreen";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { act, draftFor, keepDraft, letGo, takeOver, useOpen, useStillHere, type Form, type Words } from "@/lib/academy-app";
import { forNext, missing, showing, startingAnswers, toSend, type Answers } from "@/lib/academy-form";
import { reasonOrSignal } from "@/lib/problem";

const body = "text-[17px] leading-[24px] text-foreground";

function Reading({ words }: { words: Words }) {
  const router = useRouter();
  return (
    <FormScreen title={words.title.toUpperCase()}>
      {words.lines.map((line) => (
        <Text key={line} className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
          {line}
        </Text>
      ))}
      <View className="mt-group rounded-card bg-card p-inset">
        <Text selectable className={body}>{words.body}</Text>
      </View>
      <Button className="mt-group min-h-[52px]" onPress={() => router.back()}>
        Done
      </Button>
    </FormScreen>
  );
}

function Filling({ academyId, form }: { academyId: string; form: Form }) {
  const router = useRouter();
  const toast = useToast();
  const open = useOpen(academyId);
  const here = useStillHere();
  const [found] = useState(() => draftFor(form));
  const [answers, setAnswers] = useState<Answers>(() => found ?? startingAnswers(form.fields));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [words, setWords] = useState<Words | null>(null);
  const change = (key: string, value: string) => {
    setAnswers((now) => {
      const next = { ...now, [key]: value };
      keepDraft(form, next);
      return next;
    });
  };
  const { helper } = form;

  const send = async () => {
    const gap = missing(form.fields, answers);
    if (gap) return setProblem(gap);
    setBusy(true);
    setProblem(null);
    try {
      const done = await act(academyId, form.action, toSend(form.fields, answers, form.fixed));
      keepDraft(form, null);
      if (!here.current) return;
      toast.show({ message: done.message });
      if (done.show) return setWords(done.show);
      if (form.next) {
        const next = forNext(form.fields, answers, form.next);
        if (next[form.next]) return setAnswers(next);
      }
      router.back();
      if (done.go?.id) open(done.go.screen, done.go.id);
    } catch (error) {
      if (here.current) setProblem(`Not saved. ${reasonOrSignal(error)}.`);
    } finally {
      if (here.current) setBusy(false);
    }
  };
  const help = async () => {
    if (!helper) return;
    setBusy(true);
    setProblem(null);
    try {
      const done = await act(academyId, helper.action, form.fixed);
      if (here.current && done.fill) change(helper.into, done.fill);
    } catch (error) {
      if (here.current) setProblem(`No draft. ${reasonOrSignal(error)}.`);
    } finally {
      if (here.current) setBusy(false);
    }
  };

  if (words) return <Reading words={words} />;
  return (
    <FormScreen title={form.title.toUpperCase()}>
      {form.note ? <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">{form.note}</Text> : null}
      {found ? <Text className="mt-item text-[15px] leading-[20px] text-primary">What you wrote earlier is still here. It isn't saved yet.</Text> : null}
      <View className="mt-group gap-group">
        {form.fields
          .filter((field) => showing(field, answers))
          .map((field) => (
            <View key={field.key}>
              <AcademyField field={field} value={answers[field.key] ?? ""} onChange={(value) => change(field.key, value)} />
              {helper?.into === field.key ? (
                <View className="mt-item">
                  <Button variant="tinted" disabled={busy || !!(answers[field.key] ?? "").trim()} onPress={() => void help()}>
                    {helper.label}
                  </Button>
                  <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{(answers[field.key] ?? "").trim() ? "Clear the box to ask for a draft." : helper.note}</Text>
                </View>
              ) : null}
            </View>
          ))}
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={() => void send()}>
        {busy ? "Saving…" : form.submit}
      </Button>
    </FormScreen>
  );
}

/** A form an academy screen opened, or words it gave to read. */
export default function AcademyFormScreen() {
  const { academyId } = useLocalSearchParams<{ academyId: string }>();
  const router = useRouter();
  const [taken] = useState(takeOver);
  const { form, words } = taken;
  // What was shown, such as the words of a concern, isn't held on to once this closes.
  useEffect(() => () => letGo(taken), [taken]);
  if (words) return <Reading words={words} />;
  if (form) return <Filling academyId={academyId} form={form} />;
  return (
    <FormScreen title="FORM CLOSED">
      <Text className={`mt-stack ${body}`}>Go back and open it again.</Text>
      <Button className="mt-group min-h-[52px]" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
        Go back
      </Button>
    </FormScreen>
  );
}
