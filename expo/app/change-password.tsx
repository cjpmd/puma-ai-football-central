import { useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { supabase } from "@/integrations/supabase/client";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

/** A new password for the signed-in account: at least 8 characters, typed twice. */
export default function ChangePasswordScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const short = password.length > 0 && password.length < 8;
  const differ = again.length > 0 && again !== password;
  const ready = password.length >= 8 && again === password;

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setProblem(/different|same/i.test(error.message) ? "Choose a password you haven't used for this account." : /weak|pwned|characters/i.test(error.message) ? "That password is too easy to guess. Choose a stronger one." : "The password wasn't changed. Check your connection and try again.");
        return;
      }
      toast.show({ message: "Password changed" });
      router.back();
    } catch {
      setProblem("The password wasn't changed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          CHANGE PASSWORD
        </Text>
        <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">NEW PASSWORD</Text>
        <Input accessibilityLabel="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" placeholder="At least 8 characters" />
        {short ? <Text className="mt-inline text-[13px] leading-[16px] text-muted-foreground">{8 - password.length} more to go.</Text> : null}
        <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">TYPE IT AGAIN</Text>
        <Input accessibilityLabel="New password again" value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" />
        {differ ? <Text className="mt-inline text-[13px] leading-[16px] text-destructive">The two don't match yet.</Text> : null}
        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        <Button className="mt-group min-h-[52px]" disabled={busy || !ready} accessibilityState={{ disabled: busy || !ready }} onPress={() => void save()}>
          {busy ? "Changing…" : "Change password"}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
