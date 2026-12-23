import { useQuery } from '@tanstack/react-query';
import { EffortForm } from '@/components/academy/EffortForm';
import { Loaded } from '@/components/academy/parts';
import { supabase } from '@/integrations/supabase/client';
import { shownName } from '@/lib/playerNames';
import { useParams } from '@/lib/router-compat';

/** The session log a player's own link opens. Signing in decides whose session can be logged; the link alone doesn't. */
export default function LogRPE() {
  const { token = '' } = useParams<{ token: string }>();
  const read = useQuery({
    queryKey: ['log-session', token],
    queryFn: async () => {
      const { data, error } = await supabase.from('players').select('id, name, team_id').eq('log_token', token).maybeSingle();
      if (error) throw error;
      return { player: data };
    },
  });
  return (
    <main className="safe-area-root mx-auto min-h-dvh max-w-md p-5">
      <h1 className="mb-5 text-xl font-bold">Log a session</h1>
      <Loaded read={read}>
        {({ player }) => (player ? <><p className="mb-4">For {shownName(player)}</p><EffortForm playerId={player.id} /></> : <p>This link doesn't match a player on your account.</p>)}
      </Loaded>
    </main>
  );
}
