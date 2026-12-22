import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { getPrivacyPolicy, type GetPrivacyPolicyOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { space } from "@/lib/theme";

type Section = GetPrivacyPolicyOutput["sections"][number];

export default function PrivacyScreen() {
  const insets = useSafeAreaInsets();
  const [policy, setPolicy] = useState<GetPrivacyPolicyOutput | null>(null);
  const [failed, setFailed] = useState<"error" | "unavailable" | null>(null);

  const load = useCallback(() => {
    setFailed(null);
    getPrivacyPolicy()
      .then(setPolicy)
      .catch((error: unknown) => setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error"));
  }, []);
  useEffect(load, [load]);

  return (
    <FlatList<Section>
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      data={policy?.sections ?? []}
      keyExtractor={(section) => section.heading}
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group }]}
      ListHeaderComponent={
        <View className="px-margin">
          <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
            PRIVACY POLICY
          </Text>
          {policy ? <Text className="mt-stack text-[15px] leading-[20px] text-muted-foreground">Last updated {policy.updated}</Text> : null}
        </View>
      }
      ListEmptyComponent={
        <View className="mt-group">
          {failed ? <LoadFailed what="the policy" unavailable={failed === "unavailable"} onRetry={load} /> : <ListSkeleton hero={false} />}
        </View>
      }
      renderItem={({ item }) => (
        <View className="mt-group px-margin">
          <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">
            {item.heading.toUpperCase()}
          </Text>
          {item.paragraphs.map((paragraph) => (
            <Text key={paragraph} className="mt-item text-[17px] leading-[24px] text-muted-foreground">
              {paragraph}
            </Text>
          ))}
        </View>
      )}
      ListFooterComponent={
        policy ? (
          <View className="mt-pause px-margin">
            <Button variant="tinted" onPress={() => void WebBrowser.openBrowserAsync(policy.url)}>
              Open on the website
            </Button>
          </View>
        ) : undefined
      }
    />
  );
}
