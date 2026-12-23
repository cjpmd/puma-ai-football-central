import { useRouter } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { FormScreen } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { useToast } from "@/components/ui/Toast";
import type { ChangeTripInput } from "@/lib/api.gen";
import { reasonOrSignal } from "@/lib/problem";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";
import type { TripCopy } from "@/lib/trip-words";
import { actOnTrip, useTrip } from "@/lib/trips";

export const small = "text-[15px] leading-[21px] text-muted-foreground";
export const body = "text-[17px] leading-[24px] text-foreground";

/** A line on a card. It is only a button when there is somewhere to go. */
export function Row({ title, detail, trailing, tone, onPress, hint }: { title: string; detail?: string | null; trailing?: string; tone?: "bad"; onPress?: () => void; hint?: string }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      {...(hint ? { accessibilityHint: hint } : {})}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-[52px] flex-row items-center gap-item py-stack active:opacity-60"
    >
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{title}</Text>
        {detail ? <Text className={small}>{detail}</Text> : null}
      </View>
      {trailing ? <Text className={`text-[15px] leading-[20px] ${tone === "bad" ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{trailing}</Text> : null}
      {onPress ? <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={c.mutedForeground} /> : null}
    </Pressable>
  );
}

/** Someone to phone, with one tap. */
export function Call({ what, name, phone }: { what: string; name: string | null; phone: string | null }) {
  const c = useThemeColors();
  if (!name && !phone) return null;
  return (
    <Pressable
      accessible
      accessibilityRole={phone ? "button" : undefined}
      accessibilityLabel={`${phone ? "Call " : ""}${name ?? what}, ${what}`}
      disabled={!phone}
      onPress={() => void Linking.openURL(`tel:${(phone ?? "").replace(/[^\d+]/g, "")}`)}
      className="min-h-[52px] flex-row items-center gap-item py-stack active:opacity-60"
    >
      <View className="flex-1">
        <Text className={small}>{what}</Text>
        <Text className={body}>{name ?? phone}</Text>
      </View>
      {phone ? <SymbolView {...symbolProps("phone.fill" satisfies SFSymbol)} size={20} tintColor={c.primary} /> : null}
    </Pressable>
  );
}

export function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const c = useThemeColors();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(!on)} className="min-h-[52px] flex-row items-center gap-item active:opacity-60">
      <SymbolView {...symbolProps(on ? "checkmark.circle.fill" : "circle")} size={26} tintColor={on ? c.success : c.mutedForeground} />
      <Text className={`flex-1 ${body}`}>{label}</Text>
    </Pressable>
  );
}

/** Loads the trip for a form, from the copy on the phone when there is no signal. */
export function WithTrip({ id, title, children }: { id: string; title: string; children: (copy: TripCopy) => ReactNode }) {
  const { data, failed, reload } = useTrip(id);
  if (data) return children(data.copy);
  return (
    <FormScreen title={title}>
      <View className="mt-group">{failed ? <LoadFailed what="this trip" unavailable={failed === "unavailable"} onRetry={() => void reload()} /> : <ListSkeleton hero={false} />}</View>
    </FormScreen>
  );
}

/** Saves one thing and goes back, or says what went wrong and keeps what was typed. */
export function useTripSave(id: string) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async (act: ChangeTripInput["act"], done: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await actOnTrip(id, act);
      toast.show({ message: done });
      // A shared plan that has changed asks, back on the trip, whether to tell families.
      const tells = act.kind === "change" && (act.change.kind === "plan" || act.change.kind === "item" || act.change.kind === "removeItem");
      router.dismissTo({ pathname: "/trip/[id]", params: { id, ...(tells ? { changed: String(Date.now()) } : {}) } });
    } catch (error) {
      setProblem(`Not saved. ${reasonOrSignal(error)}.`);
      setBusy(false);
    }
  };
  return { busy, problem, setProblem, save };
}
