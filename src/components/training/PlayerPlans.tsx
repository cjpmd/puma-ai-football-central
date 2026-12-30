import { useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, ChevronDown, Circle, MoreHorizontal } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { SessionExecutionMode } from '@/components/individual-training/SessionExecutionMode';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { shownName } from '@/lib/playerNames';
import { deletePlan, inOrder, markSession, type PlanSession, type PlayerPlan, putPlanAway } from '@/lib/player-plans';
import { DrillDetailModal } from './drill-library/DrillDetailModal';
import type { DrillWithRelations } from './drill-library/types';
import { useDrillLibrary } from './drill-library/useDrillLibrary';
import { NewPlanDialog } from './NewPlanDialog';
import { NewSessionDialog } from './NewSessionDialog';
import { usePlayerPlans } from './usePlayerPlans';
import type { TrainingPlayer } from './useTrainingPlayers';

const PLACE: Record<string, string> = { home: 'At home', pitch: 'On a pitch', gym: 'In the gym' };
const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const day = (date: string) => format(parseISO(date), 'EEE d MMM');
const when = (session: PlanSession) => (session.plannedDate ? day(session.plannedDate) : session.weekday === null ? null : (WEEKDAYS[session.weekday] ?? null));
const lineFor = (session: PlanSession) => [when(session), session.minutes ? `${session.minutes} min` : null, PLACE[session.location] ?? null].filter(Boolean).join(' · ');

function Fold({ label, detail, children }: { label: string; detail?: string | undefined; children: ReactNode }) {
  return (
    <Collapsible className="border-t border-white/10">
      <CollapsibleTrigger className="group flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left text-white">
        <span>
          {label}
          {detail ? <span className="block text-sm text-muted-foreground group-data-[state=open]:hidden">{detail}</span> : null}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="pb-3">{children}</CollapsibleContent>
    </Collapsible>
  );
}

