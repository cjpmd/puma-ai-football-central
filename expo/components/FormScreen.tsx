import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

/** A titled screen that scrolls and keeps what's being typed above the keyboard. */
export function FormScreen({ title, who, children }: { title: string; /** The child it is about, so that nothing is filled in for a brother or sister by mistake. */ who?: string | null; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        {who ? <Text className="text-[17px] font-semibold leading-[22px] text-primary">{who}</Text> : null}
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          {title}
        </Text>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
      {children}
    </Text>
  );
}

export function Problem({ children }: { children: string | null }) {
  return children ? (
    <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
      {children}
    </Text>
  ) : null;
}
