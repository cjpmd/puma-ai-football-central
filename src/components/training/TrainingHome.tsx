import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import { ArrowLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useAuth } from '@/contexts/AuthContext';
import { useTeamContext } from '@/contexts/TeamContext';
import { supabase } from '@/integrations/supabase/client';
import { shownName } from '@/lib/playerNames';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { BulkPlanActions } from './BulkPlanActions';
import { TacticLibrary } from '@/components/tactics/TacticLibrary';
import { DrillCreator } from './DrillCreator';
import { DrillLibraryBrowser } from './drill-library/DrillLibraryBrowser';
import { NewPlanDialog } from './NewPlanDialog';
import { PlayerPlanList } from './PlayerPlanList';
import { PlayerPlans } from './PlayerPlans';
import { useTrainingPlayers } from './useTrainingPlayers';

const dayOf = (date: string) => {
  const day = parseISO(date);
  return isToday(day) ? 'Today' : isTomorrow(day) ? 'Tomorrow' : format(day, 'EEEE d MMMM');
};

/** The team's next training in the calendar, with the size of its plan. */
function useNextSession() {
  const { teams, allTeams } = useAuth();
  const { currentTeam, viewMode } = useTeamContext();
  const every = (allTeams?.length ? allTeams : teams) ?? [];
  const wanted = viewMode === 'single' && currentTeam ? every.filter((team) => team.id === currentTeam.id) : every;
  const ids = wanted.map((team) => team.id).sort();
  const today = format(new Date(), 'yyyy-MM-dd');
  const found = useQuery({
    queryKey: ['next-training', ids, today],
    enabled: ids.length > 0,
    queryFn: async () => {
      const event = await supabase
        .from('events')
        .select('id, title, date, start_time, location, team_id')
        .eq('event_type', 'training')
        .in('team_id', ids)
        .gte('date', today)
        .order('date')
        .order('start_time')
        .limit(1)
        .maybeSingle();
      if (event.error) throw event.error;
      if (!event.data) return null;
      const plan = await supabase.from('training_sessions').select('training_session_drills(duration_minutes)').eq('event_id', event.data.id).limit(1).maybeSingle();
      const drills = plan.data?.training_session_drills ?? [];
      return { ...event.data, drills: drills.length, minutes: drills.reduce((sum, drill) => sum + drill.duration_minutes, 0) };
    },
  });
  return { session: found.data, loading: found.isLoading, hasTeam: ids.length > 0, teamName: ids.length > 1 ? (wanted.find((team) => team.id === found.data?.team_id)?.name ?? null) : null };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-display text-[22px] font-bold uppercase leading-7">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Training, the same on the desktop and the mobile site: the team's next session, what each player does next, and the
 * way to the drills and tactics. `?player=` opens one player's plans, `?view=drills` the drill library and `?view=tactics` the
 * tactics, so each can be linked to.
 */
export function TrainingHome({ heading = true }: { heading?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { players, runsATeam, loading } = useTrainingPlayers();
  const { session, loading: finding, hasTeam, teamName } = useNextSession();
  const [creating, setCreating] = useState(false);
  const [fromTemplate, setFromTemplate] = useState(false);
  const [newDrill, setNewDrill] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['player-plans'] });
  const playerId = params.get('player');
  const player = players.find((one) => one.id === playerId);
  const drills = params.get('view') === 'drills';

  const back = (
    <Button variant="ghost" className="-ml-3 h-11" onClick={() => setParams({})}>
      <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
      Training
    </Button>
  );
  const drillForm = newDrill ? <DrillCreator open={newDrill} onOpenChange={setNewDrill} /> : null;

  if (playerId) {
    return (
      <div className="space-y-4">
        {back}
        {player ? (
          <>
            <h1 className="text-[40px] leading-[46px]">{shownName(player)}'s training</h1>
            <PlayerPlans key={player.id} player={player} />
          </>
        ) : loading ? (
          <LoadingSpinner size="md" />
        ) : (
          <p className="text-muted-foreground">This player's training isn't shared with you.</p>
        )}
      </div>
    );
  }
  if (params.get('view') === 'tactics') {
    return (
      <div className="space-y-4">
        {back}
        <h1 className="text-[40px] uppercase leading-[46px]">Tactics</h1>
        <TacticLibrary />
      </div>
    );
  }
  if (drills) {
    return (
      <div className="space-y-4">
        {back}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[40px] uppercase leading-[46px]">Drill library</h1>
          {runsATeam ? (
            <div className="flex flex-wrap gap-2">
              <Button className="h-11" onClick={() => navigate('/drill-builder')}>
                Draw a drill
              </Button>
              <Button variant="outline" className="h-11" onClick={() => setNewDrill(true)}>
                Add a video or link
              </Button>
            </div>
          ) : null}
        </div>
        <DrillLibraryBrowser canBuild={runsATeam} />
        {drillForm}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {heading || runsATeam ? (
        <div className="flex items-center justify-between gap-3">
          {heading ? <h1 className="text-[40px] uppercase leading-[46px]">Training</h1> : <span />}
          {runsATeam ? (
            <div className="flex gap-2">
              <Button className="h-11" onClick={() => setCreating(true)}>
                New plan
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="h-11 w-11 p-0" aria-label="More">
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setFromTemplate(true)}>Plans from a template</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => navigate('/drill-builder')}>Draw a drill</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setNewDrill(true)}>Add a drill video or link</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ) : null}
        </div>
      ) : null}

      {hasTeam ? (
        <Section title="Next session">
          {session ? (
            <Card className="overflow-hidden">
              <button type="button" onClick={() => navigate(`/calendar?eventId=${session.id}`)} className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-accent">
                <span className="w-11 shrink-0 text-center">
                  <span className="block font-display text-[13px] font-semibold uppercase leading-4 text-muted-foreground">{format(parseISO(session.date), 'MMM')}</span>
                  <span className="block font-display text-[28px] font-bold leading-8 tabular-nums">{format(parseISO(session.date), 'd')}</span>
                </span>
                <span className="w-1 self-stretch rounded-full bg-primary" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{[session.title, teamName].filter(Boolean).join(', ')}</span>
                  <span className="block text-sm">{[dayOf(session.date), session.start_time?.slice(0, 5)].filter(Boolean).join(' at ')}</span>
                  {session.location ? <span className="block truncate text-sm text-muted-foreground">{session.location}</span> : null}
                  <span className="block text-sm text-muted-foreground">
                    {session.drills > 0 ? `${session.drills} ${session.drills === 1 ? 'drill' : 'drills'} planned, ${session.minutes} min` : runsATeam ? 'No drills planned yet' : null}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </Card>
          ) : finding ? (
            <div className="h-24 animate-pulse rounded-lg bg-white/[0.06]" />
          ) : (
            <p className="text-muted-foreground">No training in the calendar yet.</p>
          )}
        </Section>
      ) : null}

      {players.length > 0 || loading ? (
        <Section title="Player plans">{players.length > 0 ? <PlayerPlanList players={players} onOpen={(one) => setParams({ player: one.id })} /> : <LoadingSpinner size="md" />}</Section>
      ) : null}

      <Section title="Drills">
        <button
          type="button"
          onClick={() => setParams({ view: 'drills' })}
          className="flex min-h-16 w-full items-center gap-4 rounded-lg bg-card px-4 py-3 text-left transition-colors hover:bg-accent"
        >
          <span className="flex-1">
            <span className="block font-semibold text-white">Drill library</span>
            <span className="block text-sm text-muted-foreground">Search by name or subject, and watch</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </button>
      </Section>

      {runsATeam ? (
        <Section title="Tactics">
          <button type="button" onClick={() => setParams({ view: 'tactics' })} className="flex min-h-16 w-full items-center gap-4 rounded-lg bg-card px-4 py-3 text-left transition-colors hover:bg-accent">
            <span className="flex-1">
              <span className="block font-semibold text-white">Tactics</span>
              <span className="block text-sm text-muted-foreground">Our shape, the press and set pieces, ready to add to a match</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </button>
        </Section>
      ) : null}

      <NewPlanDialog open={creating} onOpenChange={setCreating} players={players.filter((one) => one.asCoach)} onCreated={refresh} />
      <Dialog open={fromTemplate} onOpenChange={setFromTemplate}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Plans from a template</DialogTitle>
            <DialogDescription>Give the same plan to several players, or save one to use again.</DialogDescription>
          </DialogHeader>
          <BulkPlanActions
            players={players.filter((one) => one.asCoach)}
            onPlanCreated={() => {
              setFromTemplate(false);
              refresh();
            }}
          />
        </DialogContent>
      </Dialog>
      {drillForm}
    </div>
  );
}
