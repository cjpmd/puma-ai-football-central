import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { loadTrips, loadTripTeams } from '@/lib/trips';

/** The person's trips and the teams they can plan one for. */
export function useTrips() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['trips', 'list', user?.id],
    queryFn: async () => {
      const [trips, teams] = await Promise.all([loadTrips(supabase), loadTripTeams(supabase)]);
      return { trips, teams };
    },
    enabled: !!user?.id,
    retry: 1,
  });
}

/** Whether to link to trips: staff always, a family once their player is on one. */
export function useShowTrips(): boolean {
  const { data } = useTrips();
  return !!data && (data.trips.length > 0 || data.teams.length > 0);
}
