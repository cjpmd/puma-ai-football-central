import { useQuery } from '@tanstack/react-query';
import { Route } from 'lucide-react';

import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from '@/lib/router-compat';

/** Whether a match has tactics this person may see. For a family that means shared, and time. */
function useHasTactics(eventId: string, ask: boolean) {
  const found = useQuery({
    queryKey: ['match-has-tactics', eventId],
    enabled: ask,
    queryFn: async () => {
      const { data, error } = await supabase.from('event_tactics').select('id').eq('event_id', eventId).limit(1);
      if (error) throw error;
      return data.length > 0;
    },
  });
  return found.data ?? false;
}

/** The way to a match's tactics from its card: in the menu for the staff, a button for a family once something is shared. */
export function MatchTacticsItem({ eventId, button = false }: { eventId: string; button?: boolean }) {
  const navigate = useNavigate();
  const has = useHasTactics(eventId, button);
  const open = () => navigate(`/match-tactics?event=${eventId}`);
  if (button) return has ? <Button size="sm" variant="outline" onClick={open}>Tactics</Button> : null;
  return <DropdownMenuItem className="min-h-9 gap-2" onSelect={open}><Route className="h-4 w-4" />Tactics</DropdownMenuItem>;
}

/** The same on the mobile site, in the match's details. */
export function MatchTacticsLink({ eventId, teamId }: { eventId: string; teamId: string }) {
  const navigate = useNavigate();
  const runs = useRunsTeam()?.(teamId) ?? false;
  const has = useHasTactics(eventId, !runs);
  if (!runs && !has) return null;
  return <Button variant="outline" className="h-11 w-full" onClick={() => navigate(`/match-tactics?event=${eventId}`)}><Route className="mr-2 h-4 w-4" aria-hidden="true" />Tactics</Button>;
}
