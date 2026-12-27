import { useState, type FormEvent } from "react";
import { AuthField } from "@/components/auth/AuthField";
import { FrameTitle } from "@/components/auth/AuthFrame";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { logger } from "@/lib/logger";
import { sanitizeText } from "@/utils/inputValidation";
import { Pills } from "./StartTeam";

const LEVELS = [
  { value: "grassroots_junior", label: "Grassroots" },
  { value: "amateur_professional", label: "Amateur or professional" },
] as const;
type Level = (typeof LEVELS)[number]["value"];

/** Starting a club. The database makes whoever creates it its admin. */
export function StartClub({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState<Level>("grassroots_junior");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const clubName = sanitizeText(name).trim();
    if (!clubName) return setProblem("Give the club a name.");
    setBusy(true);
    setFailed(false);
    // Not read back: whoever creates a club may only see it once they are its admin, which happens just after.
    const { error } = await supabase
      .from("clubs")
      .insert({
        name: clubName,
        user_group_tier: level,
        subscription_type: "free",
      });
    setBusy(false);
    if (error) {
      logger.error("Club not created:", error);
      return setFailed(true);
    }
    onDone();
  };

  return (
    <form noValidate onSubmit={(event) => void create(event)}>
      <FrameTitle title="Start a club">
        You become its admin, then add its teams.
      </FrameTitle>
      <div className="space-y-7">
        <AuthField
          label="Club name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setProblem(null);
          }}
          problem={problem}
          autoComplete="organization"
          maxLength={120}
        />
        <Pills
          label="Level"
          name="level"
          options={LEVELS}
          value={level}
          onChange={setLevel}
        />
        {failed ? (
          <p role="alert" className="text-sm text-red-400">
            The club wasn't created. Check your connection and try again.
          </p>
        ) : null}
        <Button type="submit" className="h-12 w-full text-base" disabled={busy}>
          {busy ? "Creating…" : "Create club"}
        </Button>
      </div>
    </form>
  );
}
