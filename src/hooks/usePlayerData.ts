import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { askPlayerData, loadMySignins } from '@/lib/playerdata';

/** Whether this site has been given what it needs to connect to PlayerData. Until then nothing about it is shown. */
export function usePlayerDataReady(): boolean {
  const { user } = useAuth();
  return useQuery({ queryKey: ['playerdata', 'ready'], queryFn: async () => (await askPlayerData(supabase, { action: 'ready' })).ready === true, enabled: !!user?.id, staleTime: 600_000, retry: 1 }).data === true;
}
/** The clubs this person has been asked to sign in for. */
export function useMySignins(ready: boolean) {
  const { user } = useAuth();
  return useQuery({ queryKey: ['media', 'playerdata', 'mine', user?.id], queryFn: () => loadMySignins(supabase), enabled: ready && !!user?.id, retry: 1 }).data ?? [];
}
