import { useQuery } from '@tanstack/react-query';
import { addDays, format, subDays } from 'date-fns';
import { CalendarPlus, ChevronRight } from 'lucide-react';

import type { EventAction } from '@/components/events/EventActionButtons';
import { EventCard, NextEvent } from '@/components/events/EventCard';
import { alreadyPlayed, comingUp, EventGrid, useEventCards } from '@/components/events/ScheduleList';
import { MyJoining } from '@/components/family/MyJoining';
import { MyNotices } from '@/components/family/MyNotices';
import { FamilyDashboard } from '@/components/family/FamilyToday';
import { EmptyNote, PageHeader, SectionHeading } from '@/components/layout/PageHeader';
import { Crest } from '@/components/layout/TeamPicker';
import { TripCard, TripReplies } from '@/components/trips/TripCard';
import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useSmartView } from '@/contexts/SmartViewContext';
import { useTeamContext } from '@/contexts/TeamContext';
import { supabase } from '@/integrations/supabase/client';
import { useTrips } from '@/hooks/useTrips';
import { isMatch } from '@/lib/event-scores';
import { everyRow } from '@/lib/every-row';
import { Link, useNavigate } from '@/lib/router-compat';
import { inCalendar, owedOn } from '@/lib/trips';
import type { DatabaseEvent } from '@/types/event';
import { getPersonalizedGreeting } from '@/utils/nameUtils';

const COLUMNS = 'id,team_id,title,description,date,start_time,end_time,location,latitude,longitude,notes,event_type,opponent,is_home,scores,meeting_time,kit_selection,teams,cost,pay_link,raising_for,raise_target,raise_total,created_at,updated_at';

const SeeAll = ({ to, children }: { to: string; children: string }) => (
  <Link to={to} className="flex items-center gap-1 rounded text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">{children}<ChevronRight className="h-4 w-4" aria-hidden /></Link>
);

