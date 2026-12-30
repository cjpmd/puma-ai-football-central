import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  accountProblems,
  MIN_PASSWORD,
  refusedSignUp,
  type AccountProblems,
} from "@/lib/account";
import { logger } from "@/lib/logger";
import { Link } from "@/lib/router-compat";
import { NEXT, type Way } from "@/lib/starting";
import { sanitizeText } from "@/utils/inputValidation";
import { AuthField, PasswordField } from "./AuthField";
import { FrameTitle } from "./AuthFrame";

const RESEND_AFTER = 60;
const siteUrl = () => `${window.location.origin}/`;

/** Waiting for the person to open the email we sent. What they typed is kept, so confirming is the last step. */
function CheckEmail({
  email,
  password,
  back,
  onChange,
  onSignedIn,
}: {
  email: string;
  password: string;
  back: string;
  onChange: () => void;
  onSignedIn: () => void;
}) {
  const [wait, setWait] = useState(RESEND_AFTER);
  const [busy, setBusy] = useState<"opening" | "sending" | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    good: boolean;
  } | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const open = async () => {
    setBusy("opening");
    setMessage(null);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setBusy(null);
    if (!error) return onSignedIn();
    setMessage({
      good: false,
      text: error.message.toLowerCase().includes("not confirmed")
        ? "Not confirmed yet. Open the link in the email, then try again."
        : "Couldn't sign in. Check your connection and try again.",
    });
  };

  const resend = async () => {
    setBusy("sending");
    setMessage(null);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: back },
    });
    setBusy(null);
    if (error)
      return setMessage({
        good: false,
        text: "Couldn't send it. Wait a minute, then try again.",
      });
    setMessage({
      good: true,
      text: "Sent again. It can take a minute to arrive.",
    });
    setWait(RESEND_AFTER);
  };

  return (
    <div>
      <FrameTitle title="Check your email">
        We sent a link to{" "}
        <strong className="break-all text-foreground">{email}</strong>. Open it
        to finish creating your account.
      </FrameTitle>
      <Button
        className="h-12 w-full text-base"
        disabled={busy !== null}
        onClick={() => void open()}
      >
        {busy === "opening" ? "Checking…" : "I've confirmed my email"}
      </Button>
      <p
        role="status"
        className={
          message
            ? `mt-3 text-sm ${message.good ? "text-green-400" : "text-red-400"}`
            : "sr-only"
        }
      >
        {message?.text}
      </p>
      <p className="mb-2 mt-8 text-sm text-muted-foreground">
        Nothing there? Look in your junk folder first.
      </p>
      <Button
        variant="outline"
        className="h-12 w-full text-base"
        disabled={busy !== null || wait > 0}
        onClick={() => void resend()}
      >
        {busy === "sending"
          ? "Sending…"
          : wait > 0
            ? `Send it again in ${wait}s`
            : "Send it again"}
      </Button>
      <Button
        variant="link"
        className="mt-2 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
        disabled={busy !== null}
        onClick={onChange}
      >
        Use a different email
      </Button>
    </div>
  );
}

interface SignUpFormProps {
  email: string;
  onEmail: (email: string) => void;
  onSignedIn: () => void;
  onSignIn: () => void;
  /** An invitation's: it only works for the address it was sent to. */
  fixedEmail?: boolean;
  name?: string;
  /** Where the link in the confirmation email comes back to. */
  back?: string;
  /** What they pressed to get here. Kept with the account, because the email may be opened on another device. */
  start?: Way | null;
  /** Other ways in, under the form; gone once the account is made. */
  children?: ReactNode;
}

/** A new account: a name, an email and a password. Joining or starting a team comes after, once signed in. */
export function SignUpForm({
  email,
  onEmail,
  onSignedIn,
  onSignIn,
  fixedEmail = false,
  name: known = "",
  back,
  start = null,
  children,
}: SignUpFormProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(known);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<
    AccountProblems & { form?: string; taken?: boolean }
  >({});
  const [confirming, setConfirming] = useState<string | null>(null);

  // A message goes as soon as its box is being put right.
  const edit =
    (box: keyof AccountProblems, set: (text: string) => void) =>
    (text: string) => {
      set(text);
      setProblems(
        ({ [box]: _fixed, form: _form, taken: _taken, ...rest }) => rest,
      );
    };

  const refuse = (
    found: AccountProblems & { form?: string; taken?: boolean },
  ) => {
    setProblems(found);
    (found.name
      ? nameRef
      : found.email
        ? emailRef
        : found.password
          ? passwordRef
          : null
    )?.current?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const fullName = sanitizeText(name).trim();
    const found = accountProblems({ name: fullName, email, password });
    if (Object.keys(found).length > 0) return refuse(found);
    const address = email.trim().toLowerCase();
    setBusy(true);
    setProblems({});
    try {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: {
          data: { name: fullName, full_name: fullName, ...(start ? { start } : {}) },
          emailRedirectTo: back ?? siteUrl(),
        },
      });
      if (error) throw error;
      if (data.session) onSignedIn();
      // An address that already has an account comes back as a user with no sign-in method.
      else if (data.user && (data.user.identities ?? []).length === 0)
        refuse({ taken: true, email: "That email already has an account." });
      else setConfirming(address);
    } catch (error) {
      logger.error("Sign-up refused:", error);
      refuse(refusedSignUp(error));
    } finally {
      setBusy(false);
    }
  };

  if (confirming)
    return (
      <CheckEmail
        email={confirming}
        password={password}
        back={back ?? siteUrl()}
        onChange={() => setConfirming(null)}
        onSignedIn={onSignedIn}
      />
    );

  return (
    <div>
      <FrameTitle title="Create your account">
        {fixedEmail
          ? "Then you're in."
          : start
            ? NEXT[start]
            : "Then join your team, or start a new one."}
      </FrameTitle>
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="space-y-5"
      >
        <AuthField
          ref={nameRef}
          label="Your name"
          value={name}
          onChange={(e) => edit("name", setName)(e.target.value)}
          problem={problems.name}
          autoComplete="name"
          autoCapitalize="words"
          maxLength={100}
        />
        <AuthField
          ref={emailRef}
          label="Email"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => edit("email", onEmail)(e.target.value)}
          problem={problems.email}
          readOnly={fixedEmail}
          hint={fixedEmail ? "The invitation only works with this address." : undefined}
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
        />
        {problems.taken ? (
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full text-base"
            onClick={onSignIn}
          >
            Sign in instead
          </Button>
        ) : null}
        <PasswordField
          ref={passwordRef}
          value={password}
          onChange={(e) => edit("password", setPassword)(e.target.value)}
          hint={
            password.length >= MIN_PASSWORD
              ? "Good length."
              : `At least ${MIN_PASSWORD} characters.`
          }
          problem={problems.password}
          autoComplete="new-password"
        />
        {problems.form ? (
          <p role="alert" className="text-sm text-destructive">
            {problems.form}
          </p>
        ) : null}
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        <Link
          to="/privacy"
          className="underline underline-offset-4 hover:text-foreground"
        >
          How we use your details
        </Link>
      </p>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <button
          type="button"
          onClick={onSignIn}
          className="min-h-11 px-1 font-semibold text-foreground underline underline-offset-4 decoration-white/40"
        >
          Sign in
        </button>
      </p>
      {children}
    </div>
  );
}
