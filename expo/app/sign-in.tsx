import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { DisplayText } from "@/components/ui/DisplayText";
import { Input } from "@/components/ui/Input";
import { supabase } from "@/integrations/supabase/client";
import { getAppLinks } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { signIn } from "@/lib/supabase-auth";
import { fonts, space, useThemeColors } from "@/lib/theme";

function signInProblem(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("invalid login")) return "That email and password don't match an account.";
  if (message.includes("not confirmed")) return "Confirm your email first, using the link sent when you signed up.";
  return "Couldn't sign in. Check your connection and try again.";
}

export default function SignInScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"signing-in" | "sending" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async () => {
    const address = email.trim();
    if (!address || !password) {
      setProblem("Enter your email and password.");
      return;
    }
    setBusy("signing-in");
    setProblem(null);
    setNotice(null);
    try {
      await signIn(address, password);
    } catch (error) {
      setProblem(signInProblem(error));
    } finally {
      setBusy(null);
    }
  };

  const forgot = async () => {
    const address = email.trim();
    if (!address) {
      setProblem("Enter your email above, then tap Forgot password.");
      return;
    }
    setBusy("sending");
    setProblem(null);
    setNotice(null);
    try {
      const { resetPasswordUrl } = await getAppLinks();
      const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: resetPasswordUrl });
      if (error) throw error;
      setNotice(`If ${address} has an account, a link to set a new password is on its way.`);
    } catch {
      setProblem("Couldn't send the link. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          readable,
          { flexGrow: 1, justifyContent: "center", paddingTop: insets.top + space.group, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin },
        ]}
      >
        <View accessible accessibilityRole="header" accessibilityLabel="Origin Sports">
          <DisplayText size={84} fit weight="400" family={fonts.display} letterSpacing={-1} style={{ color: c.foreground, lineHeight: 96 }}>
            ORIGIN SPORTS
          </DisplayText>
        </View>
        <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">Sign in with your Origin Sports account.</Text>

        <View className="mt-group gap-item">
          <Input
            accessibilityLabel="Email"
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            className="min-h-[52px] text-[17px]"
          />
          <Input
            ref={passwordRef}
            accessibilityLabel="Password"
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
            className="min-h-[52px] text-[17px]"
          />
        </View>

        {problem ? (
          <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-destructive">
            {problem}
          </Text>
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-success">
            {notice}
          </Text>
        ) : null}

        <View className="mt-inset gap-stack">
          <Button className="min-h-[52px]" disabled={busy !== null} onPress={() => void submit()}>
            {busy === "signing-in" ? "Signing in…" : "Sign in"}
          </Button>
          <Button variant="ghost" disabled={busy !== null} onPress={() => void forgot()}>
            {busy === "sending" ? "Sending…" : "Forgot password?"}
          </Button>
        </View>

        <View className="mt-group gap-stack">
          <Text className="text-center text-[15px] leading-[20px] text-muted-foreground">New to Origin Sports?</Text>
          <Button variant="tinted" className="min-h-[52px]" disabled={busy !== null} onPress={() => router.push("/sign-up")}>
            Create an account
          </Button>
          <Button variant="ghost" onPress={() => router.push("/privacy")}>
            Privacy policy
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
