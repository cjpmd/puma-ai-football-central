import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { loadFamilyMedia, loadMediaTeams } from '@/lib/media';

/** What the person can open under Video and numbers: their own family, the teams they work with and the clubs they run. */
export function useMedia() {
  const { user, clubs } = useAuth();
  const read = useQuery({
    queryKey: ['media', 'mine', user?.id],
    queryFn: async () => {
      const [family, teams] = await Promise.all([loadFamilyMedia(supabase), loadMediaTeams(supabase)]);
      return { family, teams };
    },
    enabled: !!user?.id,
    retry: 1,
  });
  const run = clubs.filter((club) => club.userRole === 'club_admin' || club.userRole === 'club_chair').map(({ id, name }) => ({ id, name }));
  return { read, clubs: run };
}

/** Whether to link to it: staff and club administrators always, a family once their club uses it or they have answered. */
export function useShowMedia(): boolean {
  const { read, clubs } = useMedia();
  return clubs.length > 0 || (!!read.data && (read.data.teams.length > 0 || read.data.family.some((child) => child.videoOn || child.numbersOn || child.permissions.some((permission) => permission.mine !== null))));
}
