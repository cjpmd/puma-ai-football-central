import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Empty, PageTitle, Panel } from '@/components/academy/parts';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { PlayerDataClub } from '@/components/media/PlayerDataClub';
import { Button } from '@/components/ui/button';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { supabase } from '@/integrations/supabase/client';
import { problemText } from '@/lib/academy/rules';
import { askPlayerData } from '@/lib/playerdata';
import { Link, useNavigate, useSearchParams } from '@/lib/router-compat';

/** A club's PlayerData connection. PlayerData sends people back here with a code once they have signed in. */
export default function PlayerData() {
  const isMobile = useMobileDetection();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState('');
  const begun = useRef(false);
  const [code, state, refused, club] = [params.get('code'), params.get('state'), params.get('error'), params.get('club')];
  useEffect(() => {
    if (begun.current || (!refused && !(code && state))) return;
    begun.current = true;
    void (async () => {
      try {
        if (refused || !code || !state) throw new Error("said: PlayerData didn't sign you in. Nothing has been connected.");
        const done = await askPlayerData(supabase, { action: 'finish', code, state });
        await client.invalidateQueries({ queryKey: ['media'] });
        navigate(`/playerdata?club=${done.club}`, { replace: true });
      } catch (error) {
        setProblem(problemText(error));
        // The code is used up, so it doesn't stay in the address.
        navigate('/playerdata', { replace: true });
      }
    })();
  }, [code, state, refused, navigate, client]);
  const body = (
    <div className="space-y-5 pb-10">
      <PageTitle title="PlayerData" action={<Button asChild variant="outline" className="min-h-11"><Link to="/video-numbers">Video and numbers</Link></Button>} />
      {problem ? <Panel><p role="alert">{problem}</p><Button asChild className="mt-4 min-h-11"><Link to="/video-numbers">Start again</Link></Button></Panel>
        : code || refused ? <p role="status" className="text-muted-foreground">Finishing your sign-in…</p>
        : club ? <PlayerDataClub key={club} club={club} />
        : <Panel><Empty>Open this from Video and numbers.</Empty></Panel>}
    </div>
  );
  return isMobile ? <MobileLayout headerTitle="PlayerData">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
