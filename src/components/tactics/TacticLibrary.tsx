import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { DrillPlayer } from '@/components/training/drill-board/DrillPlayer';
import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useChosenTeam } from '@/hooks/useChosenTeam';
import { supabase } from '@/integrations/supabase/client';
import { headlineOf } from '@/lib/event-scores';
import { logger } from '@/lib/logger';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { lineupKits } from '@/lib/phone-rules';
import { buildTactic, formatFor, readyFor, shapesFor, TACTIC_FORMATS, type TacticKit, wear } from '@/lib/tactics';
import { addToMatch, lastShape, loadTactics, removeTactic, type SavedTactic, type TacticDraft } from '@/lib/tactics-data';
import type { DatabaseEvent } from '@/types/event';
import { JobLines } from './JobLines';
import { TacticStill } from './TacticStill';

type Shown = TacticDraft & { key: string; savedId?: string };

function Choice({ id, label, value, options, onChange }: { id: string; label: string; value: string; options: { id: string; name: string }[]; onChange: (value: string) => void }) {
  return (
    <label htmlFor={id} className="space-y-1 text-[13px] text-muted-foreground">
      <span className="block">{label}</span>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="h-11 w-full rounded-lg border border-border bg-secondary px-3 text-base text-foreground">
        {options.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
      </select>
    </label>
  );
}

/** The team's next matches, to put a tactic straight into one. */
function AddToMatch({ teamId, onPick }: { teamId: string; onPick: (event: DatabaseEvent) => void }) {
  const today = format(new Date(), 'yyyy-MM-dd');
  const matches = useQuery({
    queryKey: ['matches-for-tactics', teamId, today],
    queryFn: async () => {
      const { data, error } = await supabase.from('events').select('id, team_id, title, opponent, date, event_type').eq('team_id', teamId).in('event_type', ['match', 'fixture', 'friendly']).gte('date', today).order('date').order('id').limit(8);
      if (error) throw error;
      return data as unknown as DatabaseEvent[];
    },
  });
  if (!matches.data?.length) return <p className="text-[15px] text-muted-foreground">{matches.isPending ? 'Looking for matches…' : matches.isError ? "The matches didn't load. Check your connection." : 'Add a match to the schedule, then add tactics to it.'}</p>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button className="h-11">Add to a match</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-[90vw]">
        {matches.data.map((event) => <DropdownMenuItem key={event.id} className="min-h-11" onSelect={() => onPick(event)}>{headlineOf(event)}, {format(parseISO(event.date.slice(0, 10)), 'd MMM')}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The nine ready-made tactics in the team's own shapes, and the ones the team has made. A page of its own in Training, and
 * with `match` the list a tactic is picked from for that match.
 */
export function TacticLibrary({ match, onAdded }: { match?: { eventId: string; teamId: string; format: string; shape: string | null; kit: TacticKit }; onAdded?: () => void }) {
  const chosen = useChosenTeam();
  const runs = useRunsTeam();
  const navigate = useNavigate();
  const client = useQueryClient();
  const running = chosen.teams.filter((team) => runs?.(team.id));
  const team = running.find((one) => one.id === chosen.team?.id) ?? running[0] ?? null;
  const teamId = match?.teamId ?? team?.id ?? '';
  const [size, setSize] = useState<string | null>(null);
  const [ours, setOurs] = useState<string | null>(match?.shape ?? null);
  const [theirs, setTheirs] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  // On its own page an open tactic is a step in the browser's history, so Back closes it and stays in Tactics.
  const wanted = match ? null : params.get('open');
  const pushed = useRef(false);
  const [picked, setPicked] = useState<Shown | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const game = size ?? formatFor(match?.format ?? team?.gameFormat);
  const shapes = shapesFor(game);
  const usual = useQuery({ queryKey: ['team-last-shape', teamId, game], enabled: !!teamId && !match, queryFn: () => lastShape(supabase, teamId, game) });
  const us = shapes.find((one) => one.id === ours)?.id ?? shapes.find((one) => one.id === usual.data)?.id ?? shapes[0]!.id;
  const them = shapes.find((one) => one.id === theirs)?.id ?? shapes[0]!.id;
  const designs = running.find((one) => one.id === teamId)?.kitDesigns;
  const kit = useMemo(() => match?.kit ?? lineupKits(designs, 'home'), [match?.kit, designs]);
  const ready = useMemo(() => readyFor(game).map(({ name, tactics }) => ({ name, tactics: tactics.map((one): Shown => ({ key: one.id, ready: one.id, against: them, name: one.name, message: one.message, jobs: one.jobs, format: game, shape: us, board: wear(buildTactic(one, game, us, them), kit) })) })), [game, us, them, kit]);
  const own = useQuery({ queryKey: ['tactics', teamId], enabled: !!teamId, queryFn: () => loadTactics(supabase, teamId) });
  const ownShown = (own.data ?? []).map((one: SavedTactic): Shown => ({ ...one, board: wear(one.board, kit), key: one.id, savedId: one.id }));

  const open = match ? picked : wanted ? (ready.flatMap((group) => group.tactics).find((one) => one.key === wanted) ?? ownShown.find((one) => one.key === wanted) ?? null) : null;
  const setOpen = (one: Shown | null) => {
    if (match) return setPicked(one);
    if (one) {
      pushed.current = true;
      return setParams({ view: 'tactics', open: one.key });
    }
    if (!wanted) return;
    if (pushed.current) navigate(-1);
    else setParams({ view: 'tactics' }, { replace: true });
    pushed.current = false;
  };

  if (!runs) return <LoadingSpinner size="md" />;
  if (!teamId) return <p className="text-muted-foreground">Tactics are for a team's coaches.</p>;

  const add = async (eventId: string, tactic: Shown) => {
    setBusy(true);
    try {
      await addToMatch(supabase, eventId, tactic);
      void client.invalidateQueries({ queryKey: ['match-plan', eventId] });
      toast.success('Added. Only coaches can see it until you share it.');
      if (match) setOpen(null);
      if (onAdded) onAdded();
      else navigate(`/match-tactics?event=${eventId}`);
    } catch (error) {
      logger.error('Tactic not added:', error);
      toast.error("The tactic wasn't added. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await removeTactic(supabase, id);
      setOpen(null);
      toast.success('Tactic removed');
    } catch (error) {
      logger.error('Tactic not removed:', error);
      toast.error("The tactic wasn't removed. Check your connection and try again.");
    }
    setRemoving(false);
    void client.invalidateQueries({ queryKey: ['tactics', teamId] });
  };
  const card = (one: Shown) => (
    <button key={one.key} type="button" onClick={() => setOpen(one)} className="overflow-hidden rounded-lg bg-card text-left transition-colors hover:bg-accent">
      <TacticStill board={one.board} />
      <span className="block p-3 text-[15px] font-semibold leading-5">{one.name}</span>
    </button>
  );
  const grid = 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4';
  const from = `team=${teamId}&size=${game}&ours=${us}&theirs=${them}`;
  return (
    <div className="space-y-7">
      {!match && running.length > 1 ? (
        <div className="max-w-sm"><Choice id="tactics-team" label="Team" value={teamId} options={running.map(({ id, name }) => ({ id, name }))} onChange={(id) => { chosen.choose(id); setSize(null); }} /></div>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 sm:max-w-2xl sm:grid-cols-3">
          <Choice id="tactics-size" label="Game" value={game} options={TACTIC_FORMATS.map((one) => ({ id: one, name: one }))} onChange={setSize} />
          <Choice id="tactics-ours" label="Our shape" value={us} options={shapes.map(({ id, name }) => ({ id, name }))} onChange={setOurs} />
          <Choice id="tactics-theirs" label="Their shape" value={them} options={shapes.map(({ id, name }) => ({ id, name }))} onChange={setTheirs} />
        </div>
        {match ? null : <Button className="h-11" onClick={() => navigate(`/tactic?${from}`)}>Draw your own</Button>}
      </div>
      <section className="space-y-3" aria-labelledby="own-tactics">
        <h2 id="own-tactics" className="font-display text-[22px] font-bold uppercase leading-7">Your team's own</h2>
        {own.data?.length ? (
          <div className={grid}>{ownShown.map(card)}</div>
        ) : (
          <p className="text-[15px] text-muted-foreground">{own.isPending ? 'Loading…' : own.isError ? "Your tactics didn't load. Check your connection and refresh." : 'None yet. Open one below and change it, or draw your own. Only your team\'s staff can see them.'}</p>
        )}
      </section>
      {ready.map(({ name, tactics }) => (
        <section key={name} className="space-y-3">
          <h2 className="font-display text-[22px] font-bold uppercase leading-7">{name}</h2>
          <div className={grid}>{tactics.map(card)}</div>
        </section>
      ))}

      <Dialog open={!!open} onOpenChange={(on) => !on && setOpen(null)}>
        <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
          {open ? (
            <>
              <DialogHeader>
                <DialogTitle>{open.name}</DialogTitle>
                <DialogDescription className="text-[17px] text-foreground">{open.message || 'No message yet.'}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-2">
                {match ? <Button className="h-11" disabled={busy} onClick={() => void add(match.eventId, open)}>Add to this match</Button> : <AddToMatch teamId={teamId} onPick={(event) => void add(event.id, open)} />}
                {match ? null : <Button variant="outline" className="h-11" onClick={() => navigate(open.savedId ? `/tactic?tactic=${open.savedId}` : `/tactic?ready=${open.ready}&${from}`)}>{open.savedId ? 'Change it' : 'Make my own version'}</Button>}
                {open.savedId && !match ? <Button variant="ghost" className="h-11 text-destructive" onClick={() => setRemoving(true)}>Remove</Button> : null}
              </div>
              <DrillPlayer key={open.key} board={open.board} autoPlay talk={{ about: open.message }} tactic={{ names: {}, mine: [] }} />
              <JobLines jobs={open.jobs} />
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      <AlertDialog open={removing} onOpenChange={setRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {open?.name}?</AlertDialogTitle>
            <AlertDialogDescription>It goes from your team's tactics for good. Matches it was added to keep their copy.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => open?.savedId && void remove(open.savedId)}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
