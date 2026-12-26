import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { FormScreen } from "@/components/FormScreen";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { useChildName } from "@/lib/child";
import { useCare, type Care } from "@/lib/academy-care";

/** A screen on one part of a player's care, with loading and failure handled once. */
export function CareScreen({ playerId, title, children }: { playerId: string; title: string; children: (care: Care, reload: () => Promise<void>) => ReactNode }) {
  const { care, failed, reload } = useCare(playerId);
  const who = useChildName(playerId);
  return (
    <FormScreen title={title} who={who}>
      {care ? (
        children(care, reload)
      ) : (
        <View className="mt-group">
          {care === null ? (
            <Text className="text-[17px] leading-[22px] text-muted-foreground">This player isn't in an academy squad.</Text>
          ) : failed ? (
            <LoadFailed what="this" unavailable={failed === "unavailable"} onRetry={() => void reload()} />
          ) : (
            <ListSkeleton hero={false} />
          )}
        </View>
      )}
    </FormScreen>
  );
}

/** One answer out of a row of numbers or short words. */
export function Picks<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; says?: string }[]; value: T | null; onChange: (value: T) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row flex-wrap gap-stack">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.says ?? option.label}
            accessibilityState={{ checked: on }}
            aria-checked={on}
            onPress={() => onChange(option.value)}
            className={`min-h-[48px] min-w-[48px] grow items-center justify-center rounded-control px-item ${on ? "bg-primary" : "bg-card active:bg-secondary"}`}
          >
            <Text className={`text-[17px] font-semibold leading-[22px] ${on ? "text-primary-foreground" : "text-foreground"}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
