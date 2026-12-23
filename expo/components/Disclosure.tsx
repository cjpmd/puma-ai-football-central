import { SymbolView } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** A line that opens to show what most people don't need: finished sessions, or the details of a form. */
export function Disclosure({ label, detail, children }: { label: string; detail?: string; children: ReactNode }) {
  const c = useThemeColors();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen((was) => !was)} className="min-h-[52px] flex-row items-center gap-item active:opacity-60">
        <View className="flex-1">
          <Text className="text-[17px] leading-[22px] text-foreground">{label}</Text>
          {detail && !open ? <Text className="text-[13px] leading-[18px] text-muted-foreground">{detail}</Text> : null}
        </View>
        <SymbolView {...symbolProps(open ? "chevron.up" : "chevron.down")} size={16} tintColor={c.mutedForeground} />
      </Pressable>
      {open ? <View className="pb-item">{children}</View> : null}
    </View>
  );
}
