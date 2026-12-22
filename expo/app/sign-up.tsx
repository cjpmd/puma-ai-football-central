import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { supabase } from "@/integrations/supabase/client";
import { getAppLinks } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space, useThemeColors } from "@/lib/theme";

const MIN_PASSWORD = 8;

function signUpProblem(error: unknown): string {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("already registered") || message.includes("already been registered")) return "That email already has an account. Sign in instead.";
  if (message.includes("password")) return "Choose a stronger password: at least 8 characters, not a common one.";
  if (message.includes("valid email") || message.includes("invalid")) return "That email address doesn't look right.";
  if (message.includes("rate") || message.includes("seconds")) return "Too many tries. Wait a minute, then try again.";
  return "Couldn't create the account. Check your connection and try again.";
}

export default function SignUpScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState<string | null>(null);

  const submit = async () => {
    const fullName = name.trim();
    const address = email.trim().toLowerCase();
    if (!fullName) return setProblem("Enter your name.");
    if (!address.includes("@")) return setProblem("Enter your email address.");
    if (password.length < MIN_PASSWORD) return setProblem(`Use a password of at least ${MIN_PASSWORD} characters.`);
    setBusy(true);
    setProblem(null);
    try {
      // The confirmation email's link opens the website; without it the link falls back to the site's default.
      const links = await getAppLinks().catch(() => null);
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: { data: { name: fullName, full_name: fullName }, ...(links ? { emailRedirectTo: links.siteUrl } : {}) },
      });
      if (error) throw error;
      // An address that already has an account comes back as a user with no sign-in method.
      if (!data.session && data.user && (data.user.identities ?? []).length === 0) {
        setProblem("That email already has an account. Sign in instead.");
      } else if (!data.session) {
        // Signed in only once the address is confirmed.
        setConfirmSent(address);
      }
      // With a session the app opens by itself.
    } catch (error) {
      setProblem(signUpProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        {confirmSent ? (
          <View>
            <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
              CHECK YOUR EMAIL
            </Text>
            <Text accessibilityLiveRegion="polite" className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
              We sent a link to {confirmSent}. Open it to confirm your address, then sign in here.
            </Text>
            <Button className="mt-group min-h-[52px]" onPress={() => router.back()}>
              Back to sign in
            </Button>
          </View>
        ) : (
          <View>
            <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
              CREATE AN ACCOUNT
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
              Next you join your team with the code its staff gave you.
            </Text>

            <View className="mt-group gap-item">
              <Input
                accessibilityLabel="Your name"
                placeholder="Your name"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
                onSubmitEditing={() => emailRef.current?.focus()}
                className="min-h-[52px] text-[17px]"
              />
              <Input
                ref={emailRef}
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
                placeholder="Password, at least 8 characters"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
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

            <View className="mt-inset gap-stack">
              <Button className="min-h-[52px]" disabled={busy} onPress={() => void submit()}>
                {busy ? "Creating…" : "Create account"}
              </Button>
              <Button variant="ghost" onPress={() => router.push("/privacy")}>
                Privacy policy
              </Button>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
