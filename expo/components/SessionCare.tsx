import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";

import { Disclosure } from "@/components/Disclosure";
import { SegmentedControl, Stepper, Toggle } from "@/components/native";
import { useToast } from "@/components/ui/Toast";
import { getSessionCare, saveSessionCare, type GetSessionCareOutput } from "@/lib/api.gen";
import { reasonOrSignal } from "@/lib/problem";

type Care = GetSessionCareOutput;
type WarmUp = "none" | "kids" | "plus" | "own";
const names: Record<string, string> = { kids: "11+ Kids", plus: "11+", own: "Our own" };
const small = "text-[15px] leading-[21px] text-muted-foreground";

/** A session's warm-up and heading practice. Each change is saved as it is made, apart from the plan below it. */
export function SessionCare({ eventId }: { eventId: string }) {
  const toast = useToast();
  const [care, setCare] = useState<Care | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  useEffect(() => {
    let live = true;
    getSessionCare({ eventId })
      .then((found) => {
        if (live) setCare(found);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [eventId]);

  if (failed) return <Text className={`mt-item ${small}`}>The warm-up and heading practice couldn't be loaded.</Text>;
  if (!care) return null;
  if (!care.canEdit) {
    const said = [care.warmUp ? `Warm-up: ${names[care.warmUp] ?? "Our own"}` : null, care.headers ? `Heading practice: up to ${care.headers} each` : null].filter(Boolean);
    return said.length ? <Text className={`mt-stack ${small}`}>{said.join(". ")}</Text> : null;
  }
  const change = async (next: Partial<Pick<Care, "headers" | "warmUp" | "warmUpDone">>) => {
    const mine = ++latest.current;
    const wanted = { ...care, ...next };
    setCare(wanted);
    try {
      const saved = await saveSessionCare({ eventId, headers: wanted.headers, warmUp: wanted.warmUp === "kids" || wanted.warmUp === "plus" || wanted.warmUp === "own" ? wanted.warmUp : null, warmUpDone: wanted.warmUp !== null && wanted.warmUpDone });
      if (mine === latest.current) setCare(saved);
    } catch (error) {
      if (mine === latest.current) setCare(care);
      toast.show({ message: `Not saved. ${reasonOrSignal(error)}.` });
    }
  };
  const warmUp: WarmUp = care.warmUp === "kids" || care.warmUp === "plus" || care.warmUp === "own" ? care.warmUp : "none";
  return (
    <View className="mt-item rounded-card bg-card px-inset py-stack">
      <Disclosure label="Warm-up" detail={care.warmUp ? `${names[care.warmUp] ?? "Our own"}${care.warmUpDone ? ", done" : ""}` : "Not chosen"}>
        <SegmentedControl
          options={[{ label: "None", value: "none" }, { label: "11+ Kids", value: "kids" }, { label: "11+", value: "plus" }, { label: "Our own", value: "own" }]}
          value={warmUp}
          onChange={(value) => void change(value === "none" ? { warmUp: null, warmUpDone: false } : { warmUp: value })}
        />
        {care.warmUp ? (
          <View className="mt-stack">
            <Toggle label="Done" value={care.warmUpDone} onChange={(done) => void change({ warmUpDone: done })} />
          </View>
        ) : null}
        <Text className={`mt-stack ${small}`}>{`${care.warmUpWords} Studies found fewer injuries in teams that did them, and more so the more often they were done. Follow FIFA's own manual.`}</Text>
        {care.warmUps.of > 0 ? <Text className={`mt-stack ${small}`}>{`Done at ${care.warmUps.done} of ${care.warmUps.of} recent sessions.`}</Text> : null}
      </Disclosure>
      <Disclosure label="Heading practice" detail={care.headers ? `Up to ${care.headers} each` : "None"}>
        <Toggle label="Heading practice in this session" value={care.headers !== null} onChange={(on) => void change({ headers: on ? care.suggested || 5 : null })} />
        {care.headers !== null ? <Stepper label="Headers for each player" value={care.headers} min={1} max={50} onChange={(headers) => void change({ headers })} /> : null}
        {care.limitWords ? <Text className={`mt-stack ${small}`}>{`${care.limitFrom}: ${care.limitWords}`}</Text> : null}
      </Disclosure>
      {care.advice.map((line) => (
        <Text key={line} accessibilityLiveRegion="polite" className="mb-stack text-[15px] font-semibold leading-[21px] text-destructive">
          {line}
        </Text>
      ))}
      {care.headers !== null && care.already.length > 0 ? (
        <Text className="mb-stack text-[15px] font-semibold leading-[21px] text-destructive">{`${care.already.join(", ")}: already heading with another team this ${care.every === "month" ? "month" : "week"}. Leave them out of it.`}</Text>
      ) : null}
    </View>
  );
}
