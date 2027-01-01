import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Building2, Plus, Users } from "lucide-react";
import { AuthFrame, FrameTitle } from "@/components/auth/AuthFrame";
import { Choice, JoinTeam } from "@/components/start/JoinTeam";
import { StartClub } from "@/components/start/StartClub";
import { StartTeam } from "@/components/start/StartTeam";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { afterJoining } from "@/lib/after-joining";
import { logger } from "@/lib/logger";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { wayFrom, type Way } from "@/lib/starting";

/** Getting started once signed in: join a team, start one, or start a club. Also where someone waits to be approved. */
export default function Welcome() {
  const navigate = useNavigate();
  const { user, profile, logout, refreshUserData } = useAuth();
  const [params, setParams] = useSearchParams();
  const way = wayFrom(params.get("start"));
  const [waiting, setWaiting] = useState<string[]>([]);
  // Once the team exists there is nothing to go back to.
  const [made, setMade] = useState(false);
  const [justAsked, setJustAsked] = useState<string | null>(null);

  const loadWaiting = useCallback(async () => {
    if (!user) return;
    const requests = await supabase
      .from("staff_requests")
      .select("team_id")
      .eq("user_id", user.id)
      .eq("status", "pending");
    if (requests.error)
      return logger.error("Requests could not be read:", requests.error);
    if (requests.data.length === 0) return setWaiting([]);
    const teams = await supabase
      .from("teams")
      .select("name")
      .in(
        "id",
        requests.data.map((request) => request.team_id),
      )
      .order("name");
    if (teams.error)
      return logger.error("Teams could not be read:", teams.error);
    setWaiting(teams.data.map((team) => team.name));
  }, [user]);
  useEffect(() => {
    void loadWaiting();
  }, [loadWaiting]);

  // Chosen before signing up, and opened now. Kept, it would hide a request that is waiting the next time they sign in.
  const chosenBefore = Boolean(user?.user_metadata?.["start"]);
  useEffect(() => {
    if (!chosenBefore) return;
    void supabase.auth
      .updateUser({ data: { start: null } })
      .then(({ error }) => {
        if (error) logger.error("The first choice was not cleared:", error);
      });
  }, [chosenBefore]);

  // The rest of the site reads the person's teams once: they are read again on the way in.
  const leaveTo = (path: string) => {
    navigate(path);
    void refreshUserData();
  };
  const choose = (next: Way | null) => {
    setJustAsked(null);
    setParams(next ? { start: next } : {});
  };

  if (justAsked) {
    return (
      <AuthFrame>
        <FrameTitle title="Request sent">
          {justAsked}'s staff will see it in the app. The team opens here once
          they approve you.
        </FrameTitle>
        <Button className="h-12 w-full text-base" onClick={() => choose(null)}>
          Done
        </Button>
      </AuthFrame>
    );
  }

  if (way) {
    return (
      <AuthFrame>
        {made ? null : (
          <Button
            variant="ghost"
            className="-ml-3 -mt-4 mb-4 h-11 px-3 text-muted-foreground"
            onClick={() => choose(null)}
          >
            <ArrowLeft aria-hidden className="mr-2 h-4 w-4" />
            Back
          </Button>
        )}
        {way === "join" ? (
          <JoinTeam
            onJoined={(joined) => {
              if (!joined.pending)
                return void afterJoining(joined).then(leaveTo);
              setJustAsked(joined.teamName);
              void loadWaiting();
            }}
          />
        ) : way === "team" ? (
          <StartTeam
            onMade={() => setMade(true)}
            onPlayers={() => leaveTo("/players")}
            onDone={() => leaveTo("/dashboard")}
          />
        ) : (
          <StartClub onDone={() => leaveTo("/clubs")} />
        )}
      </AuthFrame>
    );
  }

  const first =
    profile?.name && !profile.name.includes("@")
      ? profile.name.trim().split(" ")[0]
      : null;
  return (
    <AuthFrame>
      <FrameTitle title={first ? `Hello, ${first}` : "Welcome"}>
        What would you like to do?
      </FrameTitle>
      {waiting.length > 0 ? (
        <section className="mb-6 rounded-xl border border-white/10 bg-card/80 p-4">
          <p className="font-semibold text-foreground">
            Waiting for {waiting.join(" and ")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            The team's staff have your request. It opens here once they approve
            you.
          </p>
          <Button
            variant="outline"
            className="mt-3 h-11 w-full"
            onClick={() => leaveTo("/dashboard")}
          >
            Check again
          </Button>
        </section>
      ) : null}
      <div className="space-y-3">
        <Choice
          icon={<Users aria-hidden className="h-6 w-6 text-primary" />}
          label="Join a team"
          detail="With a code from the coach"
          onClick={() => choose("join")}
        />
        <Choice
          icon={<Plus aria-hidden className="h-6 w-6 text-primary" />}
          label="Start a new team"
          detail="You run it and invite others"
          onClick={() => choose("team")}
        />
        <Choice
          icon={<Building2 aria-hidden className="h-6 w-6 text-primary" />}
          label="Start a club"
          detail="Several teams, run together"
          onClick={() => choose("club")}
        />
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        Helping to run a club that's already here? Ask its admin to invite you
        by email.
      </p>
      <Button
        variant="link"
        className="mt-8 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40"
        onClick={() => void logout()}
      >
        Sign out
      </Button>
    </AuthFrame>
  );
}
