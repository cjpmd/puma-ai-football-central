import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

const none: { id: string; name: string }[] = [];

/** The academies the signed-in person works in: a role there, or coaching one of its squads. */
export function useMyAcademies(): { id: string; name: string }[] {
  const { user, teams } = useAuth();
  const teamIds = (teams ?? []).map((team) => team.id).sort();
  const { data } = useQuery({
    queryKey: ['academy', 'mine', user?.id, teamIds],
    queryFn: async () => {
      const [roles, squads] = await Promise.all([
        supabase.from('user_academies').select('academies!inner(id, name)').eq('user_id', user!.id),
        teamIds.length ? supabase.from('academy_squads').select('academies!inner(id, name)').in('team_id', teamIds) : { data: [], error: null },
      ]);
      if (roles.error) throw roles.error;
      if (squads.error) throw squads.error;
      return [...new Map([...roles.data, ...squads.data].map((row) => [row.academies.id, row.academies])).values()];
    },
    enabled: !!user?.id,
  });
  return data ?? none;
}
