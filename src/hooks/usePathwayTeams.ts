import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { loadMyPathwayTeams } from '@/services/academySquadsService';

const none = new Map<string, string>();
/** The club teams this person runs that an academy sends players up to, with that academy's name. Empty until they are read. */
export function usePathwayTeams(): Map<string, string> {
  const { user } = useAuth();
  const read = useQuery({ queryKey: ['academy', 'my-pathway-teams', user?.id], queryFn: loadMyPathwayTeams, enabled: !!user?.id, staleTime: 5 * 60_000 });
  return read.data ? new Map(read.data.map((row) => [row.teamId, row.academyName])) : none;
}
