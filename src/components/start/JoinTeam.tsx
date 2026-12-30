import { useState, type FormEvent } from "react";
import { ChevronRight } from "lucide-react";
import { AuthField } from "@/components/auth/AuthField";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  findCode,
  JoinError,
  joinWithCode,
  tidyCode,
  type FoundCode,
  type Joined,
} from "@/lib/joining";
import { logger } from "@/lib/logger";

const REFUSED = {
  already_staff: "You are already on this team's staff.",
  code_unknown: "That code no longer works. Ask the coach for a new one.",
  code_expired: "That code has expired. Ask the coach for a new one.",
  other_team: "That code is for a player in a different team.",
} as const;

const Heading = ({ children }: { children: string }) => (
  <h1 className="text-3xl font-bold tracking-tight text-foreground">
    {children}
  </h1>
);

/**
 * Joining a team. One box takes any code: a parent's or player's own code says who they are, so there is only a name to check;
 * the team's code is for its staff, and anyone else who typed it is told which code they need.
 */
export function JoinTeam({ onJoined }: { onJoined: (joined: Joined) => void }) {
  const [code, setCode] = useState("");
  const [found, setFound] = useState<FoundCode | null>(null);
  // With a team's code: told that parents and players use their own.
  const [family, setFamily] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const find = async (event: FormEvent) => {
    event.preventDefault();
    if (tidyCode(code).length < 4)
      return setProblem("Enter the code you were given.");
    setBusy(true);
    setProblem(null);
    try {
      const result = await findCode(supabase, code);
      if (!result)
        setProblem("No team or player has that code. Check it with the coach.");
      else if (result.expired)
        setProblem("That code has expired. Ask the coach for a new one.");
      // A family who first typed the team's code isn't sent round in a circle.
      else if (family && result.kind === "team")
        setProblem("That's the team's code again. Ask the coach for your own.");
      else {
        setFound(result);
        setFamily(false);
      }
    } catch (error) {
      logger.error("Code could not be checked:", error);
      setProblem(
        "Couldn't check the code. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    if (!found) return;
    setBusy(true);
    setProblem(null);
    try {
      onJoined(
        await joinWithCode(
          supabase,
          found.kind === "team" ? "staff" : found.kind,
          code,
        ),
      );
    } catch (error) {
      logger.error("Joining failed:", error);
      setProblem(
        error instanceof JoinError
          ? REFUSED[error.problem]
          : "Couldn't join the team. Check your connection and try again.",
      );
      setBusy(false);
    }
  };

  const again = (asFamily: boolean) => {
    setFound(null);
    setFamily(asFamily);
    setCode("");
    setProblem(null);
  };

  if (!found) {
    return (
      <form
        noValidate
        onSubmit={(event) => void find(event)}
        className="space-y-6"
      >
        <header className="space-y-2">
          <Heading>{family ? "Your own code" : "Join a team"}</Heading>
          <p className="text-base text-muted-foreground">
            {family
              ? "Each player has a code for their parents, and one for themselves. The coach can send you yours."
              : "Enter the code the coach gave you."}
          </p>
        </header>
        <AuthField
          key={family ? "own" : "any"}
          label="Code"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setProblem(null);
          }}
          problem={problem}
          hint={
            family ? undefined : "Parents, players and coaches all start here."
          }
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          maxLength={24}
          className="font-semibold tracking-widest"
        />
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
          {busy ? "Checking…" : "Continue"}
        </Button>
      </form>
    );
  }

  const said = problem ? (
    <p role="alert" className="text-sm text-destructive">
      {problem}
    </p>
  ) : null;

  if (found.kind === "team") {
    return (
      <div className="space-y-6">
        <header className="space-y-2">
          <Heading>{found.teamName}</Heading>
          <p className="text-base text-muted-foreground">
            {found.clubName ? `${found.clubName}. ` : ""}Who are you in this
            team?
          </p>
        </header>
        <div className="space-y-3">
          <Choice
            label="Coach or staff"
            detail="The team approves you first"
            disabled={busy}
            onClick={() => void join()}
          />
          <Choice
            label="Parent, guardian or player"
            detail="You join with your own code"
            disabled={busy}
            onClick={() => again(true)}
          />
        </div>
        {said}
        <Button
          variant="link"
          className="h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
          disabled={busy}
          onClick={() => again(false)}
        >
          Not your team? Use another code
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="text-base text-muted-foreground">
          {found.kind === "parent"
            ? "You are the parent or guardian of"
            : "You are"}
        </p>
        <Heading>{found.playerName ?? "This player"}</Heading>
        <p className="text-base text-muted-foreground">in {found.teamName}</p>
      </header>
      {said}
      <div className="space-y-2">
        <Button
          className="h-12 w-full text-base"
          disabled={busy}
          onClick={() => void join()}
        >
          {busy ? "Joining…" : "Yes, join the team"}
        </Button>
        <Button
          variant="link"
          className="h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
          disabled={busy}
          onClick={() => again(false)}
        >
          No, use another code
        </Button>
      </div>
    </div>
  );
}

/** One of a few ways on: a full-width row that says what it is for. */
export function Choice({
  label,
  detail,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  detail: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-[76px] w-full items-center gap-4 rounded-xl border border-white/10 bg-card/80 px-4 py-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      {icon}
      <span className="flex-1">
        <span className="block font-semibold text-foreground">{label}</span>
        <span className="block text-sm text-muted-foreground">{detail}</span>
      </span>
      <ChevronRight
        aria-hidden
        className="h-5 w-5 shrink-0 text-muted-foreground"
      />
    </button>
  );
}
