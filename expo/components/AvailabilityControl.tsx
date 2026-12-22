import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { useToast } from "@/components/ui/Toast";
import { success, tick } from "@/lib/haptics";
import { me, type Fixture, type Reply } from "@/lib/sample";
import { useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** The one question the app is opened for: is the player going? Answered in one tap, stamped, and undone from the toast. */
export function AvailabilityControl({ fixture }: { fixture: Fixture }) {
  const { replies, reply } = useStore();
  const toast = useToast();
  const c = useThemeColors();
  const current = replies[fixture.id];

  const answer = (value: Reply) => {
    const before = current ?? null;
    reply(fixture.id, value);
    if (value === "going") success();
    else tick();
    toast.show({
      message: value === "going" ? `${me.child} marked as going` : `${me.child} marked as not going`,
      action: { label: "Undo", onPress: () => reply(fixture.id, before) },
    });
  };

  if (current) {
    const going = current === "going";
    return (
      <Animated.View key={current} entering={FadeInDown.springify().dampingRatio(1).duration(240)}>
        <View className="min-h-[56px] flex-row items-center gap-item">
        <SymbolView
          {...symbolProps(going ? "checkmark.circle.fill" : "xmark.circle.fill")}
          size={30}
          tintColor={going ? c.success : c.mutedForeground}
        />
        <Text
          accessibilityRole="text"
          className={going ? "flex-1 font-display text-[28px] leading-[34px] text-success" : "flex-1 font-display text-[28px] leading-[34px] text-muted-foreground"}
        >
          {going ? `${me.child.toUpperCase()} IS GOING` : `${me.child.toUpperCase()} CAN'T MAKE IT`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Change ${me.child}'s reply`}
          onPress={() => {
            tick();
            reply(fixture.id, null);
          }}
          className="min-h-[44px] min-w-[44px] items-center justify-center rounded-control px-item active:bg-secondary"
        >
          <Text className="text-[17px] text-primary">Change</Text>
        </Pressable>
        </View>
      </Animated.View>
    );
  }

  return (
    <View className="gap-item">
      <Text className="text-[17px] font-semibold text-foreground">Is {me.child} going?</Text>
      <View className="flex-row gap-item">
        <Pressable
          accessibilityRole="button"
          onPress={() => answer("going")}
          className="min-h-[56px] flex-1 items-center justify-center rounded-control bg-primary active:bg-primary/85"
        >
          <Text className="font-display text-[22px] leading-[28px] text-primary-foreground">GOING</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => answer("out")}
          className="min-h-[56px] flex-1 items-center justify-center rounded-control bg-secondary active:bg-border"
          style={{ borderWidth: 1, borderColor: c.border }}
        >
          <Text className="font-display text-[22px] leading-[28px] text-foreground">CAN'T MAKE IT</Text>
        </Pressable>
      </View>
    </View>
  );
}
