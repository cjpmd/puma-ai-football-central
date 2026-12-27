import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';

/** Whether the signed-in person runs this team, as the database sees it. Undefined until known. */
export function useRunsTeam(teamId: string | undefined): boolean | undefined {
  return useQuery({
    queryKey: ['runs-team', teamId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('runs_team', { p_team: teamId! });
      if (error) throw error;
      return data;
    },
    enabled: !!teamId,
    staleTime: 5 * 60_000,
  }).data;
}
