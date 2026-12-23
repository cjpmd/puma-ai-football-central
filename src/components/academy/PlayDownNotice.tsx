import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { playDownProblems } from '@/lib/academy/playDown';
import { shownName } from '@/lib/playerNames';

/** Tells a coach picking a team which of the picked players have no approval to play down. Draws nothing when all is well. */
export function PlayDownNotice({ players, day }: { players: { id: string; name: string }[]; day: string }) {
  const ids = players.map((player) => player.id).sort();
  const read = useQuery({
    queryKey: ['academy', 'play-down-notice', ids],
    queryFn: async () => {
      const { data, error } = await supabase.from('academy_play_down').select('player_id, status, submitted_on, expires_on').in('player_id', ids);
      if (error) throw error;
      return data;
    },
    enabled: ids.length > 0,
    retry: 1,
  });
  // Most teams aren't in an academy, so a failed read stays quiet here; Growth and load shows the full list.
  const problems = playDownProblems(read.data ?? [], day);
  const named = players.filter((player) => problems.has(player.id));
  if (named.length === 0) return null;
  return (
    <ul role="status" className="mx-3 mt-2 flex-shrink-0 rounded-lg bg-amber-500/20 px-3 py-2 text-sm">
      {named.map((player) => <li key={player.id}><strong className="font-semibold">{shownName(player)}</strong> {problems.get(player.id)}.</li>)}
    </ul>
  );
}
