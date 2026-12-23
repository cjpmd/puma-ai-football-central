import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/Button";
import { Field, PasswordField } from "@/components/ui/Field";
import { supabase } from "@/integrations/supabase/client";
import { accountProblems, type AccountProblems, MIN_PASSWORD, refusedSignUp } from "@/lib/account";
import { getAppLinks } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { signIn } from "@/lib/supabase-auth";
import { space, useThemeColors } from "@/lib/theme";

const RESEND_AFTER = 60;

/** Waiting for the person to open the email we sent. What they typed is kept, so confirming is the last step. */
function CheckEmail({ email, password, onChange }: { email: string; password: string; onChange: () => void }) {
  const [wait, setWait] = useState(RESEND_AFTER);
  const [busy, setBusy] = useState<"opening" | "sending" | null>(null);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const open = async () => {
    setBusy("opening");
    setMessage(null);
    try {
      await signIn(email, password);
      // Signed in: the app opens by itself.
    } catch (error) {
      const text = error instanceof Error && error.message.toLowerCase().includes("not confirmed") ? "Not confirmed yet. Open the link in the email, then try again." : "Couldn't sign in. Check your connection and try again.";
      setMessage({ text, good: false });
    } finally {
      setBusy(null);
    }
  };

  const resend = async () => {
    setBusy("sending");
    setMessage(null);
    try {
      const links = await getAppLinks().catch(() => null);
      const { error } = await supabase.auth.resend({ type: "signup", email, ...(links ? { options: { emailRedirectTo: links.siteUrl } } : {}) });
      if (error) throw error;
      setMessage({ text: "Sent again. It can take a minute to arrive.", good: true });
      setWait(RESEND_AFTER);
    } catch {
      setMessage({ text: "Couldn't send it. Wait a minute, then try again.", good: false });
    } finally {
      setBusy(null);
    }
  };

  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
        CHECK YOUR EMAIL
      </Text>
      <Text accessibilityLiveRegion="polite" className="mt-stack text-[17px] leading-[24px] text-muted-foreground">
        We sent a link to <Text className="font-semibold text-foreground">{email}</Text>. Open it, then come back here.
      </Text>
      <Button className="mt-group min-h-[52px]" disabled={busy !== null} onPress={() => void open()}>
        {busy === "opening" ? "Checking…" : "I've confirmed my email"}
      </Button>
      {message ? (
        <Text accessibilityLiveRegion="polite" className={`mt-item text-[15px] leading-[20px] ${message.good ? "text-success" : "text-destructive"}`}>
          {message.text}
        </Text>
      ) : null}
      <Text className="mt-group text-[15px] leading-[20px] text-muted-foreground">Nothing there? Look in your junk folder first.</Text>
      <View className="mt-stack gap-stack">
        <Button variant="tinted" className="min-h-[52px]" disabled={busy !== null || wait > 0} onPress={() => void resend()}>
          {busy === "sending" ? "Sending…" : wait > 0 ? `Send it again in ${wait}s` : "Send it again"}
        </Button>
        <Button variant="ghost" disabled={busy !== null} onPress={onChange}>
          Use a different email
        </Button>
      </View>
    </View>
  );
}

export default function SignUpScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const c = useThemeColors();
  const typed = useLocalSearchParams<{ email?: string }>();
  const nameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(typed.email ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<AccountProblems & { form?: string; taken?: boolean }>({});
  const [confirming, setConfirming] = useState<string | null>(null);

  // A message goes as soon as its box is being put right.
  const edit = (box: keyof AccountProblems, set: (text: string) => void) => (text: string) => {
    set(text);
    setProblems(({ [box]: _fixed, form: _form, taken: _taken, ...rest }) => rest);
  };

  const refuse = (found: AccountProblems & { form?: string; taken?: boolean }) => {
    setProblems(found);
    (found.name ? nameRef : found.email ? emailRef : found.password ? passwordRef : null)?.current?.focus();
  };

  const submit = async () => {
    const found = accountProblems({ name, email, password });
    if (Object.keys(found).length > 0) return refuse(found);
    const fullName = name.trim();
    const address = email.trim().toLowerCase();
    setBusy(true);
    setProblems({});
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
      if (!data.session && data.user && (data.user.identities ?? []).length === 0) refuse({ taken: true, email: "That email already has an account." });
      else if (!data.session) setConfirming(address);
      // With a session the app opens by itself.
    } catch (error) {
      refuse(refusedSignUp(error));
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
        {confirming ? (
          <CheckEmail email={confirming} password={password} onChange={() => setConfirming(null)} />
        ) : (
          <View>
            <Text accessibilityRole="header" className="font-display text-[44px] leading-[50px] text-foreground">
              CREATE ACCOUNT
            </Text>
            <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">Then join your team, or start a new one.</Text>

            <View className="mt-group gap-inset">
              <Field
                ref={nameRef}
                label="Your name"
                value={name}
                onChangeText={edit("name", setName)}
                problem={problems.name}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                maxLength={100}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => emailRef.current?.focus()}
              />
              <Field
                ref={emailRef}
                label="Email"
                value={email}
                onChangeText={edit("email", setEmail)}
                problem={problems.email}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                textContentType="username"
                maxLength={254}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />
              {problems.taken ? (
                <Button variant="tinted" onPress={() => router.replace({ pathname: "/sign-in", params: { email: email.trim() } })}>
                  Sign in instead
                </Button>
              ) : null}
              <PasswordField
                ref={passwordRef}
                value={password}
                onChangeText={edit("password", setPassword)}
                hint={password.length >= MIN_PASSWORD ? "Good length." : `At least ${MIN_PASSWORD} characters.`}
                problem={problems.password}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="go"
                onSubmitEditing={() => void submit()}
              />
            </View>

            {problems.form ? (
              <Text accessibilityLiveRegion="polite" className="mt-item text-[15px] leading-[20px] text-destructive">
                {problems.form}
              </Text>
            ) : null}

            <View className="mt-group gap-stack">
              <Button className="min-h-[52px]" disabled={busy} onPress={() => void submit()}>
                {busy ? "Creating…" : "Create account"}
              </Button>
              <Button variant="ghost" onPress={() => router.push("/privacy")}>
                How we use your details
              </Button>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
