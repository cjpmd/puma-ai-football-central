import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { logger } from "@/lib/logger";
import { useNavigate } from "@/lib/router-compat";
import { wayFrom } from "@/lib/starting";

/**
 * Sends an account that is part of nothing yet from an empty dashboard to getting started. It asks the database itself:
 * the lists in AuthContext are also empty while they load, and nobody with a team should be moved because of that.
 */
export function NewcomerGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userId = user?.id;
  // What they pressed before signing up; Welcome forgets it once it has been opened.
  const start = wayFrom(user?.user_metadata?.["start"]);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    void (async () => {
      const [teams, clubs, players, profile] = await Promise.all([
        supabase.from("user_teams").select("id").eq("user_id", userId).limit(1),
        supabase.from("user_clubs").select("id").eq("user_id", userId).limit(1),
        supabase
          .from("user_players")
          .select("id")
          .eq("user_id", userId)
          .limit(1),
        supabase
          .from("profiles")
          .select("roles")
          .eq("id", userId)
          .maybeSingle(),
      ]);
      const failed =
        teams.error ?? clubs.error ?? players.error ?? profile.error;
      if (failed)
        return logger.error(
          "Could not tell whether this account is new:",
          failed,
        );
      const partOfSomething = [teams, clubs, players].some(
        (found) => (found.data ?? []).length > 0,
      );
      if (
        live &&
        !partOfSomething &&
        !profile.data?.roles?.includes("global_admin")
      )
        navigate(start ? `/welcome?start=${start}` : "/welcome", {
          replace: true,
        });
    })();
    return () => {
      live = false;
    };
  }, [userId, start, navigate]);

  return <>{children}</>;
}
