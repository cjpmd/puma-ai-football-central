import { useRef, useState, type FormEvent } from "react";
import { AuthField } from "@/components/auth/AuthField";
import { FrameTitle } from "@/components/auth/AuthFrame";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { AGE_GROUPS, FORMATS, usualFormat, type Format } from "@/lib/account";
import { startTeam } from "@/lib/joining";
import { logger } from "@/lib/logger";
import { cn } from "@/lib/utils";
import { sanitizeText } from "@/utils/inputValidation";

interface PillsProps<T extends string> {
  label: string;
  name: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (next: T) => void;
  problem?: string | undefined;
}

export function Pills<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
  problem,
}: PillsProps<T>) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-foreground">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-lg px-4 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              option.value === value
                ? "bg-primary font-semibold text-primary-foreground"
                : "bg-muted text-foreground hover:bg-muted/70",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {problem ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </fieldset>
  );
}

/** Starting a team: three answers, then its code to hand out. */
export function StartTeam({
  onMade,
  onPlayers,
  onDone,
}: {
  onMade: () => void;
  onPlayers: () => void;
  onDone: () => void;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [age, setAge] = useState<(typeof AGE_GROUPS)[number] | null>(null);
  // Follows the age group until the person picks one themselves.
  const [picked, setPicked] = useState<Format | null>(null);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<{
    name?: string;
    age?: string;
    form?: string;
  }>({});
  const [made, setMade] = useState<{
    name: string;
    joinCode: string | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const format = picked ?? (age ? usualFormat(age) : null);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const teamName = sanitizeText(name).trim();
    if (!teamName || !age || !format) {
      if (!teamName) nameRef.current?.focus();
      return setProblems({
        ...(teamName ? {} : { name: "Give the team a name." }),
        ...(age ? {} : { age: "Choose an age group." }),
      });
    }
    setBusy(true);
    setProblems({});
    try {
      const { joinCode } = await startTeam(supabase, {
        name: teamName,
        ageGroup: age,
        format,
      });
      setMade({ name: teamName, joinCode });
      onMade();
    } catch (error) {
      logger.error("Team not created:", error);
      setProblems({
        form: "The team wasn't created. Check your connection and try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  if (made) {
    const copy = async (code: string) => {
      try {
        await navigator.clipboard.writeText(code);
        setCopied(true);
      } catch {
        // The code is on screen to select by hand.
      }
    };
    return (
      <div>
        <FrameTitle title={`${made.name} is ready`}>
          You are its manager. Add your players next: each one gets a code for
          their parents.
        </FrameTitle>
        <Button className="h-12 w-full text-base" onClick={onPlayers}>
          Add your players
        </Button>
        <Button
          variant="link"
          className="mt-2 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
          onClick={onDone}
        >
          Go to the team
        </Button>
        {made.joinCode ? (
          <section
            aria-label="Team code"
            className="mt-6 rounded-xl border border-white/10 bg-card/80 p-4"
          >
            <p className="text-sm text-muted-foreground">
              Team code, for your coaches
            </p>
            <div className="mt-1 flex items-center justify-between gap-4">
              <p className="select-all text-3xl font-bold tracking-widest text-foreground">
                {made.joinCode}
              </p>
              <Button
                variant="outline"
                className="h-11"
                onClick={() => void copy(made.joinCode!)}
              >
                <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              You approve each coach before they see anything. The code stays in
              Team settings.
            </p>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <form noValidate onSubmit={(event) => void create(event)}>
      <FrameTitle title="Start a team">
        You can change all of this later.
      </FrameTitle>
      <div className="space-y-7">
        <AuthField
          ref={nameRef}
          label="Team name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setProblems(({ name: _fixed, ...rest }) => rest);
          }}
          problem={problems.name}
          placeholder="Riverside U12"
          autoComplete="off"
          maxLength={100}
        />
        <Pills
          label="Age group"
          name="age"
          options={AGE_GROUPS.map((value) => ({ value, label: value }))}
          value={age}
          onChange={(next) => {
            setAge(next);
            setProblems(({ age: _fixed, ...rest }) => rest);
          }}
          problem={problems.age}
        />
        {format ? (
          <Pills
            label="Players a side"
            name="format"
            options={FORMATS.map((value) => ({
              value,
              label: value.replace("-a-side", ""),
            }))}
            value={format}
            onChange={setPicked}
          />
        ) : null}
        {problems.form ? (
          <p role="alert" className="text-sm text-destructive">
            {problems.form}
          </p>
        ) : null}
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
          {busy ? "Creating…" : "Create team"}
        </Button>
      </div>
    </form>
  );
}
