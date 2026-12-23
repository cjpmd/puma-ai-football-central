import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/integrations/supabase/client';
import { loadPlayerPlans } from '@/lib/player-plans';

/** These players' plans, with what has really been done. */
export function usePlayerPlans(playerIds: string[]) {
  const ids = [...playerIds].sort();
  return useQuery({ queryKey: ['player-plans', ids], enabled: ids.length > 0, queryFn: () => loadPlayerPlans(supabase, ids) });
}
