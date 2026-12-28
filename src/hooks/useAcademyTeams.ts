import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { everyRow } from '@/lib/every-row';

const none = new Map<string, string>();
/** Which teams are an academy's, with the academy each belongs to. Only the ones this person may know about, and empty until they are read. */
export function useAcademyTeams(): Map<string, string> {
  const { user } = useAuth();
  const read = useQuery({
    queryKey: ['academy', 'teams-in-academies', user?.id],
    queryFn: async () => (await everyRow((from, to) => supabase.from('academy_squads').select('team_id, academy_id').order('team_id').range(from, to))).map((row): [string, string] => [row.team_id, row.academy_id]),
    enabled: !!user?.id,
    staleTime: 5 * 60_000,
  });
  return read.data ? new Map(read.data) : none;
}
