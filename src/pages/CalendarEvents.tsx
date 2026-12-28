import { everyRow } from '@/lib/every-row';
import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Calendar, Grid3X3, List, Plus, Clock, Plane, ExternalLink } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { useCallUps } from '@/hooks/useCallUps';
import { teamsOrCallUps } from '@/lib/squad';
import { useClubContext } from '@/contexts/ClubContext';
import { useSearchParams } from '@/lib/router-compat';
import { useTeamContext } from '@/contexts/TeamContext';
import { EventForm } from '@/components/events/EventForm';
import { EnhancedTeamSelectionManager } from '@/components/events/EnhancedTeamSelectionManager';
import { PostGameEditor } from '@/components/events/PostGameEditor';
import { EventsGridView } from '@/components/events/EventsGridView';
import { CalendarGridView } from '@/components/events/CalendarGridView';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { DatabaseEvent } from '@/types/event';
import { GameFormat } from '@/types';
import { eventsService } from '@/services/eventsService';
import { IndividualTrainingService } from '@/services/individualTrainingService';

type CalendarViewMode = 'grid' | 'calendar' | 'list';

export default function CalendarEvents() {
  const [events, setEvents] = useState<DatabaseEvent[]>([]);
  const [individualTrainingSessions, setIndividualTrainingSessions] = useState<any[]>([]);
  const [filteredEvents, setFilteredEvents] = useState<DatabaseEvent[]>([]);
  const [filteredIndividualSessions, setFilteredIndividualSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [performanceAppUrl, setPerformanceAppUrl] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<DatabaseEvent | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const [showTeamSelection, setShowTeamSelection] = useState(false);
  const [showPostGameEdit, setShowPostGameEdit] = useState(false);
  const [calendarViewMode, setCalendarViewMode] = useState<CalendarViewMode>('grid');
  const [selectedEventType, setSelectedEventType] = useState<string>('all');
  const { toast } = useToast();
  const { connectedPlayers, teams: authTeams, allTeams, clubs } = useAuth();
  const runsTeam = useRunsTeam();
  const { callUps, ready: callUpsReady } = useCallUps();
  const [searchParams, setSearchParams] = useSearchParams();
  const { filteredTeams: teams } = useClubContext();
  const { currentTeam, viewMode: teamViewMode, setCurrentTeam, setViewMode: setTeamViewMode, availableTeams } = useTeamContext();

  const addsEvents = (allTeams ?? authTeams ?? []).some((team) => runsTeam?.(team.id));

  // Derive selectedTeam from TeamContext
  const selectedTeam = teamViewMode === 'all' ? 'all' : (currentTeam?.id || 'all');

  // Handle team selection change - update TeamContext
  const handleTeamFilterChange = (value: string) => {
    if (value === 'all') {
      setTeamViewMode('all');
    } else {
      const team = availableTeams.find(t => t.id === value) || (authTeams?.length ? authTeams : allTeams || []).find(t => t.id === value);
      if (team) {
        setCurrentTeam(team);
      }
    }
  };

  useEffect(() => {
    if (!callUpsReady) return;
    loadEvents();
    loadIndividualTrainingSessions();
  }, [authTeams, allTeams, connectedPlayers, teamViewMode, currentTeam?.id, callUps, callUpsReady]);

  useEffect(() => {
    filterEvents();
  }, [events, individualTrainingSessions, selectedTeam, selectedEventType]);

  useEffect(() => {
    const clubIds = clubs?.map(c => c.id) ?? [];
    if (clubIds.length === 0) return;
    (async () => {
      const { data } = await supabase
        .from('academies')
        .select('performance_app_url')
        .in('club_id', clubIds);
      const url = (data ?? [])
        .map((row: any) => row.performance_app_url as string | null | undefined)
        .find(u => !!u) ?? null;
      setPerformanceAppUrl(url ?? null);
    })();
  }, [clubs]);

  const loadEvents = async () => {
    try {
      // Determine which teams to query based on selectedTeam filter
      const allUserTeams = authTeams?.length ? authTeams : allTeams || [];
      
      let teamIds: string[];
      if (selectedTeam === 'all') {
        // Integrated view - all teams across all clubs
        teamIds = allUserTeams.map(team => team.id);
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

      const eventData = await everyRow((from, to) => supabase
        .from('events')
        .select('id,team_id,title,description,date,start_time,end_time,location,latitude,longitude,notes,event_type,opponent,is_home,game_format,game_duration,scores,player_of_match_id,coach_notes,staff_notes,training_notes,facility_id,facility_booking_id,meeting_time,total_minutes,teams,kit_selection,is_recurring,recurrence_pattern,recurrence_day_of_week,recurrence_end_date,recurrence_occurrences,recurring_group_id,created_at,updated_at')
        .or(teamsOrCallUps(teamIds, callUps.filter((call) => selectedTeam === 'all' || call.playerTeamId === selectedTeam)))
        .gte('date', windowStart.toISOString().split('T')[0])
        .lte('date', windowEnd.toISOString().split('T')[0])
        .order('date', { ascending: true })
        .order('id')
        .range(from, to)) as DatabaseEvent[];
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
        connectedPlayers.map(p => ({ id: p.id })),
        startDate.toISOString().split('T')[0] ?? '',
        endDate.toISOString().split('T')[0] ?? ''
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
      filtered = filtered.filter(event => event.event_type === selectedEventType);
    }

    setFilteredEvents(filtered);
  };

  const handleEditEvent = (event: DatabaseEvent) => {
    setSelectedEvent(event);
    setShowEventForm(true);
  };

  const handleTeamSelection = (event: DatabaseEvent) => {
    setSelectedEvent(event);
    setShowTeamSelection(true);
  };

  // A link to one event, such as Training's next session, opens it for the people who run its team.
  const linkedEventId = searchParams.get('eventId') ?? searchParams.get('event');
  useEffect(() => {
    if (!linkedEventId || !runsTeam) return;
    const event = events.find((one) => one.id === linkedEventId);
    if (!event) return;
    setSearchParams({}, { replace: true });
    if (runsTeam(event.team_id)) handleTeamSelection(event);
  }, [linkedEventId, events, runsTeam === null]);

  const handlePostGameEdit = (event: DatabaseEvent) => {
    setSelectedEvent(event);
    setShowPostGameEdit(true);
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await eventsService.deleteEvent(eventId);
      
      toast({
        title: 'Success',
        description: 'Event deleted successfully',
      });
      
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
      type: dbEvent.event_type as 'training' | 'match' | 'fixture' | 'tournament' | 'festival' | 'social' | 'friendly',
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
      longitude: dbEvent.longitude
    };
  };

  const handleFormSubmit = async (eventData: any) => {
    try {
      setLoading(true);
      
      if (selectedEvent) {
        await eventsService.updateEvent({
          id: selectedEvent.id,
          ...eventData,
          team_id: eventData.teamId,
          event_type: eventData.type,
        }, eventData.invitations);
        
        toast({
          title: 'Success',
          description: 'Event updated successfully',
        });
      } else {
        await eventsService.createEvent({
          ...eventData,
          team_id: eventData.teamId,
          event_type: eventData.type,
        }, eventData.invitations);
        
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

  if (loading) {
    return (
      <SafeDashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto mb-4"></div>
            <p>Loading events...</p>
          </div>
        </div>
      </SafeDashboardLayout>
    );
  }

  const travelEvents = filteredEvents.filter(e => e.event_type === 'travel');
  const regularEvents = filteredEvents.filter(e => e.event_type !== 'travel');

  const eventTypes = Array.from(new Set([...events.map(e => e.event_type), 'individual_training']));

  const currentMonth = format(new Date(), 'MMMM yyyy');
  const currentMonthEvents = events.filter(event => {
    const eventDate = new Date(event.date);
    const currentDate = new Date();
    return eventDate.getMonth() === currentDate.getMonth() && 
           eventDate.getFullYear() === currentDate.getFullYear();
  });

  const upcomingEvents = events.filter(event => new Date(event.date) >= new Date())
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const nextEvent = upcomingEvents[0];

  return (
    <SafeDashboardLayout>
      <div className="space-y-6">
        {/* Enhanced Header with Month Display */}
        <Card className="bg-gradient-to-r from-primary/5 to-secondary/5 border-primary/20">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <CardTitle className="flex items-center gap-3 text-2xl">
                  <Calendar className="h-7 w-7 text-primary" />
                  Calendar & Events
                </CardTitle>
                <div className="flex items-center gap-4">
                  <h2 className="text-3xl font-bold text-primary">{currentMonth}</h2>
                  <Badge variant="outline" className="text-sm">
                    {currentMonthEvents.length} events this month
                  </Badge>
                </div>
                <CardDescription className="text-base">
                  {addsEvents ? "Manage your team's schedule and events" : 'Training, matches and everything else coming up'}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                {addsEvents && (
                  <Button onClick={() => setShowEventForm(true)} size="lg">
                    <Plus className="h-5 w-5 mr-2" />
                    Add Event
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4 mb-6">
              {/* View Mode Selector */}
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">View:</span>
                <div className="flex rounded-lg border">
                  <Button aria-label="Cards"
                    variant={calendarViewMode === 'grid' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setCalendarViewMode('grid')}
                    className="rounded-r-none"
                  >
                    <Grid3X3 className="h-4 w-4" />
                  </Button>
                  <Button aria-label="Month"
                    variant={calendarViewMode === 'calendar' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setCalendarViewMode('calendar')}
                    className="rounded-none border-x"
                  >
                    <Calendar className="h-4 w-4" />
                  </Button>
                  <Button aria-label="List"
                    variant={calendarViewMode === 'list' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setCalendarViewMode('list')}
                    className="rounded-l-none"
                  >
                    <List className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {/* Filters */}
              <div className="flex gap-4 flex-1">
                <Select value={selectedTeam} onValueChange={handleTeamFilterChange}>
                  <SelectTrigger className="w-[200px]">
                    <SelectValue placeholder="Filter by team" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Teams</SelectItem>
                    {(authTeams?.length ? authTeams : allTeams || []).map((team) => (
                      <SelectItem key={team.id} value={team.id}>
                        {team.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Event Type Buttons */}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={selectedEventType === 'all' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedEventType('all')}
                  >
                    All Types
                  </Button>
                  {eventTypes.map((type) => (
                    <Button
                      key={type}
                      variant={selectedEventType === type ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedEventType(type)}
                    >
                      {type === 'individual_training' ? 'Individual Training' : type.charAt(0).toUpperCase() + type.slice(1)}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {/* Next Event Spotlight & Quick Stats */}
            {nextEvent && (
              <div className="mb-6 p-4 rounded-lg bg-primary/5 border border-primary/20">
                <h3 className="text-lg font-semibold text-primary mb-2 flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Next Event
                </h3>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{nextEvent.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(nextEvent.date), 'EEEE, d MMM')} 
                      {nextEvent.start_time && ` at ${nextEvent.start_time.slice(0, 5)}`}
                    </p>
                    {nextEvent.location && (
                      <p className="text-sm text-muted-foreground">📍 {nextEvent.location}</p>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-sm">
                    {Math.ceil((new Date(nextEvent.date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))} days
                  </Badge>
                </div>
              </div>
            )}

            {/* Event Count */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Badge variant="outline">
                  {filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}
                </Badge>
                <Badge variant="outline" className="text-green-600 border-green-600">
                  {upcomingEvents.length} upcoming
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Travel Events Section */}
        {travelEvents.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Plane className="h-5 w-5 text-sky-600" />
                Travel Events
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {travelEvents.map(event => {
                const tripUrl = performanceAppUrl
                  ? `${performanceAppUrl.replace(/\/$/, '')}/travel/${event.id}`
                  : null;
                const isPast = new Date(event.date) < new Date();
                return (
                  <div
                    key={event.id}
                    className="flex items-center justify-between gap-4 p-3 rounded-lg border border-sky-100 bg-sky-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex-shrink-0 h-9 w-9 rounded-full bg-sky-100 flex items-center justify-center">
                        <Plane className="h-4 w-4 text-sky-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-slate-900 truncate">{event.title}</p>
                        <p className="text-xs text-slate-500">
                          {format(new Date(event.date), 'EEE, d MMM yyyy')}
                          {event.start_time && ` · ${event.start_time.slice(0, 5)}`}
                          {event.location && ` · ${event.location}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Badge variant={isPast ? 'secondary' : 'outline'} className="text-xs">
                        {isPast ? 'Past' : 'Upcoming'}
                      </Badge>
                      {tripUrl ? (
                        <Button asChild size="sm" variant="outline" className="text-sky-700 border-sky-300 hover:bg-sky-100">
                          <a href={tripUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                            Trip details
                          </a>
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" disabled title="Performance app URL not configured in academy settings">
                          Trip details
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {/* Events Display */}
        {regularEvents.length === 0 && filteredIndividualSessions.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-semibold mb-2">No Events Found</h3>
              <p className="text-muted-foreground mb-4">
                {events.length === 0 && individualTrainingSessions.length === 0
                  ? addsEvents ? "You haven't created any events yet. Get started by adding your first event!" : 'The coach has not added anything yet.'
                  : "No events match your current filters. Try adjusting your search criteria."
                }
              </p>
              {addsEvents && events.length === 0 && (
                <Button onClick={() => setShowEventForm(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add Your First Event
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            {calendarViewMode === 'grid' && (
              <EventsGridView
                events={regularEvents}
                individualTrainingSessions={filteredIndividualSessions}
                onEditEvent={handleEditEvent}
                onTeamSelection={handleTeamSelection}
                onPostGameEdit={handlePostGameEdit}
                onDeleteEvent={handleDeleteEvent}
                onScoreEdit={handlePostGameEdit}
              />
            )}

            {calendarViewMode === 'calendar' && (
              <CalendarGridView
                events={regularEvents}
                individualTrainingSessions={filteredIndividualSessions}
                onEditEvent={handleEditEvent}
                onTeamSelection={handleTeamSelection}
                onPostGameEdit={handlePostGameEdit}
                onDeleteEvent={handleDeleteEvent}
              />
            )}
          </>
        )}

        {/* Modals */}
        <Dialog open={showEventForm} onOpenChange={setShowEventForm}>
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {selectedEvent ? 'Edit Event' : 'Create New Event'}
              </DialogTitle>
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

        <Dialog open={showPostGameEdit} onOpenChange={setShowPostGameEdit}>
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Post-Game Report - {selectedEvent?.title}</DialogTitle>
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
      </div>
    </SafeDashboardLayout>
  );
}