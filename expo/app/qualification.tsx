import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";

import { FormScreen, Problem } from "@/components/FormScreen";
import { DateField, MenuButton, Toggle } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { storedDay } from "@/lib/academy";
import { ApiError, getMyQualifications, removeMyQualification, saveMyQualification, type GetMyQualificationsOutput, type SaveMyQualificationInput } from "@/lib/api.gen";
import { atTime } from "@/lib/format";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { serverReason } from "@/lib/problem";

type Item = GetMyQualificationsOutput["items"][number];

function Form({ data, item }: { data: GetMyQualificationsOutput; item: Item | null }) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = useState(item?.kind ?? data.kinds[0]?.value ?? "badge");
  const [title, setTitle] = useState(item?.title ?? "");
  const [awardedBy, setAwardedBy] = useState(item?.awardedBy ?? "");
  const [hasGot, setHasGot] = useState(!!item?.gotOn);
  const [got, setGot] = useState(() => (item?.gotOn ? atTime(item.gotOn, null) : new Date()));
  const [hasEnd, setHasEnd] = useState(!!item?.until);
  const [end, setEnd] = useState(() => {
    if (item?.until) return atTime(item.until, null);
    const next = new Date();
    next.setFullYear(next.getFullYear() + 1);
    return next;
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      toast.show({ message: done });
      router.back();
    } catch (error) {
      setProblem(error instanceof ApiError && (error.status === 400 || error.status === 403) ? serverReason(error) : "That wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };
  const save = () => {
    if (title.trim().length < 2) return setProblem("Say what it is called.");
    if (hasGot && storedDay(got) > storedDay(new Date())) return setProblem("The day you got it can't be in the future.");
    if (hasGot && hasEnd && storedDay(end) < storedDay(got)) return setProblem("It can't run out before you got it.");
    void run(
      () => saveMyQualification({ id: item?.id ?? null, kind: kind as SaveMyQualificationInput["kind"], title: title.trim(), awardedBy: awardedBy.trim() || null, gotOn: hasGot ? storedDay(got) : null, until: hasEnd ? storedDay(end) : null }),
      item ? "Changed" : "Added",
    );
  };

  return (
    <>
      <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">{data.hint}</Text>
      <View className="mt-group min-h-[48px] flex-row items-center justify-between gap-item" style={{ zIndex: 3 }}>
        <Text className="text-[17px] leading-[22px] text-foreground">What is it?</Text>
        <MenuButton label={data.kinds.find((entry) => entry.value === kind)?.label ?? "Choose"} actions={data.kinds.map((entry) => ({ label: entry.label, onPress: () => setKind(entry.value) }))} />
      </View>
      <View className="mt-item">
        <Field label="Name" hint="As it is written on your certificate." value={title} maxLength={120} onChangeText={setTitle} />
      </View>
      <View className="mt-item">
        <Field label="Who gave it (optional)" hint="Such as an association, college or training company." value={awardedBy} maxLength={120} onChangeText={setAwardedBy} />
      </View>
      <View className="mt-item">
        <Toggle label="Add the day you got it" value={hasGot} onChange={setHasGot} />
        {hasGot ? <DateField label="Day you got it" value={got} onChange={setGot} /> : null}
      </View>
      <View className="mt-item">
        <Toggle label="It runs out" value={hasEnd} onChange={setHasEnd} />
        {hasEnd ? <DateField label="Day it runs out" value={end} onChange={setEnd} /> : null}
      </View>
      <Problem>{problem}</Problem>
      <Button className="mt-group min-h-[52px]" disabled={busy} onPress={save}>
        {busy ? "Saving…" : item ? "Save changes" : "Add"}
      </Button>
      {item ? (
        <Button variant={sure ? "tinted" : "ghost"} className="mt-stack min-h-[48px]" disabled={busy} onPress={() => (sure ? void run(() => removeMyQualification({ id: item.id }), "Removed") : setSure(true))}>
          {sure ? "Yes, remove it" : "Remove"}
        </Button>
      ) : null}
    </>
  );
}

/** Add one of your own qualifications, or change or remove one. */
export default function QualificationScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [data, setData] = useState<GetMyQualificationsOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);
  const load = useCallback(async () => {
    setFailed(null);
    try {
      setData(await getMyQualifications());
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const item = data?.items.find((entry) => entry.id === id) ?? null;
  return (
    <FormScreen title={id ? "CHANGE THIS" : "ADD A QUALIFICATION"}>
      {data ? (
        id && !item ? <Text className="mt-group text-[17px] leading-[24px] text-muted-foreground">This isn't on your list any more.</Text> : <Form data={data} item={item} />
      ) : (
        <View className="-mx-margin mt-group">{failed ? <LoadFailed what="your qualifications" unavailable={failed === "unavailable"} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}</View>
      )}
    </FormScreen>
  );
}
