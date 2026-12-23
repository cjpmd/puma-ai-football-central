import { useEffect, useState, type FormEvent } from "react";
import { AuthField, PasswordField } from "@/components/auth/AuthField";
import { AuthFrame, FrameTitle } from "@/components/auth/AuthFrame";
import { EnhancedSignupModal } from "@/components/auth/EnhancedSignupModal";
import { SignUpForm } from "@/components/auth/SignUpForm";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useSearchParams } from "@/lib/router-compat";

type View = "sign-in" | "sign-up" | "forgot";

const signInProblem = (message: string): string => {
  const said = message.toLowerCase();
  if (said.includes("invalid login"))
    return "That email and password don't match an account.";
  if (said.includes("not confirmed"))
    return "Confirm your email first, using the link we sent when you signed up.";
  if (said.includes("rate") || said.includes("seconds"))
    return "Too many tries. Wait a minute, then try again.";
  return "Couldn't sign in. Check your connection and try again.";
};

/** Signing in, creating an account and asking for a new password: one page at every screen size. The email typed follows along. */
export default function Auth() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const invitationCode = searchParams.get("invitation");
  const [view, setView] = useState<View>(
    searchParams.get("view") === "sign-up" ? "sign-up" : "sign-in",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  // Signed in here, on arriving, or by the link in the confirmation email. The dashboard sends newcomers on to get started.
  useEffect(() => {
    if (!loading && user && !invitationCode)
      navigate("/dashboard", { replace: true });
  }, [user, loading, navigate, invitationCode]);

  const show = (next: View) => {
    setView(next);
    setProblem(null);
    setSentTo(null);
  };

  if (invitationCode) {
    return (
      <AuthFrame>
        <EnhancedSignupModal
          isOpen
          onClose={() => navigate("/auth", { replace: true })}
          initialInvitationCode={invitationCode}
        />
      </AuthFrame>
    );
  }
  if (loading || user)
    return (
      <div className="min-h-dvh ios-wallpaper-twilight" aria-busy="true" />
    );

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password)
      return setProblem("Enter your email and password.");
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (error) setProblem(signInProblem(error.message));
  };

  const sendReset = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (!address) return setProblem("Enter your email address.");
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error)
      setProblem("Couldn't send the link. Wait a minute, then try again.");
    else setSentTo(address);
  };

  if (view === "sign-up") {
    return (
      <AuthFrame>
        <SignUpForm
          email={email}
          onEmail={setEmail}
          onSignedIn={() => navigate("/dashboard", { replace: true })}
          onSignIn={() => show("sign-in")}
        >
          <p className="mt-2 text-center text-sm text-muted-foreground">
            <button
              type="button"
              onClick={() => setInviting(true)}
              className="min-h-11 px-1 underline underline-offset-4 hover:text-foreground"
            >
              I have an invitation code from an email
            </button>
          </p>
        </SignUpForm>
        <EnhancedSignupModal
          isOpen={inviting}
          onClose={() => setInviting(false)}
        />
      </AuthFrame>
    );
  }

  if (view === "forgot") {
    return (
      <AuthFrame>
        <FrameTitle title="Set a new password">
          {sentTo
            ? `If ${sentTo} has an account, a link to set a new password is on its way.`
            : "We'll email you a link."}
        </FrameTitle>
        {sentTo ? null : (
          <form
            noValidate
            onSubmit={(event) => void sendReset(event)}
            className="space-y-5"
          >
            <AuthField
              label="Email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              problem={problem}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
            />
            <Button
              type="submit"
              className="h-12 w-full text-base"
              disabled={busy}
            >
              {busy ? "Sending…" : "Send the link"}
            </Button>
          </form>
        )}
        <Button
          variant="link"
          className="mt-4 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
          onClick={() => show("sign-in")}
        >
          Back to sign in
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame>
      <FrameTitle title="Sign in">
        Fixtures, line-ups and availability for your team.
      </FrameTitle>
      <form
        noValidate
        onSubmit={(event) => void signIn(event)}
        className="space-y-5"
      >
        <AuthField
          label="Email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
        <PasswordField
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        {problem ? (
          <p role="alert" className="text-sm text-red-400">
            {problem}
          </p>
        ) : null}
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <Button
        variant="link"
        className="mt-2 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
        onClick={() => show("forgot")}
      >
        Forgot password?
      </Button>
      <div className="mt-8 space-y-3 border-t border-white/10 pt-6">
        <p className="text-center text-sm text-muted-foreground">
          New to Origin Sports?
        </p>
        <Button
          variant="outline"
          className="h-12 w-full text-base"
          onClick={() => show("sign-up")}
        >
          Create an account
        </Button>
      </div>
    </AuthFrame>
  );
}
