import { fromRow } from '@/lib/gatherings';
import { everyRow } from '@/lib/every-row';
import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Dumbbell, ExternalLink, Plus } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { useCallUps } from '@/hooks/useCallUps';
import { teamsOrCallUps } from '@/lib/squad';
import { useNavigate, useSearchParams } from '@/lib/router-compat';
import { useTeamContext } from '@/contexts/TeamContext';
import { EventForm } from '@/components/events/EventForm';
import { EnhancedTeamSelectionManager } from '@/components/events/EnhancedTeamSelectionManager';
import { PostGameEditor } from '@/components/events/PostGameEditor';
import type { EventAction } from '@/components/events/EventActionButtons';
import { KindDot } from '@/components/events/KindKey';
import { MonthView } from '@/components/events/MonthView';
import { alreadyPlayed, comingUp, EventGrid, ScheduleList } from '@/components/events/ScheduleList';
import { EmptyNote, PageHeader, SectionHeading } from '@/components/layout/PageHeader';
import { TrainingPackView } from '@/components/training/TrainingPackView';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useTrips } from '@/hooks/useTrips';
import { headlineOf, kindOf } from '@/lib/event-scores';
import { inCalendar } from '@/lib/trips';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { DatabaseEvent } from '@/types/event';
import { GameFormat } from '@/types';
import { eventsService } from '@/services/eventsService';
import { IndividualTrainingService } from '@/services/individualTrainingService';

type View = 'coming' | 'over' | 'month';