/** The teams someone works with, each with the size of its squad. Pressing one makes it the team every page is about. */
function MyTeams() {
  const { teams } = useAuth();
  const { setCurrentTeam } = useTeamContext();
  const navigate = useNavigate();
  const ids = teams.map((team) => team.id).sort();
  const sizes = useQuery({
    queryKey: ['dashboard-player-count', ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const rows = await everyRow((from, to) => supabase.from('players').select('id, team_id').in('team_id', ids).neq('status', 'left').order('id').range(from, to));
      const found: Record<string, number> = {};
      for (const row of rows) found[row.team_id] = (found[row.team_id] ?? 0) + 1;
      return found;
    },
  });
  if (teams.length < 2) return null;
  return (
    <section aria-label="Your teams">
      <SectionHeading action={<SeeAll to="/teams">All teams</SeeAll>}>Your teams</SectionHeading>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {teams.slice(0, 8).map((team) => (
          <li key={team.id}>
            <button type="button" onClick={() => { setCurrentTeam(team); navigate('/players'); }} className="flex w-full items-center gap-3 rounded-lg bg-card p-3 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
              <Crest name={team.name} src={team.logoUrl} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-semibold leading-[22px]">{team.name}</span>
                <span className="block text-[13px] leading-[18px] text-muted-foreground">{[team.ageGroup, sizes.data ? `${sizes.data[team.id] ?? 0} players` : null].filter(Boolean).join(' · ')}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What is next for the teams someone works with, what follows, and how the last matches went. */
function TeamWeek() {
  const { teams } = useAuth();
  const { currentTeam, viewMode } = useTeamContext();
  const runs = useRunsTeam();
  const navigate = useNavigate();
  const ids = (viewMode === 'single' && currentTeam ? [currentTeam.id] : teams.map((team) => team.id)).sort();
  const today = new Date();
  const read = useQuery({
    queryKey: ['dashboard-events', ids, format(today, 'yyyy-MM-dd')],
    enabled: ids.length > 0,
    queryFn: () => everyRow((from, to) => supabase.from('events').select(COLUMNS).in('team_id', ids)
      .gte('date', format(subDays(today, 45), 'yyyy-MM-dd')).lte('date', format(addDays(today, 30), 'yyyy-MM-dd')).order('date').order('id').range(from, to)) as Promise<DatabaseEvent[]>,
  });
  const events = read.data ?? [];
  const coming = comingUp(events).slice(0, 5), results = alreadyPlayed(events).filter((event) => isMatch(event)).slice(0, 4);
  const act = (action: EventAction, event: DatabaseEvent) => navigate(action === 'gameday' ? `/game-day/${event.id}` : `/calendar?eventId=${event.id}&open=${action}`);
  const card = useEventCards([...coming, ...results], act);
  const [next, ...later] = coming;
  const day = format(today, 'yyyy-MM-dd');
  // One waiting for this person's reply is already at the top of the page.
  const trips = inCalendar(useTrips().data?.trips ?? [], ids, teams.map((team) => team.id))
    .filter((trip) => trip.status === 'shared' && trip.ends_on >= day && trip.starts_on <= format(addDays(today, 120), 'yyyy-MM-dd') && owedOn(trip, day).length === 0);
  if (ids.length === 0) return null;
  if (read.isPending) return <div className="space-y-3" aria-busy="true"><Skeleton className="h-44 rounded-(--radius-panel)" /><Skeleton className="h-28 rounded-lg" /></div>;
  if (read.isError) return <EmptyNote title="Your schedule didn't load" action={<Button variant="outline" onClick={() => void read.refetch()}>Try again</Button>}>Check your connection.</EmptyNote>;
  return (
    <>
      <section aria-label="Next up">
        <SectionHeading>Next up</SectionHeading>
        {next ? <NextEvent {...card(next)} /> : (
          <EmptyNote title="Nothing in the next month" action={ids.some((id) => runs?.(id)) ? <Button onClick={() => navigate('/calendar?add')}><CalendarPlus />Add event</Button> : null}>New matches and training appear here.</EmptyNote>
        )}
      </section>
      {later.length + trips.length ? (
        <section aria-label="Coming up">
          <SectionHeading action={<SeeAll to="/calendar">Full schedule</SeeAll>}>Coming up</SectionHeading>
          <EventGrid>{later.map((event) => <EventCard key={event.id} {...card(event)} />)}{trips.map((trip) => <TripCard key={trip.id} trip={trip} />)}</EventGrid>
        </section>
      ) : null}
      {results.length ? (
        <section aria-label="Recent results">
          <SectionHeading action={<SeeAll to="/analytics">Analytics</SeeAll>}>Recent results</SectionHeading>
          <EventGrid>{results.map((event) => <EventCard key={event.id} {...card(event)} />)}</EventGrid>
        </section>
      ) : null}
    </>
  );
}

/** Home on a computer, in the phone's order: what needs an answer, what is next, what is coming, how the last games went. */
export function SmartDashboardContent() {
  const { currentView } = useSmartView();
  const { teams, connectedPlayers, profile, user } = useAuth();
  const runs = useRunsTeam();
  const navigate = useNavigate();
  const name = getPersonalizedGreeting(profile?.name ? { name: profile.name } : null, user?.email);
  // A parent who also coaches sees one or the other, by what they chose to see Origin as.
  const family = connectedPlayers.length > 0 && (currentView === 'parent' || currentView === 'player');
  const adds = !family && teams.some((team) => runs?.(team.id));
  return (
    <div className="space-y-8">
      <PageHeader title={`Hello, ${name}`} detail={format(new Date(), 'EEEE d MMMM')} actions={adds ? <Button onClick={() => navigate('/calendar?add')}><CalendarPlus />Add event</Button> : null} />
      <MyJoining />
      <MyNotices />
      {family ? <FamilyDashboard /> : (
        <>
          <TripReplies />
          <TeamWeek />
          <MyTeams />
        </>
      )}
      {!family && connectedPlayers.length > 0 ? <FamilyDashboard tripsAbove /> : null}
      {teams.length === 0 && connectedPlayers.length === 0 ? <EmptyNote title="No team here yet">Choose a place in the menu, or ask your club to add you to a team.</EmptyNote> : null}
    </div>
  );
}
