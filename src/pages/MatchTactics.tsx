import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { ArrowLeft, ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { MobileLayout } from '@/components/layout/MobileLayout';
import { EmptyNote, PageHeader } from '@/components/layout/PageHeader';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { TacticLibrary } from '@/components/tactics/TacticLibrary';
import { TacticStill } from '@/components/tactics/TacticStill';
import { TacticViewer } from '@/components/tactics/TacticViewer';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { pickedName } from '@/lib/playerNames';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { type TacticKit, wear } from '@/lib/tactics';
import { changeInMatch, FROM, type From, loadMatchPlan, type MatchPlan, type MatchTactic, orderInMatch, PLENTY, redrawInMatch, setFrom, takeFromMatch, toRedraw } from '@/lib/tactics-data';

function Item({ tactic, kit, first, onAct, onUp, onWatch, onChange }: { tactic: MatchTactic; kit: TacticKit; first: boolean; onAct: (work: () => Promise<void>) => Promise<boolean>; onUp: () => void; onWatch: () => void; onChange: () => void }) {
  const [message, setMessage] = useState(tactic.message);
  useEffect(() => setMessage(tactic.message), [tactic.message]);
  const save = () => {
    if (message.trim() !== tactic.message) void onAct(() => changeInMatch(supabase, tactic.id, { message }));
  };
  return (
    <li className="grid gap-4 rounded-lg bg-card p-3 sm:grid-cols-[180px_minmax(0,1fr)]">
      <TacticStill board={wear(tactic.board, kit)} className="rounded-md" />
      <div className="min-w-0 space-y-3">
        <h3 className="text-[17px] font-semibold leading-[22px]">{tactic.name}</h3>
        <label className="block space-y-1 text-[13px] text-muted-foreground">
          <span>Message</span>
          <Textarea rows={2} maxLength={600} value={message} onChange={(event) => setMessage(event.target.value)} onBlur={save} />
        </label>
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
          <span>
            <span className="block text-[15px] font-medium">Share with players and parents</span>
            <span className="block text-[13px] text-muted-foreground">{tactic.shared ? 'They can see this one' : 'Only coaches can see it'}</span>
          </span>
          <Switch checked={tactic.shared} aria-label={`Share ${tactic.name} with players and parents`} onCheckedChange={(shared) => void onAct(() => changeInMatch(supabase, tactic.id, { shared, message }))} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11" onClick={onWatch}>Watch</Button>
          <Button variant="outline" className="h-11" onClick={() => { save(); onChange(); }}>Change it</Button>
          <Button variant="ghost" className="h-11 w-11 p-0" disabled={first} aria-label={`Move ${tactic.name} up`} onClick={onUp}><ArrowUp className="h-4 w-4" aria-hidden="true" /></Button>
          <Button variant="ghost" className="h-11 text-destructive" onClick={() => void onAct(() => takeFromMatch(supabase, tactic.id))}>Take out</Button>
        </div>
      </div>
    </li>
  );
}

function Staff({ plan }: { plan: MatchPlan }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [watching, setWatching] = useState<MatchTactic | null>(null);
  const [asPlayer, setAsPlayer] = useState(false);
  const { tactics, lineup, event } = plan;
  const shared = tactics.filter((one) => one.shared);
  const act = async (work: () => Promise<void>) => {
    let done = true;
    try {
      await work();
    } catch (error) {
      done = false;
      logger.error('Match tactics not saved:', error);
      toast.error('Not saved. Check your connection and try again.');
    }
    await client.invalidateQueries({ queryKey: ['match-plan', event.id] });
    void client.invalidateQueries({ queryKey: ['match-has-tactics', event.id] });
    return done;
  };
  const up = (index: number) => {
    const ids = tactics.map((one) => one.id);
    ids.splice(index - 1, 0, ...ids.splice(index, 1));
    void act(() => orderInMatch(supabase, ids));
  };
  const shape = lineup?.shape.replace(/^1-/, '');
  const wrong = toRedraw(plan);
  // Drawings the coaches have changed are theirs, so they are pointed out and never redrawn for them.
  const own = lineup ? tactics.filter((one) => !one.redraws && one.shape !== lineup.shape) : [];
  if (asPlayer) {
    return (
      <div className="space-y-5">
        <Button variant="outline" className="h-11" onClick={() => setAsPlayer(false)}>Back to the coaches' view</Button>
        <p className="text-[15px] text-muted-foreground">{lineup ? "Names only show to players and parents if they can see the line-up." : 'Names show here once the team is picked.'}</p>
        <TacticViewer plan={plan} tactics={shared} />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button className="h-11" onClick={() => setAdding(true)}>Add a tactic</Button>
        {shared.length ? <Button variant="outline" className="h-11" onClick={() => setAsPlayer(true)}>See what players see</Button> : null}
      </div>
      {tactics.length === 0 ? (
        <EmptyNote title="No tactics for this match yet">Add how you want to play. Only coaches see it until you share it.</EmptyNote>
      ) : (
        <>
          <p className="text-[15px] text-muted-foreground">
            {shared.length ? `${shared.length} of ${tactics.length} shared with players and parents.` : 'Nothing is shared with players and parents yet.'}
            {shared.length > PLENTY ? ` ${PLENTY} is usually plenty for players to remember.` : ''}
            {shared.length ? ' The formation shows in a shared tactic, even when the line-up is hidden.' : ''}
          </p>
          {wrong.length ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/15 p-4">
              <p className="min-w-0 flex-1 basis-64 text-[15px]">Your line-up plays {shape}. {wrong.length === 1 ? `${wrong[0]!.name} is` : `${wrong.length} of these are`} drawn in another shape, so players' names can't go on.</p>
              <Button className="h-11" onClick={() => void act(() => redrawInMatch(supabase, plan))}>Redraw in {shape}</Button>
            </div>
          ) : null}
          <ul className="space-y-3">
            {tactics.map((tactic, index) => <Item key={tactic.id} tactic={tactic} kit={plan.kit} first={index === 0} onAct={act} onUp={() => up(index)} onWatch={() => setWatching(tactic)} onChange={() => navigate(`/tactic?match=${tactic.id}`)} />)}
          </ul>
          <label htmlFor="tactics-from" className="block max-w-sm space-y-1 text-[13px] text-muted-foreground">
            <span className="block">When players and parents see shared tactics</span>
            <select id="tactics-from" value={plan.from} onChange={(change) => void act(() => setFrom(supabase, event.id, change.target.value as From))} className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-base text-foreground">
              {FROM.map((one) => <option key={one.value} value={one.value}>{one.label}</option>)}
            </select>
          </label>
          {own.length ? <p className="text-[15px] text-muted-foreground">{own.map((one) => one.name).join(', ')}: you drew {own.length === 1 ? 'this' : 'these'} in another shape than your line-up's {shape}, so names stay off. Press Change it to move players, or add a ready-made one.</p> : null}
        </>
      )}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add a tactic</DialogTitle>
            <DialogDescription>Pick the shapes, then open one to watch it.</DialogDescription>
          </DialogHeader>
          <TacticLibrary match={{ eventId: event.id, teamId: event.teamId, format: plan.format, shape: lineup?.shape ?? tactics[0]?.shape ?? null, kit: plan.kit }} onAdded={() => setAdding(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!watching} onOpenChange={(on) => !on && setWatching(null)}>
        <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle className="sr-only">{watching?.name}</DialogTitle><DialogDescription className="sr-only">The tactic, playing</DialogDescription></DialogHeader>
          {watching ? <TacticViewer plan={plan} tactics={[watching]} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** A match's tactics: the staff add, word and share them; players and parents watch the ones that are shared. */
export default function MatchTactics() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const mobile = useMobileDetection();
  const { connectedPlayers, user } = useAuth();
  const eventId = params.get('event') ?? '';
  const own = (connectedPlayers ?? []).map((player) => player.id).sort();
  const read = useQuery({ queryKey: ['match-plan', eventId, user?.id, own], enabled: !!eventId && !!user, queryFn: () => loadMatchPlan(supabase, eventId, own, (player) => pickedName(player)), placeholderData: (before) => before });
  const plan = read.data;
  const body = read.isPending && eventId ? <LoadingSpinner size="md" /> : read.isError ? (
    <EmptyNote title="The tactics didn't load" action={<Button variant="outline" onClick={() => void read.refetch()}>Try again</Button>}>Check your connection.</EmptyNote>
  ) : !plan ? <EmptyNote title="This match can't be shown">It may have been removed, or it isn't one of yours.</EmptyNote> : plan.manages ? <Staff plan={plan} /> : plan.tactics.length ? <TacticViewer plan={plan} tactics={plan.tactics} /> : (
    <EmptyNote title="Nothing shared yet">The coaches haven't shared any tactics for this match.</EmptyNote>
  );
  const page = (
    <div className="space-y-5">
      <Button variant="ghost" className="-ml-3 h-11" onClick={() => navigate('/calendar')}><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Schedule</Button>
      <PageHeader title="Tactics" detail={plan ? [plan.event.opponent ? `v ${plan.event.opponent}` : plan.event.title, format(parseISO(plan.event.date.slice(0, 10)), 'EEEE d MMMM'), plan.event.startTime].filter(Boolean).join(' · ') : null} />
      {body}
    </div>
  );
  return mobile ? <MobileLayout headerTitle="Tactics" showTabs={false}>{page}</MobileLayout> : <SafeDashboardLayout>{page}</SafeDashboardLayout>;
}