/** One player's training: for each plan the session to do next, with the rest folded away. */
export function PlayerPlans({ player }: { player: TrainingPlayer }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = usePlayerPlans([player.id]);
  const drills = useDrillLibrary((data?.length ?? 0) > 0);
  const [creating, setCreating] = useState(false);
  const [addingTo, setAddingTo] = useState<PlayerPlan | null>(null);
  const [removing, setRemoving] = useState<PlayerPlan | null>(null);
  const [timing, setTiming] = useState<string | null>(null);
  const [reading, setReading] = useState<DrillWithRelations | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const plans = data ?? [];
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['player-plans'] });

  const mark = async (session: PlanSession, done: boolean) => {
    setSaving(session.id);
    try {
      await markSession(supabase, session.id, player.id, done);
      await queryClient.invalidateQueries({ queryKey: ['player-plans'] });
      if (done) toast.success(`${session.title} done`, { action: { label: 'Undo', onClick: () => void mark(session, false) } });
    } catch (error) {
      logger.error('Error marking a session:', error);
      toast.error("That wasn't saved. Try again.");
    } finally {
      setSaving(null);
    }
  };
  const change = async (work: Promise<boolean>, said: string) => {
    try {
      if (await work) toast.success(said);
      else toast.error("Only the coach who set this plan, or the player's family, can change it.");
      refresh();
    } catch (error) {
      logger.error('Error changing a plan:', error);
      toast.error("That wasn't saved. Try again.");
    }
  };

  const drillList = (session: PlanSession) =>
    session.drills.map((drill, index) => {
      const known = drills.data?.find((one) => one.id === drill.id);
      return known ? (
        <button key={index} type="button" onClick={() => setReading(known)} className="block min-h-10 text-left text-primary hover:underline">
          {drill.name}
        </button>
      ) : (
        <p key={index} className="flex min-h-10 items-center text-white">
          {drill.name}
        </p>
      );
    });
  const row = (session: PlanSession) => {
    const done = session.doneOn !== null;
    return (
      <div key={session.id} className="flex items-start gap-2 border-t border-white/10 py-2 first:border-t-0">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={session.title}
          disabled={saving !== null}
          onClick={() => void mark(session, !done)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
        >
          {done ? <CheckCircle2 className="h-6 w-6 text-success" aria-hidden="true" /> : <Circle className="h-6 w-6 text-muted-foreground" aria-hidden="true" />}
        </button>
        <details className="min-w-0 flex-1 py-1">
          <summary className="cursor-pointer list-none">
            <span className="block font-medium text-white">{session.title}</span>
            <span className="block text-sm text-muted-foreground">{done ? `Done ${day(session.doneOn!)}` : lineFor(session)}</span>
          </summary>
          {session.description ? <p className="mt-1 text-sm text-white/85">{session.description}</p> : null}
          <div className="text-sm">{drillList(session)}</div>
        </details>
      </div>
    );
  };

  if (isLoading) return <LoadingSpinner size="md" message="Loading plans..." />;
  if (isError) {
    return (
      <div className="space-y-3 text-white">
        <p>The plans couldn't be loaded.</p>
        <Button variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div className="max-w-2xl space-y-8">
      {plans.length === 0 ? <p className="text-muted-foreground">No training plan yet. A plan is a few sessions to do away from the team, with a tick for each one done.</p> : null}
      {plans.map((plan) => {
        const { next, later, done } = inOrder(plan.sessions);
        const total = plan.sessions.length;
        return (
          <section key={plan.id} aria-label={plan.title}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-white">{plan.title}</h3>
                <p className="text-sm text-muted-foreground">
                  {total > 0 ? `${done.length} of ${total} done · until` : 'Until'} {day(plan.endDate)}
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-11 w-11 p-0" aria-label={`Change ${plan.title}`}>
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setAddingTo(plan)}>Add a session</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => void change(putPlanAway(supabase, plan.id), 'Plan put away')}>Put this plan away</DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setRemoving(plan)}>
                    Delete this plan
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${done.length} of ${total} sessions done`}>
              <div className="h-full rounded-full bg-success" style={{ width: `${total > 0 ? (100 * done.length) / total : 0}%` }} />
            </div>

            {next ? (
              <Card className="my-4 p-5">
                <p className="text-sm font-semibold text-primary">Next</p>
                <p className="text-lg font-semibold">{next.title}</p>
                <p className="text-sm text-muted-foreground">{lineFor(next)}</p>
                {next.description ? <p className="mt-3 whitespace-pre-line">{next.description}</p> : null}
                {next.drills.length > 0 ? <div className="mt-2">{drillList(next)}</div> : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button className="h-11 flex-1" disabled={saving !== null} onClick={() => void mark(next, true)}>
                    Mark as done
                  </Button>
                  <Button variant="outline" className="h-11" onClick={() => setTiming(next.id)}>
                    Use the timer
                  </Button>
                </div>
              </Card>
            ) : total > 0 ? (
              <p className="my-4 text-white">Every session is done. Well played.</p>
            ) : (
              <Button variant="outline" className="my-4 h-11" onClick={() => setAddingTo(plan)}>
                Add the first session
              </Button>
            )}

            {later.length > 0 ? (
              <Fold label={`${later.length} more to do`} detail={`Then ${later[0]!.title}`}>
                {later.map(row)}
              </Fold>
            ) : null}
            {done.length > 0 ? <Fold label={`${done.length} done`}>{done.map(row)}</Fold> : null}
            {plan.objective || plan.focusAreas.length > 0 ? (
              <Fold label="About this plan">
                {plan.objective ? <p className="whitespace-pre-line text-white">{plan.objective}</p> : null}
                <p className="mt-1 text-sm text-muted-foreground">
                  {[plan.setBy === 'coach' ? 'Set by the coach' : 'Own plan', `From ${day(plan.startDate)}`, plan.weeklySessions ? `${plan.weeklySessions} a week` : null, plan.focusAreas.join(', ') || null].filter(Boolean).join(' · ')}
                </p>
              </Fold>
            ) : null}
          </section>
        );
      })}
      <Button variant={plans.length === 0 ? 'default' : 'outline'} className="h-11" onClick={() => setCreating(true)}>
        {plans.length === 0 ? 'Start a plan' : 'New plan'}
      </Button>

      <NewPlanDialog open={creating} onOpenChange={setCreating} players={[player]} onCreated={refresh} />
      <NewSessionDialog plan={addingTo} onClose={() => setAddingTo(null)} onAdded={refresh} />
      <DrillDetailModal drill={reading} open={reading !== null} onOpenChange={(open) => !open && setReading(null)} />
      {timing ? (
        <SessionExecutionMode
          sessionId={timing}
          open
          onOpenChange={(open) => {
            if (open) return;
            setTiming(null);
            refresh();
          }}
        />
      ) : null}
      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {removing?.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its sessions and everything {shownName(player)} has done in it go too, and can't be brought back. To keep them, put the plan away instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => removing && void change(deletePlan(supabase, removing.id), 'Plan deleted')}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
