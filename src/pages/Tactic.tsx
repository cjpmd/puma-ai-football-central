import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { MobileLayout } from '@/components/layout/MobileLayout';
import { EmptyNote } from '@/components/layout/PageHeader';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { TacticBuilder } from '@/components/tactics/TacticBuilder';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { lineupKits } from '@/lib/phone-rules';
import { buildTactic, formatFor, READY, shapesFor, wear } from '@/lib/tactics';
import { changeInMatch, loadOne, loadOneInMatch, saveTactic, type TacticDraft } from '@/lib/tactics-data';

/** Draws a tactic: a new one for a team (`team`), from a ready-made one (`ready`), one the team has (`tactic`), or a match's own copy (`match`). */
export default function TacticPage() {
  // Turning a phone on its side makes it as wide as a small computer. Swapping the page then would throw the drawing away.
  const [phone] = useState(useMobileDetection());
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const id = params.get('tactic'), match = params.get('match'), team = params.get('team');
  const [size, ours, theirs, from] = [params.get('size'), params.get('ours'), params.get('theirs'), params.get('ready')];
  const fresh = useMemo<TacticDraft>(() => {
    const ready = READY.find((one) => one.id === from) ?? null;
    const format = formatFor(size);
    const shape = shapesFor(format).find((one) => one.id === ours)?.id ?? shapesFor(format)[0]!.id;
    return { name: ready ? `${ready.name}, ours` : '', message: ready?.message ?? '', jobs: ready?.jobs ?? {}, format, shape, board: buildTactic(ready, format, shape, theirs) };
  }, [from, size, ours, theirs]);
  /** The kit of the match, or the team's home kit. */
  const kitOf = async (teamId: string, wanted: string | null) => {
    const read = await supabase.from('teams').select('kit_designs').eq('id', teamId).maybeSingle();
    if (read.error) throw read.error;
    return lineupKits(read.data?.kit_designs, wanted);
  };
  const home = useQuery({ queryKey: ['team-home-kit', team], enabled: !!team && !id && !match, refetchOnWindowFocus: false, queryFn: () => kitOf(team!, 'home') });
  const found = useQuery({
    queryKey: ['tactic-to-draw', id, match],
    enabled: !!(id || match),
    // Coming back to the window must not swap the tactic under someone who is drawing it.
    refetchOnWindowFocus: false,
    gcTime: 0,
    queryFn: async () => {
      if (match) {
        const one = await loadOneInMatch(supabase, match);
        if (!one) return null;
        const event = await supabase.from('events').select('team_id, kit_selection').eq('id', one.eventId).single();
        if (event.error) throw event.error;
        const draft: TacticDraft = { ...one, board: wear(one.board, await kitOf(event.data.team_id, event.data.kit_selection)) };
        return { draft, back: `/match-tactics?event=${one.eventId}`, save: (draft: TacticDraft) => changeInMatch(supabase, match, { draft }) };
      }
      const one = await loadOne(supabase, id!);
      if (!one) return null;
      const own: TacticDraft = { ...one, board: wear(one.board, await kitOf(one.teamId, 'home')) };
      return { draft: own, back: '/training?view=tactics', save: async (draft: TacticDraft) => void (await saveTactic(supabase, one.teamId, draft, id)) };
    },
  });
  const library = '/training?view=tactics';
  let page;
  if (id || match) {
    page = found.isPending ? <LoadingSpinner size="md" message="Opening the tactic..." /> : found.data ? (
      <TacticBuilder key={id ?? match} first={found.data.draft} save={found.data.save} onLeave={() => navigate(found.data!.back)} leaveTo={match ? 'Match tactics' : 'Tactics'} />
    ) : (
      <EmptyNote title="This tactic couldn't be opened" action={<Button onClick={() => navigate(library)}>Go to tactics</Button>}>It may have been removed, or the connection dropped.</EmptyNote>
    );
  } else if (team) {
    page = home.isPending ? <LoadingSpinner size="md" /> : <TacticBuilder first={{ ...fresh, board: wear(fresh.board, home.data ?? null) }} save={async (draft) => void (await saveTactic(supabase, team, draft))} onLeave={() => navigate(library)} leaveTo="Tactics" />;
  } else page = <EmptyNote title="Pick a tactic first" action={<Button onClick={() => navigate(library)}>Go to tactics</Button>} />;
  return phone ? <MobileLayout headerTitle="Tactic" showTabs={false}>{page}</MobileLayout> : <SafeDashboardLayout>{page}</SafeDashboardLayout>;
}
