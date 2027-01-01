import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { askPlayerData, loadMySignins } from '@/lib/playerdata';

/** Whether this club can connect to PlayerData: every club once the site has been given what it needs, and the demo club already. Until then it isn't offered. */
export function usePlayerDataReady(club: string): boolean | undefined {
  const { user } = useAuth();
  return useQuery({ queryKey: ['playerdata', 'ready', club], queryFn: async () => (await askPlayerData(supabase, { action: 'ready', club })).ready === true, enabled: !!user?.id, staleTime: 600_000, retry: 1 }).data;
}
/** The clubs this person has been asked to sign in for. */
export function useMySignins() {
  const { user } = useAuth();
  return useQuery({ queryKey: ['media', 'playerdata', 'mine', user?.id], queryFn: () => loadMySignins(supabase), enabled: !!user?.id, retry: 1 }).data ?? [];
}