export default function CalendarEvents() {
  const [events, setEvents] = useState<DatabaseEvent[]>([]);
  const [individualTrainingSessions, setIndividualTrainingSessions] = useState<any[]>([]);
  const [filteredEvents, setFilteredEvents] = useState<DatabaseEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [planning, setPlanning] = useState<DatabaseEvent | null>(null);
  const [deleting, setDeleting] = useState<DatabaseEvent | null>(null);
  const navigate = useNavigate();
  const [selectedEvent, setSelectedEvent] = useState<DatabaseEvent | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const [showTeamSelection, setShowTeamSelection] = useState(false);
  const [showPostGameEdit, setShowPostGameEdit] = useState(false);
  const [view, setView] = useState<View>('coming');
  const [selectedEventType, setSelectedEventType] = useState<string>('all');
  const { toast } = useToast();
  const { connectedPlayers, teams: authTeams, allTeams, clubs } = useAuth();
  const runsTeam = useRunsTeam();
  const { callUps, ready: callUpsReady } = useCallUps();
  const [searchParams, setSearchParams] = useSearchParams();
  // Chosen in the menu at the side.
  const { currentTeam, viewMode: teamViewMode } = useTeamContext();

  const addsEvents = (allTeams ?? authTeams ?? []).some((team) => runsTeam?.(team.id));

  // Derive selectedTeam from TeamContext
  const selectedTeam = teamViewMode === 'all' ? 'all' : currentTeam?.id || 'all';

  useEffect(() => {
    if (!callUpsReady) return;
    loadEvents();
    loadIndividualTrainingSessions();
  }, [authTeams, allTeams, connectedPlayers, teamViewMode, currentTeam?.id, callUps, callUpsReady]);

  useEffect(() => {
    filterEvents();
  }, [events, individualTrainingSessions, selectedTeam, selectedEventType]);

  // A club that plans its travel in another app is linked to it from here.
  const [performanceAppUrl, setPerformanceAppUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!clubs.length) return;
    void supabase
      .from('academies')
      .select('performance_app_url')
      .in(
        'club_id',
        clubs.map((club) => club.id),
      )
      .then(({ data }) => setPerformanceAppUrl(data?.find((row) => row.performance_app_url)?.performance_app_url ?? null));
  }, [clubs]);

  const loadEvents = async () => {
    try {
      // Determine which teams to query based on selectedTeam filter
      const allUserTeams = authTeams?.length ? authTeams : allTeams || [];

      let teamIds: string[];
      if (selectedTeam === 'all') {
        // Integrated view - all teams across all clubs
        teamIds = allUserTeams.map((team) => team.id);
      } else {
        // Single team selected - only query that team
        teamIds = [selectedTeam];
      }

      if (teamIds.length === 0) return;

      logger.log('Loading events for teams:', teamIds);

      // Limit to a rolling window: 6 months back → 12 months forward.
      // Without a date range this returns the entire event history for all teams.
      const now = new Date();
      const windowStart = new Date(now);
      windowStart.setMonth(windowStart.getMonth() - 6);
      const windowEnd = new Date(now);
      windowEnd.setMonth(windowEnd.getMonth() + 12);

      const eventData = (await everyRow((from, to) =>
        supabase
          .from('events')
          .select(
            'id,team_id,title,description,date,start_time,end_time,location,latitude,longitude,notes,event_type,opponent,is_home,game_format,game_duration,scores,player_of_match_id,coach_notes,staff_notes,training_notes,facility_id,facility_booking_id,meeting_time,total_minutes,teams,kit_selection,is_recurring,recurrence_pattern,recurrence_day_of_week,recurrence_end_date,recurrence_occurrences,recurring_group_id,cost,pay_link,raising_for,raise_target,raise_total,created_at,updated_at',
          )
          .or(
            teamsOrCallUps(
              teamIds,
              callUps.filter((call) => selectedTeam === 'all' || call.playerTeamId === selectedTeam),
            ),
          )
          .gte('date', windowStart.toISOString().split('T')[0])
          .lte('date', windowEnd.toISOString().split('T')[0])
          .order('date', { ascending: true })
          .order('id')
          .range(from, to),
      )) as DatabaseEvent[];
      logger.log('Loaded events:', eventData.length);
      setEvents(eventData);
    } catch (error: any) {
      logger.error('Error loading events:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to load events',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadIndividualTrainingSessions = async () => {
    try {
      if (!connectedPlayers || connectedPlayers.length === 0) {
        setIndividualTrainingSessions([]);
        return;
      }

      const currentDate = new Date();
      const startDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
      const endDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 2, 0);

      const sessions = await IndividualTrainingService.getCalendarTrainingSessions(
        connectedPlayers.map((p) => ({ id: p.id })),
        startDate.toISOString().split('T')[0] ?? '',
        endDate.toISOString().split('T')[0] ?? '',
      );

      logger.log('Loaded individual training sessions:', sessions.length);
      setIndividualTrainingSessions(sessions);
    } catch (error: any) {
      logger.error('Error loading individual training sessions:', error);
    }
  };

  const filterEvents = () => {
    let filtered = events;

    // Team filtering is now done at query level in loadEvents
    // Only filter by event type here
    if (selectedEventType !== 'all') {
      filtered = filtered.filter((event) => event.event_type === selectedEventType);
    }

    setFilteredEvents(filtered);
  };

  const act = (action: EventAction, event: DatabaseEvent) => {
    if (action === 'gameday') return navigate(`/game-day/${event.id}`);
    if (action === 'plan') return setPlanning(event);
    if (action === 'delete') return setDeleting(event);
    setSelectedEvent(event);
    if (action === 'edit') setShowEventForm(true);
    if (action === 'team') setShowTeamSelection(true);
    if (action === 'report') setShowPostGameEdit(true);
  };
  const addEvent = () => {
    setSelectedEvent(null);
    setShowEventForm(true);
  };

  // A link to one event, such as Training's next session, opens it for the people who run its team.
  const linkedEventId = searchParams.get('eventId') ?? searchParams.get('event');
  useEffect(() => {
    if (!linkedEventId || !runsTeam) return;
    const event = events.find((one) => one.id === linkedEventId);
    if (!event) return;
    // Home's buttons say which part of the event to open.
    const wanted = searchParams.get('open');
    setSearchParams({}, { replace: true });
    if (runsTeam(event.team_id) || wanted === 'plan' || wanted === 'team') act(wanted === 'edit' || wanted === 'report' || wanted === 'plan' || wanted === 'delete' ? wanted : 'team', event);
  }, [linkedEventId, events, runsTeam === null]);

  const adding = searchParams.get('add') !== null;
  useEffect(() => {
    if (!adding || !runsTeam) return;
    setSearchParams({}, { replace: true });
    if (addsEvents) addEvent();
  }, [adding, runsTeam === null, addsEvents]);

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await eventsService.deleteEvent(eventId);

      toast({ title: 'Event deleted' });

      loadEvents();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete event',
        variant: 'destructive',
      });
    }
  };

  const convertToEventFormat = (dbEvent: DatabaseEvent | null) => {
    if (!dbEvent) return null;

    return {
      id: dbEvent.id,
      teamId: dbEvent.team_id,
      title: dbEvent.title,
      description: dbEvent.description,
      date: dbEvent.date,
      startTime: dbEvent.start_time,
      endTime: dbEvent.end_time,
      location: dbEvent.location,
      notes: dbEvent.notes,
      type: dbEvent.event_type as 'training' | 'match' | 'fixture' | 'tournament' | 'festival' | 'social' | 'fundraising' | 'friendly',
      gathering: fromRow(dbEvent),
      opponent: dbEvent.opponent,
      isHome: dbEvent.is_home,
      gameFormat: dbEvent.game_format as GameFormat,
      gameDuration: dbEvent.game_duration,
      scores: dbEvent.scores,
      playerOfTheMatchId: dbEvent.player_of_match_id,
      coachNotes: dbEvent.coach_notes,
      staffNotes: dbEvent.staff_notes,
      trainingNotes: dbEvent.training_notes,
      facilityId: dbEvent.facility_id,
      facilityBookingId: dbEvent.facility_booking_id,
      meetingTime: dbEvent.meeting_time,
      totalMinutes: dbEvent.total_minutes,
      teams: dbEvent.teams,
      kitSelection: dbEvent.kit_selection as 'home' | 'away' | 'training',
      createdAt: dbEvent.created_at,
      updatedAt: dbEvent.updated_at,
      latitude: dbEvent.latitude,
      longitude: dbEvent.longitude,
    };
  };

  const handleFormSubmit = async (eventData: any) => {
    try {
      setLoading(true);

      if (selectedEvent) {
        await eventsService.updateEvent(
          {
            id: selectedEvent.id,
            ...eventData,
            team_id: eventData.teamId,
            event_type: eventData.type,
          },
          eventData.invitations,
        );

        toast({
          title: 'Success',
          description: 'Event updated successfully',
        });
      } else {
        await eventsService.createEvent(
          {
            ...eventData,
            team_id: eventData.teamId,
            event_type: eventData.type,
          },
          eventData.invitations,
        );

        toast({
          title: 'Success',
          description: 'Event created successfully',
        });
      }

      setShowEventForm(false);
      setSelectedEvent(null);
      loadEvents();
    } catch (error: any) {
      logger.error('Error submitting event:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to save event',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const teamName = selectedTeam === 'all' ? null : currentTeam?.name;
  const everyTeam = (allTeams?.length ? allTeams : authTeams ?? []).map((team) => team.id);
  const teamTrips = inCalendar(useTrips().data?.trips ?? [], selectedTeam === 'all' ? null : [selectedTeam], everyTeam);
  const eventTypes = Array.from(new Set([...events.map((event) => event.event_type), ...(teamTrips.length ? ['trip'] : [])]));
  const trips = selectedEventType === 'all' || selectedEventType === 'trip' ? teamTrips : [];
  const coming = comingUp(filteredEvents),
    over = alreadyPlayed(filteredEvents);
  const today = format(new Date(), 'yyyy-MM-dd');
  const tripsHere = trips.filter((trip) => (view === 'over' ? trip.ends_on < today : trip.ends_on >= today));
  const own = individualTrainingSessions.filter((session) => (view === 'over' ? session.date < today : session.date >= today));
  const nothing = addsEvents ? (
    <EmptyNote
      title={view === 'over' ? 'Nothing played yet' : 'Nothing coming up'}
      action={
        <Button onClick={addEvent}>
          <Plus />
          Add event
        </Button>
      }
    >
      Add a match or a training session and the squad is asked to reply.
    </EmptyNote>
  ) : (
    <EmptyNote title={view === 'over' ? 'Nothing played yet' : 'Nothing coming up'}>Matches and training appear here when the coach adds them.</EmptyNote>
  );

  return (
    <SafeDashboardLayout>
      <div className="space-y-6">
        <PageHeader
          title="Schedule"
          detail={loading ? null : [teamName ?? 'All teams', `${coming.length + trips.filter((trip) => trip.ends_on >= today).length} coming up`].join(' · ')}
          actions={
            addsEvents ? (
              <Button onClick={addEvent}>
                <Plus />
                Add event
              </Button>
            ) : null
          }
        />
        <Tabs value={view} onValueChange={(next) => setView(next as View)} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList aria-label="Which events">
              <TabsTrigger value="coming">Coming up</TabsTrigger>
              <TabsTrigger value="over">Past and results</TabsTrigger>
              <TabsTrigger value="month">Month</TabsTrigger>
            </TabsList>
            {eventTypes.length > 1 ? (
              <div role="group" aria-label="Kind of event" className="flex flex-wrap gap-2">
                {['all', ...eventTypes].map((type) => (
                  <Button key={type} size="sm" variant={selectedEventType === type ? 'outline' : 'ghost'} aria-pressed={selectedEventType === type} className="rounded-full" onClick={() => setSelectedEventType(type)}>
                    {type === 'all' ? 'Everything' : <><KindDot type={type} />{kindOf(type)}</>}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          <TabsContent value={view} className="mt-0 space-y-8">
            {loading ? (
              <div className="grid h-64 place-items-center">
                <LoadingSpinner />
              </div>
            ) : view === 'month' ? (
              <MonthView events={filteredEvents} trips={trips} onAction={act} />
            ) : (
              <>
                {(view === 'over' ? over : coming).length + tripsHere.length ? <ScheduleList key={`${view} ${selectedEventType}`} events={filteredEvents} trips={trips} when={view} onAction={act} /> : own.length ? null : nothing}
                {performanceAppUrl && view === 'coming' && coming.some((event) => event.event_type === 'travel') ? (
                  <section aria-label="Trip details">
                    <SectionHeading>Trip details</SectionHeading>
                    <div className="flex flex-wrap gap-2">
                      {coming
                        .filter((event) => event.event_type === 'travel')
                        .map((event) => (
                          <Button key={event.id} asChild variant="outline">
                            <a href={`${performanceAppUrl.replace(/\/$/, '')}/travel/${event.id}`} target="_blank" rel="noopener noreferrer">
                              {event.title}
                              <ExternalLink />
                            </a>
                          </Button>
                        ))}
                    </div>
                  </section>
                ) : null}
                {own.length && (selectedEventType === 'all' || selectedEventType === 'training') ? (
                  <section aria-label="Training on their own">
                    <SectionHeading>Training on their own</SectionHeading>
                    <EventGrid>
                      {own.map((session) => (
                        <div key={session.id} className="flex items-center gap-3 rounded-lg bg-card p-3">
                          <Dumbbell className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                          <div className="min-w-0">
                            <p className="truncate text-[17px] font-semibold leading-[22px]">{session.title}</p>
                            <p className="text-[13px] leading-[18px] text-muted-foreground">
                              {[format(parseISO(session.date), 'EEE d MMM'), session.start_time?.slice(0, 5), session.duration_minutes ? `${session.duration_minutes} min` : null, session.location]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        </div>
                      ))}
                    </EventGrid>
                  </section>
                ) : null}
              </>
            )}
          </TabsContent>
        </Tabs>

        {/* Modals */}
        <Dialog
          open={showEventForm}
          onOpenChange={(open) => {
            setShowEventForm(open);
            if (!open) setSelectedEvent(null);
          }}
        >
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedEvent ? 'Edit event' : 'Add an event'}</DialogTitle>
            </DialogHeader>
            <EventForm
              event={convertToEventFormat(selectedEvent)}
              onSubmit={handleFormSubmit}
              onCancel={() => {
                setShowEventForm(false);
                setSelectedEvent(null);
              }}
            />
          </DialogContent>
        </Dialog>

        {/* Team Selection Overlay */}
        {selectedEvent && (
          <EnhancedTeamSelectionManager
            event={selectedEvent}
            isOpen={showTeamSelection}
            onClose={() => {
              setShowTeamSelection(false);
              setSelectedEvent(null);
            }}
          />
        )}

        <Dialog
          open={showPostGameEdit}
          onOpenChange={(open) => {
            setShowPostGameEdit(open);
            if (!open) setSelectedEvent(null);
          }}
        >
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Match report{selectedEvent ? `: ${headlineOf(selectedEvent)}` : ''}</DialogTitle>
            </DialogHeader>
            {selectedEvent && (
              <PostGameEditor
                eventId={selectedEvent.id}
                isOpen={true}
                onClose={() => {
                  setShowPostGameEdit(false);
                  setSelectedEvent(null);
                  loadEvents();
                }}
              />
            )}
          </DialogContent>
        </Dialog>

        {planning ? <TrainingPackView event={planning} onClose={() => setPlanning(null)} /> : null}

        <AlertDialog
          open={deleting !== null}
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this event?</AlertDialogTitle>
              <AlertDialogDescription>
                {deleting ? `${headlineOf(deleting)}, ${format(parseISO(deleting.date.slice(0, 10)), 'EEEE d MMMM')}. Its replies, team and report go with it. This can't be undone.` : ''}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (deleting) void handleDeleteEvent(deleting.id);
                  setDeleting(null);
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </SafeDashboardLayout>
  );
}
