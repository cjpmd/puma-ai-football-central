import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { useToast } from "@/components/ui/Toast";
import { type Fixture, type Reply, useClub } from "@/lib/club";
import { success, tick } from "@/lib/haptics";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

/** The one question the app is opened for: is this person going? Answered in one tap, stamped, and undone from the toast. */
export function AvailabilityControl({ fixture, reply }: { fixture: Fixture; reply: Reply }) {
  const club = useClub();
  const toast = useToast();
  const c = useThemeColors();
  const [changing, setChanging] = useState(false);
  // An empty name is the person's own reply as staff.
  const self = reply.playerId === null;
  const who = self ? "You" : reply.name;

  const save = (going: boolean | null) => {
    void club.reply(fixture.id, reply.key, going).then((saved) => {
      if (!saved) toast.show({ message: "That reply wasn't saved. Check your connection and try again." });
    });
  };

  const answer = (going: boolean) => {
    const before = reply.going;
    setChanging(false);
    if (going) success();
    else tick();
    save(going);
    toast.show({
      message: `${who} marked as ${going ? "going" : "not going"}`,
      action: { label: "Undo", onPress: () => save(before) },
    });
  };

  if (reply.going !== null && !changing) {
    const going = reply.going;
    const stamp = going ? (self ? "YOU'RE GOING" : `${reply.name.toUpperCase()} IS GOING`) : `${who.toUpperCase()} CAN'T MAKE IT`;
    return (
      <Animated.View key={String(going)} entering={FadeInDown.springify().dampingRatio(1).duration(240)}>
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
            {stamp}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={self ? "Change your reply" : `Change ${reply.name}'s reply`}
            onPress={() => {
              tick();
              setChanging(true);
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
      <Text className="text-[17px] font-semibold text-foreground">{self ? "Are you going?" : `Is ${reply.name} going?`}</Text>
      <View className="flex-row gap-item">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={self ? "Going" : `${reply.name} is going`}
          onPress={() => answer(true)}
          className="min-h-[56px] flex-1 items-center justify-center rounded-control bg-primary active:bg-primary/85"
        >
          <Text className="font-display text-[22px] leading-[28px] text-primary-foreground">GOING</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={self ? "Can't make it" : `${reply.name} can't make it`}
          onPress={() => answer(false)}
          className="min-h-[56px] flex-1 items-center justify-center rounded-control bg-secondary active:bg-border"
          style={{ borderWidth: 1, borderColor: c.border }}
        >
          <Text className="font-display text-[22px] leading-[28px] text-foreground">CAN'T MAKE IT</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Every reply the person owes for a fixture: one per linked player in the team, and their own when staff. */
export function AvailabilityControls({ fixture }: { fixture: Fixture }) {
  if (fixture.replies.length === 0) return null;
  return (
    <View className="mt-group gap-inset">
      {fixture.replies.map((reply) => (
        <AvailabilityControl key={reply.key} fixture={fixture} reply={reply} />
      ))}
    </View>
  );
}
