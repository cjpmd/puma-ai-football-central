import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { teamShowsCards } from "@/lib/player-cards";

export const teamCardsKey = (teamId: string) => ["team_player_cards", teamId];

/** Whether the team shows its players as cards: true, false, or undefined until it is known. */
export function useTeamCards(teamId: string | undefined): boolean | undefined {
  const { data, isError } = useQuery({
    queryKey: teamCardsKey(teamId ?? ""),
    queryFn: () => teamShowsCards(supabase, teamId!),
    enabled: !!teamId,
    staleTime: 5 * 60_000,
  });
  return isError || !teamId ? true : data;
}
