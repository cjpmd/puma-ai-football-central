import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Switch } from '@/components/ui/switch';
import { useTeamPrivacy } from '@/hooks/useTeamPrivacy';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { plainError } from '@/lib/plain-error';

const keyOf = (eventId: string) => ['lineup-shared', eventId];

/** Who besides the staff sees one match's line-up: what was chosen for the match, or else the team's settings. */
export function useLineupSeenBy(eventId: string, teamId: string) {
  const { settings } = useTeamPrivacy(teamId);
  const { data: shared } = useQuery({
    queryKey: keyOf(eventId),
    queryFn: async () => {
      const { data, error } = await supabase.from('events').select('lineup_shared').eq('id', eventId).maybeSingle();
      if (error) throw error;
      return data?.lineup_shared ?? null;
    },
  });
  // Kept to the staff until the answer is in.
  return shared === undefined ? { parents: false, players: false } : { parents: shared ?? !settings.hideFormationFromParents, players: shared ?? !settings.hideFormationFromPlayers };
}

/** The staff's switch for one match. They always see the line-up themselves. */
export function LineupSharing({ eventId, teamId }: { eventId: string; teamId: string }) {
  const client = useQueryClient();
  const { toast } = useToast();
  const seenBy = useLineupSeenBy(eventId, teamId);
  const share = async (shared: boolean) => {
    const before = client.getQueryData(keyOf(eventId));
    client.setQueryData(keyOf(eventId), shared);
    const { data, error } = await supabase.from('events').update({ lineup_shared: shared }).eq('id', eventId).select('id');
    if (!error && data.length > 0) return;
    client.setQueryData(keyOf(eventId), before);
    toast({ title: 'Not saved', description: error ? plainError(error.message) : "Only the team's staff can do this.", variant: 'destructive' });
  };
  const now = seenBy.parents && seenBy.players ? 'Everyone in the team can see it' : seenBy.parents ? "Parents can see it now, players can't" : seenBy.players ? "Players can see it now, parents can't" : 'Only staff can see it now';
  return (
    <label className="mb-3 flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
      <span>
        <span className="block font-medium">Show the line-up to players and parents</span>
        <span className="block text-xs text-muted-foreground">{now}</span>
      </span>
      <Switch checked={seenBy.parents && seenBy.players} onCheckedChange={(shared) => void share(shared)} />
    </label>
  );
}
