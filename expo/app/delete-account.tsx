import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { useClub } from "@/lib/club";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const GOES = ["Your sign-in and profile", "Your place in your teams and clubs", "Your links to players", "Your own replies as staff, and notifications to this phone"];

export default function DeleteAccountScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { me, deleteAccount } = useClub();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setProblem(null);
    // On success the account is gone and the app returns to the sign-in screen by itself.
    const deleted = await deleteAccount();
    if (!deleted) {
      setProblem("Couldn't delete your account. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
        DELETE YOUR ACCOUNT?
      </Text>
      {me?.email ? <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">{me.email}</Text> : null}

      <Text accessibilityRole="header" className="mt-group font-display text-[22px] leading-[28px] text-foreground">
        THIS REMOVES
      </Text>
      {GOES.map((line) => (
        <Text key={line} className="mt-stack text-[17px] leading-[22px] text-foreground">
          {line}
        </Text>
      ))}

      <Text accessibilityRole="header" className="mt-group font-display text-[22px] leading-[28px] text-foreground">
        THIS STAYS WITH THE CLUB
      </Text>
      <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
        Players, events, match records and the replies saved for a player. They no longer name you. To have a player's record removed, ask the
        staff of their team.
      </Text>
      <Text className="mt-inset text-[17px] leading-[24px] text-foreground">This can't be undone.</Text>

      {problem ? (
        <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-destructive">
          {problem}
        </Text>
      ) : null}

      <View className="mt-group gap-stack">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void confirm()}
          className="min-h-[52px] items-center justify-center rounded-control bg-destructive px-4 py-3 active:bg-destructive/90"
        >
          <Text className="text-[17px] font-semibold text-destructive-foreground">{busy ? "Deleting…" : "Delete my account"}</Text>
        </Pressable>
        <Button variant="tinted" className="min-h-[52px]" disabled={busy} onPress={() => router.back()}>
          Keep my account
        </Button>
      </View>
    </ScrollView>
  );
}
