import { plainError } from '@/lib/plain-error';
import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Calendar, HeartHandshake, MapPin, Clock, PartyPopper, Users, Trophy, UserCheck, Repeat } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { eventsService } from '@/services/eventsService';
import { GameFormat } from '@/types';
import { EventSquadPicker } from './EventSquadPicker';
import { getDay } from 'date-fns';
import { EMPTY_FORM, formOf, type Gathering, isGathering, readGathering, toRow } from '@/lib/gatherings';
import { kindOf } from '@/lib/event-scores';
import { GatheringFields } from './GatheringFields';

const DAYS_OF_WEEK = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

interface EventFormProps {
  onEventCreated?: (eventId: string) => void;
  initialData?: any;
  isEditing?: boolean;
  // New props for compatibility
  event?: any;
  teamId?: string;
  onSubmit?: (eventData: any) => void;
  onCancel?: () => void;
  onFormChange?: () => void;
}

export const EventForm: React.FC<EventFormProps> = ({
  onEventCreated,
  initialData,
  isEditing = false,
  event,
  teamId,
  onSubmit,
  onCancel,
  onFormChange,
}) => {
  const { teams, user } = useAuth();
  
  // Use event prop if provided, otherwise use initialData
  const eventData = event || initialData;
  const actualIsEditing = isEditing || !!eventData?.id;
  
  const [formData, setFormData] = useState({
    title: '',
    date: '',
    start_time: '',
    end_time: '',
    location: '',
    event_type: 'training',
    team_id: teamId || '',
    opponent: '',
    description: '',
    notes: '',
    game_format: '7-a-side',
    game_duration: 50,
    is_home: true,
    kit_selection: 'home',
    facility_id: '',
    num_teams: 1,
    meeting_time: '',
    gathering: EMPTY_FORM,
    // Recurring fields
    is_recurring: false,
    recurrence_pattern: 'weekly' as 'weekly' | 'biweekly' | 'monthly',
    recurrence_day_of_week: 0,
    recurrence_end_type: 'occurrences' as 'occurrences' | 'date',
    recurrence_occurrences: 10,
    recurrence_end_date: '',
  });
  // With one team there is nothing to choose.
  const onlyTeam = teams.length === 1 ? teams[0]!.id : null;
  useEffect(() => {
    if (onlyTeam && !eventData) setFormData(prev => (prev.team_id ? prev : { ...prev, team_id: onlyTeam }));
  }, [onlyTeam, eventData]);
  const [teamTimes, setTeamTimes] = useState<{[teamNumber: number]: {start_time: string, meeting_time: string}}>({});
  const [loading, setLoading] = useState(false);
  const [performanceCategories, setPerformanceCategories] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<any>(null);
  
  // New states for invitation management
  const [invitationType, setInvitationType] = useState<'everyone' | 'pick_squad'>('everyone');
  const [showSquadPicker, setShowSquadPicker] = useState(false);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);

  // Load team settings when team is selected
  useEffect(() => {
    const loadTeamSettings = async () => {
      if (formData.team_id) {
        const team = teams.find(t => t.id === formData.team_id);
        if (team) {
          setSelectedTeam(team);
          // Set defaults from team settings if not editing existing event
          if (!eventData) {
            setFormData(prev => ({
              ...prev,
              game_format: team.gameFormat || '7-a-side',
              game_duration: team.gameDuration || 50
            }));
          }
        }
      }
    };

    loadTeamSettings();
  }, [formData.team_id, teams, eventData]);

  // Load existing invitations when editing
  useEffect(() => {
    const loadExistingInvitations = async () => {
      if (eventData?.id && actualIsEditing) {
        try {
          const { data: invitations, error } = await supabase
            .from('event_invitations')
            .select('player_id, staff_id, invitee_type')
            .eq('event_id', eventData.id);
          
          if (error) {
            logger.error('Error loading invitations:', error);
            return;
          }
          
          if (invitations && invitations.length > 0) {
            setInvitationType('pick_squad');
            const playerIds = invitations
              .filter(inv => inv.invitee_type === 'player' && inv.player_id)
              .map(inv => inv.player_id as string);
            const staffIds = invitations
              .filter(inv => inv.invitee_type === 'staff' && inv.staff_id)
              .map(inv => inv.staff_id as string);
            
            setSelectedPlayerIds(playerIds);
            setSelectedStaffIds(staffIds);
          } else {
            setInvitationType('everyone');
          }
        } catch (error) {
          logger.error('Error loading invitations:', error);
        }
      }
    };
    
    loadExistingInvitations();
  }, [eventData?.id, actualIsEditing]);

  useEffect(() => {
    if (eventData) {
      const eventDate = eventData.date || '';
      const populated = {
        title: eventData.title || '',
        date: eventDate,
        start_time: eventData.startTime || eventData.start_time || '',
        end_time: eventData.endTime || eventData.end_time || '',
        location: eventData.location || '',
        event_type: eventData.type || eventData.event_type || 'training',
        team_id: eventData.teamId || eventData.team_id || teamId || '',
        opponent: eventData.opponent || '',
        description: eventData.description || '',
        notes: eventData.notes || '',
        game_format: eventData.gameFormat || eventData.game_format || '7-a-side',
        game_duration: eventData.gameDuration || eventData.game_duration || 50,
        is_home: eventData.isHome !== undefined ? eventData.isHome : eventData.is_home !== undefined ? eventData.is_home : true,
        kit_selection: eventData.kitSelection || eventData.kit_selection || 'home',
        facility_id: eventData.facilityId || eventData.facility_id || '',
        num_teams: eventData.num_teams || 1,
        meeting_time: eventData.meetingTime || eventData.meeting_time || '',
        gathering: formOf(eventData.gathering),
        is_recurring: false,
        recurrence_pattern: 'weekly' as 'weekly' | 'biweekly' | 'monthly',
        recurrence_day_of_week: eventDate ? getDay(new Date(eventDate)) : 0,
        recurrence_end_type: 'occurrences' as 'occurrences' | 'date',
        recurrence_occurrences: 10,
        recurrence_end_date: '',
      };
      loadedSnapshotRef.current = JSON.stringify(populated);
      setFormData(populated);

      // Load team-specific times if editing
      if (eventData?.id && actualIsEditing) {
        loadTeamTimes(eventData.id);
      }
    }
  }, [eventData, teamId, actualIsEditing]);

  useEffect(() => {
    if (formData.team_id) {
      loadPerformanceCategories();
      loadFacilities();
    }
  }, [formData.team_id]);

  // Track user-driven formData changes. We snapshot the data loaded from eventData so we
  // can ignore that initial population and only fire onFormChange for real user edits.
  const loadedSnapshotRef = React.useRef<string>('');
  useEffect(() => {
    if (!onFormChange) return;
    const current = JSON.stringify(formData);
    if (current === loadedSnapshotRef.current) return;
    // Skip if no snapshot yet (form not yet populated)
    if (!loadedSnapshotRef.current) return;
    onFormChange();
  }, [formData]);

  const loadPerformanceCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('performance_categories')
        .select('*')
        .eq('team_id', formData.team_id)
        .order('name');

      if (error) throw error;
      setPerformanceCategories(data || []);
    } catch (error) {
      logger.error('Error loading performance categories:', error);
    }
  };

  const loadFacilities = async () => {
    try {
      // Get team's club first
      const { data: teamData, error: teamError } = await supabase
        .from('teams')
        .select('club_id')
        .eq('id', formData.team_id)
        .single();

      if (teamError || !teamData?.club_id) {
        setFacilities([]);
        return;
      }

      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .eq('club_id', teamData.club_id)
        .order('name');

      if (error) throw error;
      setFacilities(data || []);
    } catch (error) {
      logger.error('Error loading facilities:', error);
      setFacilities([]);
    }
  };

  const loadTeamTimes = async (eventId: string) => {
    try {
      const { data, error } = await supabase
        .from('event_teams')
        .select('team_number, start_time, meeting_time')
        .eq('event_id', eventId);

      if (error) throw error;

      const timesMap: {[teamNumber: number]: {start_time: string, meeting_time: string}} = {};
      data?.forEach(team => {
        timesMap[team.team_number] = {
          start_time: team.start_time || '',
          meeting_time: team.meeting_time || ''
        };
      });

      setTeamTimes(timesMap);
      
      // Update num_teams based on loaded data
      if (data && data.length > 1) {
        setFormData(prev => ({ ...prev, num_teams: data.length }));
      }
    } catch (error) {
      logger.error('Error loading team times:', error);
    }
  };

  // Auto-calculate meeting time (30 mins before start time)
  const calculateMeetingTime = (startTime: string): string => {
    if (!startTime) return '';
    
    const [hours, minutes] = startTime.split(':').map(Number) as [number, number];
    const startDate = new Date();
    startDate.setHours(hours, minutes, 0, 0);
    
    const meetingDate = new Date(startDate.getTime() - 30 * 60 * 1000); // 30 minutes earlier
    
    return `${meetingDate.getHours().toString().padStart(2, '0')}:${meetingDate.getMinutes().toString().padStart(2, '0')}`;
  };

  // A social or a fundraiser has no opponent, kit, meeting time or teams.
  const kind = formData.event_type;
  const gatheringKind = isGathering(kind) ? kind : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let gathering: Gathering | null = null;
    if (gatheringKind) {
      const read = readGathering(gatheringKind, formData.gathering);
      if ('problem' in read) {
        toast.error(read.problem);
        return;
      }
      gathering = read.gathering;
    }
    
    // If pick squad is selected and squad picker not shown yet, show it instead of submitting
    if (invitationType === 'pick_squad' && !showSquadPicker) {
      setShowSquadPicker(true);
      return;
    }
    
    if (!formData.team_id || !formData.date) {
      toast.error(formData.team_id ? 'Choose a date' : 'Choose a team');
      return;
    }

    setLoading(true);

    try {
      // Clean up the form data to ensure proper format
      const fallbackTitle = (() => {
        const t = (formData.event_type || '').toLowerCase();
        if (t === 'training') return 'Training';
        if (t === 'fixture' || t === 'friendly' || t === 'tournament' || t === 'festival' || t === 'match') {
          return formData.opponent ? `vs ${formData.opponent}` : 'Match';
        }
        return gatheringKind ? kindOf(gatheringKind) : 'Event';
      })();
      const cleanEventData: any = {
        teamId: formData.team_id,
        title: (formData.title || '').trim() || fallbackTitle,
        date: formData.date,
        startTime: formData.start_time,
        endTime: formData.end_time,
        location: formData.location,
        type: formData.event_type as 'training' | 'match' | 'fixture' | 'tournament' | 'festival' | 'social' | 'fundraising' | 'friendly',
        gathering,
        opponent: gatheringKind ? '' : formData.opponent,
        description: formData.description,
        notes: formData.notes,
        gameFormat: formData.game_format as GameFormat,
        gameDuration: formData.game_duration,
        isHome: formData.is_home,
        kitSelection: formData.kit_selection as 'home' | 'away' | 'training',
        facilityId: formData.facility_id,
        meetingTime: gatheringKind ? '' : formData.meeting_time,
        teams: !gatheringKind && formData.num_teams > 1 ? Array.from({ length: formData.num_teams }, (_, i) => {
          const teamNumber = i + 1;
          const teamStartTime = teamTimes[teamNumber]?.start_time || formData.start_time;
          const teamMeetingTime = teamTimes[teamNumber]?.meeting_time || (teamStartTime ? calculateMeetingTime(teamStartTime) : formData.meeting_time);
          return {
            id: formData.team_id,
            start_time: teamStartTime,
            meeting_time: teamMeetingTime
          };
        }) : undefined,
      };

      // Add recurring fields if enabled (only for new events)
      if (!actualIsEditing && formData.is_recurring) {
        cleanEventData.isRecurring = true;
        cleanEventData.recurrencePattern = formData.recurrence_pattern;
        cleanEventData.recurrenceDayOfWeek = formData.recurrence_day_of_week;
        if (formData.recurrence_end_type === 'occurrences') {
          cleanEventData.recurrenceOccurrences = formData.recurrence_occurrences;
        } else {
          cleanEventData.recurrenceEndDate = formData.recurrence_end_date;
        }
      }

      // If onSubmit prop is provided, use it (for new EventForm interface)
      if (onSubmit) {
        await onSubmit({
          ...cleanEventData,
          invitations: {
            type: invitationType,
            selectedPlayerIds: invitationType === 'pick_squad' ? selectedPlayerIds : undefined,
            selectedStaffIds: invitationType === 'pick_squad' ? selectedStaffIds : undefined,
          },
        });
        return;
      }

      let eventId: string;

      // Otherwise use the original logic
      if (actualIsEditing && eventData?.id) {
        // Update existing event
        const { error } = await supabase
          .from('events')
          .update({
            team_id: cleanEventData.teamId,
            title: cleanEventData.title,
            date: cleanEventData.date,
            start_time: cleanEventData.startTime,
            end_time: cleanEventData.endTime,
            location: cleanEventData.location,
            event_type: cleanEventData.type,
            ...toRow(gathering),
            opponent: cleanEventData.opponent,
            description: cleanEventData.description,
            notes: cleanEventData.notes,
            game_format: cleanEventData.gameFormat,
            game_duration: cleanEventData.gameDuration,
            is_home: cleanEventData.isHome,
            kit_selection: cleanEventData.kitSelection,
            facility_id: cleanEventData.facilityId || null,
            meeting_time: formData.meeting_time,
            teams: cleanEventData.teams || null,
          })
          .eq('id', eventData.id);

        if (error) throw error;
        
        // Update invitations if they changed
        if (invitationType === 'pick_squad') {
          // Delete existing invitations
          await supabase
            .from('event_invitations')
            .delete()
            .eq('event_id', eventData.id);
          
          // Create new invitations
          const newInvitations = [];
          
          for (const playerId of selectedPlayerIds) {
            const { data: userPlayers } = await supabase
              .from('user_players')
              .select('user_id')
              .eq('player_id', playerId);
            
            if (userPlayers && userPlayers.length > 0) {
              for (const up of userPlayers) {
                newInvitations.push({
                  event_id: eventData.id,
                  user_id: up.user_id,
                  player_id: playerId,
                  invitee_type: 'player'
                });
              }
            }
          }
          
          for (const staffId of selectedStaffIds) {
            const { data: userStaff } = await supabase
              .from('user_staff')
              .select('user_id')
              .eq('staff_id', staffId);
            
            if (userStaff && userStaff.length > 0) {
              for (const us of userStaff) {
                newInvitations.push({
                  event_id: eventData.id,
                  user_id: us.user_id,
                  staff_id: staffId,
                  invitee_type: 'staff'
                });
              }
            }
          }
          
          if (newInvitations.length > 0) {
            await supabase
              .from('event_invitations')
              .insert(newInvitations);
          }
        } else {
          // Everyone invited - delete all specific invitations
          await supabase
            .from('event_invitations')
            .delete()
            .eq('event_id', eventData.id);
        }

        // Update or create team-specific times
        if (formData.num_teams > 1) {
          // Delete existing event_teams first
          await supabase
            .from('event_teams')
            .delete()
            .eq('event_id', eventData.id);

          // Insert updated team times
          for (let i = 1; i <= formData.num_teams; i++) {
            const teamStartTime = teamTimes[i]?.start_time || formData.start_time;
            const teamMeetingTime = teamTimes[i]?.meeting_time || (teamStartTime ? calculateMeetingTime(teamStartTime) : formData.meeting_time);
            
            await supabase
              .from('event_teams')
              .insert({
                event_id: eventData.id,
                team_id: formData.team_id,
                team_number: i,
                start_time: teamStartTime,
                meeting_time: teamMeetingTime
              });
          }
        } else {
          // Single team - update or create event_teams record
          const { data: existingTeam } = await supabase
            .from('event_teams')
            .select('id')
            .eq('event_id', eventData.id)
            .eq('team_number', 1)
            .single();

          if (existingTeam) {
            await supabase
              .from('event_teams')
              .update({
                start_time: formData.start_time,
                meeting_time: formData.meeting_time || (formData.start_time ? calculateMeetingTime(formData.start_time) : '')
              })
              .eq('event_id', eventData.id)
              .eq('team_number', 1);
          } else {
            await supabase
              .from('event_teams')
              .insert({
                event_id: eventData.id,
                team_id: formData.team_id,
                team_number: 1,
                start_time: formData.start_time,
                meeting_time: formData.meeting_time || (formData.start_time ? calculateMeetingTime(formData.start_time) : '')
              });
          }
        }

        toast.success('Event updated successfully');
        if (onEventCreated) onEventCreated(eventData.id);
        eventId = eventData.id;
      } else {
        // Create new event using the service with invitation data
        const result = await eventsService.createEvent(cleanEventData, {
          type: invitationType,
          ...(invitationType === 'pick_squad' ? { selectedPlayerIds, selectedStaffIds } : {})
        });
        
        const eventCount = cleanEventData.isRecurring ? (result as any).createdCount || 1 : 1;
        toast.success(cleanEventData.isRecurring 
          ? `Created ${eventCount} recurring events`
          : 'Event created successfully');
        if (onEventCreated) onEventCreated((result as any).id || result.id);
        eventId = (result as any).id || result.id;
      }

    } catch (error: any) {
      logger.error('Error saving event:', error);
      toast.error(error.message ? plainError(error.message) : 'Failed to save event');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    }
  };
  
  // Squad picker handlers
  const handlePlayerToggle = (playerId: string) => {
    setSelectedPlayerIds(prev => 
      prev.includes(playerId) 
        ? prev.filter(id => id !== playerId)
        : [...prev, playerId]
    );
  };
  
  const handleStaffToggle = (staffId: string) => {
    setSelectedStaffIds(prev => 
      prev.includes(staffId) 
        ? prev.filter(id => id !== staffId)
        : [...prev, staffId]
    );
  };
  
  const handleSelectAll = (type: 'full_squad' | 'training' | 'trialist' | 'staff') => {
    if (!formData.team_id) return;
    
    if (type === 'staff') {
      // Select all staff
      // @ts-ignore - Supabase type inference causes excessive depth
      supabase
        .from('team_staff')
        .select('id')
        .eq('team_id', formData.team_id)
        .then(({ data }: any) => {
          if (data) {
            const staffIds = data.map((s: any) => s.id);
            setSelectedStaffIds(prev => [...new Set([...prev, ...staffIds])]);
          }
        });
    } else {
      // Select all players of subscription type
      // @ts-ignore - Supabase type inference causes excessive depth
      supabase
        .from('players')
        .select('id')
        .eq('team_id', formData.team_id)
        .eq('subscription_type', type)
        .then(({ data }: any) => {
          if (data) {
            const playerIds = data.map((p: any) => p.id);
            setSelectedPlayerIds(prev => [...new Set([...prev, ...playerIds])]);
          }
        });
    }
  };
  
  const handleDeselectAll = (type: 'full_squad' | 'training' | 'trialist' | 'staff') => {
    if (!formData.team_id) return;
    
    if (type === 'staff') {
      // Deselect all staff
      // @ts-ignore - Supabase type inference causes excessive depth
      supabase
        .from('team_staff')
        .select('id')
        .eq('team_id', formData.team_id)
        .then(({ data }: any) => {
          if (data) {
            const staffIds = data.map((s: any) => s.id);
            setSelectedStaffIds(prev => prev.filter(id => !staffIds.includes(id)));
          }
        });
    } else {
      // Deselect all players of subscription type
      // @ts-ignore - Supabase type inference causes excessive depth
      supabase
        .from('players')
        .select('id')
        .eq('team_id', formData.team_id)
        .eq('subscription_type', type)
        .then(({ data }: any) => {
          if (data) {
            const playerIds = data.map((p: any) => p.id);
            setSelectedPlayerIds(prev => prev.filter(id => !playerIds.includes(id)));
          }
        });
    }
  };

  const eventTypes = [
    { value: 'training', label: 'Training', icon: Users },
    { value: 'fixture', label: 'Fixture', icon: Trophy },
    { value: 'tournament', label: 'Tournament', icon: Trophy },
    { value: 'festival', label: 'Festival', icon: Calendar },
    { value: 'friendly', label: 'Friendly', icon: Trophy },
    { value: 'social', label: 'Social', icon: PartyPopper },
    { value: 'fundraising', label: 'Fundraising', icon: HeartHandshake },
  ];

  const gameFormats = [
    { value: '7-a-side', label: '7-a-side (Team Default)' },
    { value: '11-a-side', label: '11-a-side' },
    { value: '9-a-side', label: '9-a-side' },
    { value: '5-a-side', label: '5-a-side' },
    { value: '3-a-side', label: '3-a-side' },
  ];

  const kitOptions = [
    { value: 'home', label: 'Home Kit' },
    { value: 'away', label: 'Away Kit' },
    { value: 'training', label: 'Training Kit' },
  ];

  return (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="event_type">Event Type</Label>
              <Select 
                value={formData.event_type} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, event_type: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {eventTypes.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      <div className="flex items-center gap-2">
                        <type.icon className="h-4 w-4" />
                        {type.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0">
              <Label htmlFor="date">Date *</Label>
              <Input
                id="date"
                type="date"
                className="w-full min-w-0"
                value={formData.date}
                onChange={(e) => {
                  const newDate = e.target.value;
                  const dayOfWeek = newDate ? getDay(new Date(newDate)) : 0;
                  setFormData(prev => ({ ...prev, date: newDate, recurrence_day_of_week: dayOfWeek }));
                }}
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="title">{gatheringKind ? 'What is it?' : 'Title'}</Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
              placeholder={gatheringKind === 'social' ? 'End of season party' : gatheringKind ? 'Race night' : 'Optional — defaults to opponent or event type'}
            />
          </div>

          <div>
            <Label htmlFor="team_id">Team *</Label>
            <Select 
              value={formData.team_id} 
              onValueChange={(value) => setFormData(prev => ({ ...prev, team_id: value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select team" />
              </SelectTrigger>
              <SelectContent>
                {teams.map((team) => (
                  <SelectItem key={team.id} value={team.id}>
                    {team.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder={gatheringKind ? "What's happening, and what to bring" : 'Add event description...'}
              rows={3}
            />
          </div>

          {gatheringKind ? <GatheringFields type={gatheringKind} form={formData.gathering} over={actualIsEditing} onChange={(gathering) => setFormData(prev => ({ ...prev, gathering }))} /> : null}

          {/* Location */}
          <div>
            <Label htmlFor="location">Location *</Label>
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                id="location"
                value={formData.location}
                onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
                placeholder="Location"
                className="pl-10"
              />
            </div>
          </div>

          {/* Kit Selection */}
          <div className={gatheringKind && !facilities.length ? 'hidden' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
            {gatheringKind ? null : <div>
              <Label htmlFor="kit_selection">Kit</Label>
              <Select 
                value={formData.kit_selection} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, kit_selection: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {kitOptions.map((kit) => (
                    <SelectItem key={kit.value} value={kit.value}>
                      {kit.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>}

            <div>
              <Label htmlFor="facility_id">Facility</Label>
              <Select 
                value={formData.facility_id} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, facility_id: value }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select facility" />
                </SelectTrigger>
                <SelectContent>
                  {facilities.map((facility) => (
                    <SelectItem key={facility.id} value={facility.id}>
                      {facility.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Match/Fixture specific fields */}
          {(formData.event_type === 'fixture' || formData.event_type === 'friendly' || formData.event_type === 'tournament') && (
            <div className="space-y-4 p-3 sm:p-4 border border-border/40 rounded-lg bg-muted/30 min-w-0">
              <h3 className="font-medium flex items-center gap-2">
                <Trophy className="h-4 w-4" />
                Match Details
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0">
                <div className="min-w-0">
                  <Label htmlFor="game_format">Game Format</Label>
                  <Select 
                    value={formData.game_format} 
                    onValueChange={(value) => setFormData(prev => ({ ...prev, game_format: value }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {gameFormats.map((format) => (
                        <SelectItem key={format.value} value={format.value}>
                          {format.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="min-w-0">
                  <Label htmlFor="game_duration">Game Duration (minutes)</Label>
                  <Input
                    id="game_duration"
                    type="number"
                    className="w-full min-w-0"
                    value={formData.game_duration}
                    onChange={(e) => setFormData(prev => ({ ...prev, game_duration: parseInt(e.target.value) || 50 }))}
                    placeholder="50"
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    Team default: {selectedTeam?.gameDuration || 50} minutes
                  </p>
                </div>
              </div>

              <div>
                <Label htmlFor="opponent">Opponent *</Label>
                <Input
                  id="opponent"
                  value={formData.opponent}
                  onChange={(e) => setFormData(prev => ({ ...prev, opponent: e.target.value }))}
                  placeholder="Fairmuir"
                />
              </div>

              <div className="flex items-center space-x-2">
                <Switch
                  id="is_away"
                  checked={!formData.is_home}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_home: !checked }))}
                />
                <Label htmlFor="is_away">Away Game</Label>
              </div>

              {/* Team Count Selection */}
              <div>
                <Label htmlFor="num_teams">Number of Teams</Label>
                <Select 
                  value={formData.num_teams.toString()} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, num_teams: parseInt(value) }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Team</SelectItem>
                    <SelectItem value="2">2 Teams</SelectItem>
                    <SelectItem value="3">3 Teams</SelectItem>
                    <SelectItem value="4">4 Teams</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground mt-1">
                  This will create {formData.num_teams} team{formData.num_teams > 1 ? 's' : ''} in the team selection interface
                </p>
              </div>
            </div>
          )}

          {/* Time Settings - Now available for all event types */}
          <div className="space-y-4 p-3 sm:p-4 border border-border/40 rounded-lg bg-muted/30 min-w-0">
            <h3 className="font-medium flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Time Settings
            </h3>
            
            {/* Start Time Settings */}
            {formData.num_teams > 1 && !gatheringKind ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 min-w-0">
                  <div className="min-w-0">
                    <Label htmlFor="start_time" className="text-xs">Default Start Time</Label>
                    <Input
                      id="start_time"
                      type="time"
                      className="w-full min-w-0 h-10 text-sm"
                      value={formData.start_time}
                      onChange={(e) => setFormData(prev => ({ ...prev, start_time: e.target.value }))}
                    />
                    <p className="hidden sm:block text-xs text-muted-foreground mt-1">
                      Used as default for all teams
                    </p>
                  </div>
                  <div className="min-w-0">
                    <Label htmlFor="end_time" className="text-xs">End Time</Label>
                    <Input
                      id="end_time"
                      type="time"
                      className="w-full min-w-0 h-10 text-sm"
                      value={formData.end_time}
                      onChange={(e) => setFormData(prev => ({ ...prev, end_time: e.target.value }))}
                    />
                  </div>
                </div>
                
                {/* Team-specific times */}
                <div className="space-y-2 pt-3 sm:p-4 sm:border sm:border-border/40 sm:rounded-lg sm:bg-muted/30 sm:pt-4 border-t border-border/40 sm:border-t min-w-0">
                  <h3 className="font-medium flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4" />
                    Team-Specific Times
                  </h3>

                  {Array.from({ length: formData.num_teams }, (_, i) => i + 1).map(teamNumber => {
                    const currentStartTime = teamTimes[teamNumber]?.start_time || formData.start_time;
                    const currentMeetingTime = teamTimes[teamNumber]?.meeting_time;
                    const calculatedMeetingTime = currentStartTime ? calculateMeetingTime(currentStartTime) : '';

                    return (
                      <div key={teamNumber} className="space-y-1.5 min-w-0">
                        <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Team {teamNumber}</Label>
                        <div className="grid grid-cols-2 gap-2 min-w-0">
                          <div className="min-w-0">
                            <Label htmlFor={`team_${teamNumber}_start_time`} className="text-xs">KO</Label>
                            <Input
                              id={`team_${teamNumber}_start_time`}
                              type="time"
                              value={currentStartTime}
                              onChange={(e) => {
                                const newStartTime = e.target.value;
                                setTeamTimes(prev => ({
                                  ...prev,
                                  [teamNumber]: {
                                    start_time: newStartTime,
                                    meeting_time: calculateMeetingTime(newStartTime)
                                  }
                                }));
                              }}
                              className="text-sm w-full min-w-0 h-10"
                            />
                          </div>
                          <div className="min-w-0">
                            <Label htmlFor={`team_${teamNumber}_meeting_time`} className="text-xs">Meeting Time</Label>
                            <Input
                              id={`team_${teamNumber}_meeting_time`}
                              type="time"
                              value={currentMeetingTime || calculatedMeetingTime}
                              onChange={(e) => {
                                setTeamTimes(prev => ({
                                  ...prev,
                                  [teamNumber]: {
                                    ...prev[teamNumber],
                                    start_time: prev[teamNumber]?.start_time || formData.start_time,
                                    meeting_time: e.target.value
                                  }
                                }));
                              }}
                              placeholder="Auto-calculated"
                              className="text-sm w-full min-w-0 h-10"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="start_time">Start Time</Label>
                  <Input
                    id="start_time"
                    type="time"
                    value={formData.start_time}
                    onChange={(e) => {
                      const newStartTime = e.target.value;
                      setFormData(prev => ({ 
                        ...prev, 
                        start_time: newStartTime,
                        meeting_time: formData.event_type !== 'training' && !gatheringKind && !prev.meeting_time ? calculateMeetingTime(newStartTime) : prev.meeting_time
                      }));
                    }}
                  />
                </div>
                {formData.event_type !== 'training' && !gatheringKind && (
                  <div>
                    <Label htmlFor="meeting_time">Meeting Time</Label>
                    <Input
                      id="meeting_time"
                      type="time"
                      value={formData.meeting_time}
                      onChange={(e) => setFormData(prev => ({ ...prev, meeting_time: e.target.value }))}
                      placeholder="30 mins before start"
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Defaults to 30 mins before start time
                    </p>
                  </div>
                )}
                <div>
                  <Label htmlFor="end_time">End Time</Label>
                  <Input
                    id="end_time"
                    type="time"
                    value={formData.end_time}
                    onChange={(e) => setFormData(prev => ({ ...prev, end_time: e.target.value }))}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Recurring Event Section - Only show for new events */}
          {!actualIsEditing && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
              <div className="flex items-center justify-between">
                <Label htmlFor="is_recurring" className="flex items-center gap-2 cursor-pointer">
                  <Repeat className="h-4 w-4" />
                  Recurring Event
                </Label>
                <Switch
                  id="is_recurring"
                  checked={formData.is_recurring}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_recurring: checked }))}
                />
              </div>

              {formData.is_recurring && (
                <div className="space-y-4 pt-2 border-t mt-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="recurrence_pattern">Repeat</Label>
                      <Select 
                        value={formData.recurrence_pattern} 
                        onValueChange={(value: 'weekly' | 'biweekly' | 'monthly') => setFormData(prev => ({ ...prev, recurrence_pattern: value }))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="weekly">Weekly</SelectItem>
                          <SelectItem value="biweekly">Bi-weekly</SelectItem>
                          <SelectItem value="monthly">Monthly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="recurrence_day_of_week">On</Label>
                      <Select 
                        value={formData.recurrence_day_of_week.toString()} 
                        onValueChange={(value) => setFormData(prev => ({ ...prev, recurrence_day_of_week: parseInt(value) }))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {DAYS_OF_WEEK.map(day => (
                            <SelectItem key={day.value} value={day.value.toString()}>
                              {day.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Label>End</Label>
                    <RadioGroup 
                      value={formData.recurrence_end_type} 
                      onValueChange={(value: 'occurrences' | 'date') => setFormData(prev => ({ ...prev, recurrence_end_type: value }))}
                      className="space-y-2"
                    >
                      <div className="flex items-center gap-3">
                        <RadioGroupItem value="occurrences" id="form_occurrences" />
                        <Label htmlFor="form_occurrences" className="flex items-center gap-2 flex-1 cursor-pointer">
                          After
                          <Input
                            type="number"
                            min="2"
                            max="52"
                            value={formData.recurrence_occurrences}
                            onChange={(e) => setFormData(prev => ({ ...prev, recurrence_occurrences: parseInt(e.target.value) || 10 }))}
                            className="w-16 h-8"
                            disabled={formData.recurrence_end_type !== 'occurrences'}
                          />
                          occurrences
                        </Label>
                      </div>
                      <div className="flex items-center gap-3">
                        <RadioGroupItem value="date" id="form_endDate" />
                        <Label htmlFor="form_endDate" className="flex items-center gap-2 flex-1 cursor-pointer">
                          Until
                          <Input
                            type="date"
                            value={formData.recurrence_end_date}
                            onChange={(e) => setFormData(prev => ({ ...prev, recurrence_end_date: e.target.value }))}
                            className="h-8 w-auto"
                            disabled={formData.recurrence_end_type !== 'date'}
                          />
                        </Label>
                      </div>
                    </RadioGroup>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Who's Invited Section - Show for both create and edit modes */}
          {!showSquadPicker && (
            <div className="space-y-4 p-4 border rounded-lg bg-muted/50">
              <h3 className="font-medium flex items-center gap-2">
                <UserCheck className="h-4 w-4" />
                Who's Invited {actualIsEditing && '(Click to Edit)'}
              </h3>
              
              <RadioGroup value={invitationType} onValueChange={(value: 'everyone' | 'pick_squad') => setInvitationType(value)}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="everyone" id="everyone" />
                  <Label htmlFor="everyone" className="cursor-pointer">Everyone</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="pick_squad" id="pick_squad" />
                  <Label htmlFor="pick_squad" className="cursor-pointer">
                    Pick Squad {invitationType === 'pick_squad' && actualIsEditing && `(${selectedPlayerIds.length} players, ${selectedStaffIds.length} staff selected)`}
                  </Label>
                </div>
              </RadioGroup>
              
              {invitationType === 'pick_squad' && actualIsEditing && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSquadPicker(true)}
                  className="w-full"
                >
                  Edit Squad Selection
                </Button>
              )}
            </div>
          )}

          {/* Squad Picker View */}
          {showSquadPicker && formData.team_id && (
            <div className="space-y-4">
              <EventSquadPicker
                teamId={formData.team_id}
                selectedPlayerIds={selectedPlayerIds}
                selectedStaffIds={selectedStaffIds}
                onPlayerToggle={handlePlayerToggle}
                onStaffToggle={handleStaffToggle}
                onSelectAll={handleSelectAll}
                onDeselectAll={handleDeselectAll}
              />
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowSquadPicker(false)}
                  className="flex-1"
                >
                  <span className="sm:hidden">Back</span>
                  <span className="hidden sm:inline">Back to Event Details</span>
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={loading}
                >
                  {loading
                    ? (actualIsEditing ? 'Updating...' : 'Creating...')
                    : (actualIsEditing ? 'Update Squad' : 'Create Event')}
                </Button>
              </div>
            </div>
          )}

          {!showSquadPicker && (
            <>
              {/* One box of words is enough here, unless there is already something in the second. */}
              <div className={gatheringKind && !formData.notes ? 'hidden' : undefined}>
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Add general notes about this event..."
                  rows={3}
                />
              </div>

              {/* Submit Button */}
              <div className="flex gap-2">
            {onCancel && (
              <Button 
                type="button" 
                variant="outline" 
                onClick={handleCancel}
                disabled={loading}
                className="flex-1"
              >
                Cancel
              </Button>
            )}
            <Button 
              type="submit" 
              className="flex-1" 
              disabled={loading}
            >
              {loading
                ? (actualIsEditing ? 'Updating...' : 'Saving...')
                : invitationType === 'pick_squad'
                  ? (actualIsEditing ? 'Update Squad' : 'Pick Squad')
                  : (actualIsEditing ? 'Update Event' : 'Create Event')}
            </Button>
              </div>
            </>
          )}
        </form>
  );
};
