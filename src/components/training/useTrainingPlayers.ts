import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { useTeamContext } from '@/contexts/TeamContext';
import { supabase } from '@/integrations/supabase/client';
import { playersService } from '@/services/playersService';

export interface TrainingPlayer {
  id: string;
  name: string;
  team_id: string;
  teamName: string | null;
  /** Linked to this account: their own child, or themselves. */
  mine: boolean;
  /** Plans are set as this player's coach. */
  asCoach: boolean;
}

// The roles the database lets set a plan for a team's players ("ITP: coach create").
const COACH_ROLES = ['team_manager', 'team_assistant_manager', 'team_coach'];

/**
 * Whether this person coaches a team, from their role in that very team: someone can coach one and be a parent in
 * another. Null until it is known.
 */
export function useRunsTeam(): ((teamId: string) => boolean) | null {
  const { user, profile } = useAuth();
  const roles = useQuery({
    queryKey: ['coached-teams', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const found = await supabase.from('user_teams').select('team_id').eq('user_id', user!.id).in('role', COACH_ROLES);
      if (found.error) throw found.error;
      return found.data.map((row) => row.team_id);
    },
  });
  if (!roles.data && !roles.isError) return null;
  const isAdmin = (profile?.roles ?? []).includes('global_admin');
  return (teamId) => !!teamId && (isAdmin || (roles.data ?? []).includes(teamId));
}

/** The players whose training this person looks after: their own first, then the squads they run. A parent never gets the rest of the squad. */
export function useTrainingPlayers(): { players: TrainingPlayer[]; runsATeam: boolean; loading: boolean } {
  const { connectedPlayers, teams } = useAuth();
  const { currentTeam, viewMode } = useTeamContext();
  const runsTeam = useRunsTeam();
  const run = (teams ?? []).filter((team) => runsTeam?.(team.id));
  const wanted = viewMode === 'single' && currentTeam ? run.filter((team) => team.id === currentTeam.id) : run;
  const ids = wanted.map((team) => team.id).sort();
  const squads = useQuery({
    queryKey: ['training-players', ids],
    enabled: ids.length > 0,
    queryFn: async () => (await Promise.all(ids.map((id) => playersService.getActivePlayersByTeamId(id)))).flat(),
  });

  const players = new Map<string, TrainingPlayer>();
  for (const player of connectedPlayers ?? []) {
    const teamId = player.team?.id ?? '';
    players.set(player.id, { id: player.id, name: player.name, team_id: teamId, teamName: player.team?.name ?? null, mine: true, asCoach: runsTeam?.(teamId) ?? false });
  }
  for (const player of squads.data ?? []) {
    if (players.has(player.id)) continue;
    const teamId = player.team_id ?? player.teamId ?? '';
    players.set(player.id, { id: player.id, name: player.name, team_id: teamId, teamName: wanted.find((team) => team.id === teamId)?.name ?? null, mine: false, asCoach: true });
  }
  return { players: [...players.values()], runsATeam: run.length > 0, loading: !runsTeam || (ids.length > 0 && squads.isLoading) };
}
