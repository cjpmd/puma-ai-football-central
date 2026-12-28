import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

export interface MyCallUp { eventId: string; teamId: string; teamName: string; playerId: string; playerTeamId: string }
const none: MyCallUp[] = [];

/** Matches and sessions that this person's children are called up to with a squad that isn't their main one. `ready` once that is known. */
export function useCallUps(): { callUps: MyCallUp[]; ready: boolean } {
  const { user, connectedPlayers } = useAuth();
  const linked = (connectedPlayers?.length ?? 0) > 0;
  const read = useQuery({
    queryKey: ['family', 'call-ups', user?.id, connectedPlayers?.map((player) => player.id).join()],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_other_squads');
      if (error) throw error;
      const teamOf = new Map(connectedPlayers.map((player) => [player.id, player.team.id]));
      return data.flatMap((row): MyCallUp[] => ((row.event_id as string | null) ? [{ eventId: row.event_id, teamId: row.team_id, teamName: row.team_name, playerId: row.player_id, playerTeamId: teamOf.get(row.player_id) ?? '' }] : []));
    },
    enabled: !!user?.id && linked,
  });
  return { callUps: read.data ?? none, ready: !linked || !read.isPending };
}
