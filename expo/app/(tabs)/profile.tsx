import { Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { initials } from "@/lib/format";
import { readable } from "@/lib/layout";
import { me, team } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { space, useThemeColors } from "@/lib/theme";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  const c = useThemeColors();
  const toast = useToast();
  const { example, setExample } = useStore();
  const top = (Platform.OS === "ios" ? 0 : insets.top) + space.inset;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: top, paddingBottom: clearance + space.group, paddingHorizontal: space.margin }]}
    >
      {example ? (
        <>
          <View className="flex-row items-center gap-inset">
            <View
              accessible={false}
              className="h-[72px] w-[72px] items-center justify-center rounded-full bg-card"
              style={{ borderWidth: 1, borderColor: c.border }}
            >
              <Text className="font-display text-[28px] leading-[34px] text-primary">{initials(me.name)}</Text>
            </View>
            <View className="flex-1">
              <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
                {me.name.toUpperCase()}
              </Text>
              <Text className="text-[15px] leading-[20px] text-muted-foreground">
                {me.role} of {me.child}, number 7
              </Text>
            </View>
          </View>

          <Text accessibilityRole="header" className="mb-stack mt-pause font-display text-[22px] leading-[28px] text-foreground">
            TEAMS
          </Text>
          <View className="min-h-[52px] flex-row items-center gap-item">
            <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{team.name}</Text>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">{me.role}</Text>
          </View>

          <View className="mt-pause gap-item">
            <Text className="text-[15px] leading-[20px] text-muted-foreground">This is an example team.</Text>
            <Button
              variant="tinted"
              onPress={() => {
                setExample(false);
                toast.show({ message: "Example team removed", action: { label: "Undo", onPress: () => setExample(true) } });
              }}
            >
              Remove the example team
            </Button>
          </View>
        </>
      ) : (
        <View className="gap-item">
          <Text accessibilityRole="header" className="font-display text-[34px] leading-[40px] text-foreground">
            NO TEAM YET
          </Text>
          <Text className="text-[17px] leading-[22px] text-muted-foreground">Your teams and players appear here.</Text>
          <Button className="mt-stack" onPress={() => setExample(true)}>
            Show the example team
          </Button>
        </View>
      )}

      <Text accessibilityLabel="Origin Sports" className="mt-hero text-center font-display text-[22px] leading-[28px] text-muted-foreground" style={{ letterSpacing: 6 }}>
        ORIGIN SPORTS
      </Text>
    </ScrollView>
  );
}
