import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { GuestPlayers } from '@/components/academy/CallUp';
import { AvailabilityDrivenSquadManagement } from '@/components/events/AvailabilityDrivenSquadManagement';
import { EventStaffAssignmentSection } from '@/components/events/EventStaffAssignmentSection';
import { TrainingPlanEditor, TrainingPlanEditorHandle } from '@/components/events/TrainingPlanEditor';
import { Chip } from '@/components/lineup/chips';
import { LineupPicker } from '@/components/lineup/LineupPicker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useEffectiveRole } from '@/hooks/useEffectiveRole';
import { supabase } from '@/integrations/supabase/client';
import { eventName } from '@/lib/academy/squads';
import { loadAnswers, withAnswers } from '@/lib/event-availability';
import { logger } from '@/lib/logger';
import { DatabaseEvent } from '@/types/event';
import { SquadPlayer, FormationPeriod } from '@/types/teamSelection';
import { getFormationsByFormat, startingFormation } from '@/utils/formationUtils';

// Helper function to create a default period with the first available formation
const createDefaultPeriod = (gameFormat: string, gameDuration: number = 50): FormationPeriod => {
  return {
    id: 'period-1',
    periodNumber: 1,
    formation: startingFormation(gameFormat),
    duration: gameDuration,
    positions: [], // Will be populated by DragDropFormationEditor
    substitutes: []
  };
};

interface TeamSelection {
  teamNumber: number;
  squadPlayers: SquadPlayer[];
  periods: FormationPeriod[];
  globalCaptainId?: string | undefined;
  performanceCategory?: string | undefined;
  selectedStaff?: string[] | undefined;
}

interface EnhancedTeamSelectionManagerProps {
  event: DatabaseEvent;
  teamId?: string;
  isOpen: boolean;
  onClose: () => void;
  initialTeamIndex?: number;
}

/** Who takes part: a match opens the pitch to pick on, a training session its groups and plan. */
export const EnhancedTeamSelectionManager: React.FC<EnhancedTeamSelectionManagerProps> = (props) =>
  props.event.event_type === 'training' ? (
    <TrainingGroupsManager {...props} />
  ) : (
    <LineupPicker event={props.event} teamId={props.teamId || props.event.team_id} isOpen={props.isOpen} onClose={props.onClose} {...(props.initialTeamIndex !== undefined ? { initialTeamIndex: props.initialTeamIndex } : {})} />
  );

const TrainingGroupsManager: React.FC<EnhancedTeamSelectionManagerProps> = ({
  event,
  teamId: propTeamId,
  isOpen,
  onClose,
  initialTeamIndex
}) => {
  const { isRestrictedParent, isRestrictedPlayer } = useEffectiveRole();
  const teamId = propTeamId || event.team_id;
  
  const isReadOnly = isRestrictedParent || isRestrictedPlayer;
  const [teamSelections, setTeamSelections] = useState<TeamSelection[]>([]);
  const [currentTeamIndex, setCurrentTeamIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  // Nothing can be changed or saved until the saved line-ups have been read: saving blanks would replace them
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const isInitializing = loadState === 'loading';
  const [activeTab, setActiveTab] = useState('squad');
  const [repliesVersion, setRepliesVersion] = useState(0);
  // Goes up when somebody is called up from another squad, so the squad is read again.
  const [guestsVersion, setGuestsVersion] = useState(0);
  const trainingPlanRef = useRef<TrainingPlanEditorHandle>(null);

  // Once opened, the training plan stays in place behind the other tabs, so its changes are kept and saved
  const [planOpened, setPlanOpened] = useState(false);
  useEffect(() => {
    setPlanOpened(isOpen && activeTab === 'training-plan');
    // Only opening, closing or another event starts afresh
  }, [isOpen, event.id]);
  useEffect(() => {
    if (activeTab === 'training-plan') setPlanOpened(true);
  }, [activeTab]);

  // Sync currentTeamIndex when modal opens with initialTeamIndex
  useEffect(() => {
    if (isOpen && initialTeamIndex !== undefined && initialTeamIndex >= 0) {
      setCurrentTeamIndex(initialTeamIndex);
    }
  }, [isOpen, initialTeamIndex]);

  // Helper function to extract staff IDs from staff_selection
  const extractStaffIds = (staffSelection: any[]): string[] => {
    if (!Array.isArray(staffSelection)) return [];
    return staffSelection.map(staff => staff.staffId || staff.id).filter(Boolean);
  };

  // Load performance categories for the team
  const { data: performanceCategories = [] } = useQuery({
    queryKey: ['performance-categories', teamId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('performance_categories')
        .select('id, name')
        .eq('team_id', teamId)
        .order('name');
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!teamId,
  });

  const { data: teamData } = useQuery({
    queryKey: ['team-settings', teamId],
    queryFn: async () => {
      const { data, error } = await supabase.from('teams').select('name').eq('id', teamId).single();
      if (error) throw error;
      return data;
    },
    enabled: !!teamId,
  });

  // Initialize teams and load existing data
  useEffect(() => {
    if (!isOpen) return;

    let current = true;
    const initializeData = async () => {
      setLoadState('loading');
      setTeamSelections([]);
      logger.log('Initializing team selection data...');
      
      // Determine number of teams from event data
      let teamCount = 1;
      if (event.teams && Array.isArray(event.teams)) {
        teamCount = Math.max(event.teams.length, 1);
      } else if (event.teams && typeof event.teams === 'string') {
        try {
          const parsedTeams = JSON.parse(event.teams);
          if (Array.isArray(parsedTeams)) {
            teamCount = Math.max(parsedTeams.length, 1);
          }
        } catch (e) {
          logger.warn('Could not parse teams data:', event.teams);
        }
      }

      // Create initial team selections structure
      const initialTeamSelections: TeamSelection[] = [];
      for (let i = 0; i < teamCount; i++) {
        initialTeamSelections.push({
          teamNumber: i + 1,
          squadPlayers: [],
          periods: [],
          globalCaptainId: undefined,
          performanceCategory: 'none',
          selectedStaff: []
        });
      }

      // Load existing selections from database
      try {
        const { data: existingSelections, error } = await supabase
          .from('event_selections')
          .select(`
            *,
            performance_categories (
              id,
              name
            )
          `)
          .eq('event_id', event.id)
          .eq('team_id', teamId)
          .order('team_number', { ascending: true })
          .order('period_number', { ascending: true });

        if (error) throw error;

        logger.log('Loaded existing selections:', existingSelections);

        if (existingSelections && existingSelections.length > 0) {
          // Expand team slots if DB has more teams than event.teams indicated
          const maxTeamNum = Math.max(...existingSelections.map(s => s.team_number || 1));
          while (initialTeamSelections.length < maxTeamNum) {
            const nextNum = initialTeamSelections.length + 1;
            initialTeamSelections.push({
              teamNumber: nextNum,
              squadPlayers: [],
              periods: [],
              globalCaptainId: undefined,
              performanceCategory: 'none',
              selectedStaff: []
            });
          }

          // Group selections by team number
          const groupedSelections = existingSelections.reduce((acc, selection) => {
            const teamNum = selection.team_number || 1;
            if (!acc[teamNum]) acc[teamNum] = [];
            acc[teamNum].push(selection);
            return acc;
          }, {} as Record<number, any[]>);

          // Helper function to determine position group
          const getPositionGroup = (positionName: string): 'goalkeeper' | 'defender' | 'midfielder' | 'forward' => {
            const pos = positionName?.toLowerCase() || '';
            
            if (pos.includes('goalkeeper') || pos === 'gk' || pos === 'g') {
              return 'goalkeeper';
            } else if (pos.includes('defender') || pos.includes('defence') || pos.startsWith('d')) {
              return 'defender';
            } else if (pos.includes('midfielder') || pos.includes('mid') || pos.startsWith('m') || pos.includes('cam') || pos.includes('cdm')) {
              return 'midfielder';
            } else {
              return 'forward';
            }
          };

          // Update team selections with existing data
          for (const [teamNum, selections] of Object.entries(groupedSelections)) {
            const teamIndex = parseInt(teamNum) - 1;
            if (teamIndex >= 0 && teamIndex < initialTeamSelections.length) {
              const periods: FormationPeriod[] = selections.map(selection => {
                // First, create all position slots from the formation template
                const formations = getFormationsByFormat(event.game_format as any);
                const savedPositions = Array.isArray(selection.player_positions) ? selection.player_positions : [];
                // Teams were once added with a formation that does not exist for smaller games, leaving an empty pitch
                const formation = savedPositions.length > 0 || formations.some(f => f.id === selection.formation)
                  ? selection.formation
                  : startingFormation(event.game_format);
                const formationConfig = formations.find(f => f.id === formation);
                
                let positions: any[] = [];
                
                if (formationConfig) {
                  // Create full template positions with correct coordinates
                  positions = formationConfig.positions.map((pos, index) => ({
                    id: `position-${index}`,
                    positionName: pos.position,
                    abbreviation: pos.position?.substring(0, 2) || '',
                    positionGroup: getPositionGroup(pos.position),
                    x: pos.x,
                    y: pos.y,
                    playerId: undefined
                  }));
                  
                  // Then overlay saved player assignments
                  if (selection.player_positions && Array.isArray(selection.player_positions)) {
                    selection.player_positions.forEach((savedPos: any) => {
                      // Find matching template position by name
                      const matchingIndex = positions.findIndex(
                        p => p.positionName === savedPos.position
                      );
                      
                      if (matchingIndex >= 0) {
                        positions[matchingIndex] = {
                          ...positions[matchingIndex],
                          playerId: savedPos.playerId || savedPos.player_id,
                          abbreviation: savedPos.abbreviation || positions[matchingIndex].abbreviation
                        };
                      }
                    });
                  }
                } else {
                  // Fallback: use saved positions if formation not found
                  positions = (selection.player_positions || []).map((pos: any, index: number) => ({
                    id: `position-${index}`,
                    positionName: pos.position,
                    abbreviation: pos.abbreviation || pos.position?.substring(0, 2) || '',
                    positionGroup: getPositionGroup(pos.position),
                    x: pos.x || 50,
                    y: pos.y || 50,
                    playerId: pos.playerId || pos.player_id
                  }));
                }
                
                return {
                  id: `period-${selection.period_number}`,
                  periodNumber: selection.period_number,
                  formation,
                  duration: selection.duration_minutes,
                  positions,
                  substitutes: selection.substitute_players || [],
                  ...(selection.captain_id ? { captainId: selection.captain_id } : {})
                };
              });

              initialTeamSelections[teamIndex] = {
                ...initialTeamSelections[teamIndex]!,
                periods,
                globalCaptainId: periods[0]?.captainId,
                performanceCategory: selections[0]?.performance_category_id || 'none',
                selectedStaff: extractStaffIds(selections[0]?.staff_selection) || []
              };
            }
          }
        }

        // Ensure teams without periods get a default period with the first formation
        for (let i = 0; i < initialTeamSelections.length; i++) {
          if (initialTeamSelections[i]!.periods.length === 0) {
            const defaultPeriod = createDefaultPeriod(
              event.game_format || '7-a-side', 
              event.game_duration || 50
            );
            initialTeamSelections[i]!.periods = [defaultPeriod];
          }
        }

        if (!current) return;
        logger.log('Final initialized team selections:', initialTeamSelections);
        setTeamSelections(initialTeamSelections);
        setLoadState('ready');
      } catch (error) {
        logger.error('Error loading existing selections:', error);
        if (current) setLoadState('failed');
      }
    };

    initializeData();
    return () => { current = false; };
  }, [isOpen, event.id, teamId, loadAttempt]);

  // When someone replies, show their answer. Only the answers change: the coach may have picks not saved yet.
  const pickedIds = useRef<string[]>([]);
  pickedIds.current = teamSelections.flatMap(team => team.squadPlayers.map(player => player.id));
  useEffect(() => {
    if (!isOpen) return;

    let latestAsk = 0;
    const channel = supabase
      .channel('availability-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_availability', filter: `event_id=eq.${event.id}` },
        async () => {
          const ask = ++latestAsk;
          setRepliesVersion(version => version + 1);
          try {
            const answers = await loadAnswers(event.id, [...new Set(pickedIds.current)]);
            if (ask !== latestAsk) return;
            setTeamSelections(teams => teams.map(team => ({ ...team, squadPlayers: withAnswers(team.squadPlayers, answers) })));
          } catch (error) {
            logger.warn('Could not refresh availability:', error);
          }
        }
      )
      .subscribe();

    return () => {
      latestAsk = -1;
      supabase.removeChannel(channel);
    };
  }, [isOpen, event.id]);

  const getCurrentTeam = (): TeamSelection | null => {
    return teamSelections[currentTeamIndex] || null;
  };

  const updateCurrentTeam = (updates: Partial<TeamSelection>) => {
    setTeamSelections(prevSelections => {
      const updatedSelections = prevSelections.map((team, index) => 
        index === currentTeamIndex ? { ...team, ...updates } : team
      );
      logger.log('Updated current team:', updatedSelections[currentTeamIndex]);
      return updatedSelections;
    });
  };

  const handleSquadChange = (newSquadPlayers: SquadPlayer[]) => {
    logger.log('Squad changed for team', currentTeamIndex + 1, ':', newSquadPlayers);
    
    // Get current periods or create default if none exist
    const existingPeriods = currentTeam?.periods || [];
    const updatedPeriods = existingPeriods.length > 0 ? [...existingPeriods] : [];
    
    // Ensure Period 1 exists
    if (updatedPeriods.length === 0) {
      updatedPeriods.push(createDefaultPeriod(event.game_format || '11-a-side', event.game_duration));
    }
    
    // Get all player IDs currently assigned to positions or substitutes across all periods
    const assignedPlayerIds = new Set<string>();
    updatedPeriods.forEach(period => {
      period.positions.forEach(pos => {
        if (pos.playerId) assignedPlayerIds.add(pos.playerId);
      });
      period.substitutes.forEach(subId => assignedPlayerIds.add(subId));
    });
    
    // Add unassigned players to Period 1's substitutes
    const period1 = updatedPeriods[0];
    const unassignedPlayers = newSquadPlayers
      .filter(player => !assignedPlayerIds.has(player.id))
      .map(player => player.id);
    
    if (period1 && unassignedPlayers.length > 0) {
      period1.substitutes = [...period1.substitutes, ...unassignedPlayers];
    }
    
    updateCurrentTeam({ 
      squadPlayers: newSquadPlayers,
      periods: updatedPeriods
    });
  };

  const handleStaffChange = (staffIds: string[]) => {
    logger.log('Staff changed for team', currentTeamIndex + 1, ':', staffIds);
    updateCurrentTeam({ selectedStaff: staffIds });
  };

  /** Saves the line-ups; false when they were not saved. */
  const saveSelections = async (): Promise<boolean> => {
    if (teamSelections.length === 0) {
      toast.error('Please create at least one team before saving');
      return false;
    }

    logger.log('Saving team selections:', teamSelections);
    setSaving(true);
    
    try {
      // Create new selections for each team
      const selectionsToInsert = [];
      
      for (const team of teamSelections) {
        logger.log(`Processing team ${team.teamNumber} with ${team.periods.length} periods and ${team.squadPlayers.length} squad players`);
        
        // Create a default period if no periods exist but squad players are present
        const periodsToSave = team.periods.length > 0 ? team.periods : 
          team.squadPlayers.length > 0 ? [{
            id: `period-1`,
            periodNumber: 1,
            formation: startingFormation(event.game_format),
            duration: event.game_duration || 90,
            positions: [],
            substitutes: [],
            captainId: team.globalCaptainId
          }] : [];

        for (const period of periodsToSave) {
          const playerPositions = period.positions
            .filter(pos => pos.playerId)
            .map(pos => ({
              playerId: pos.playerId,
              player_id: pos.playerId,
              position: pos.positionName,
              abbreviation: pos.abbreviation,
              positionGroup: pos.positionGroup,
              x: pos.x,
              y: pos.y,
              isSubstitute: false,
              minutes: period.duration
            }));

          selectionsToInsert.push({
            event_id: event.id,
            team_id: teamId,
            team_number: team.teamNumber,
            period_number: period.periodNumber,
            formation: period.formation,
            duration_minutes: period.duration,
            captain_id: team.globalCaptainId || null,
            performance_category_id: (team.performanceCategory === 'none' ? null : team.performanceCategory) ?? null,
            player_positions: playerPositions,
            substitute_players: period.substitutes,
            staff_selection: (team.selectedStaff || []).map(staffId => ({ staffId }))
          });
        }
      }

      if (selectionsToInsert.length > 0) {
        const { error: upsertError } = await supabase
          .from('event_selections')
          .upsert(selectionsToInsert, {
            onConflict: 'event_id,team_id,team_number,period_number',
            ignoreDuplicates: false,
          });

        if (upsertError) throw upsertError;
      }

      // Update the event's teams data
      const { error: updateEventError } = await supabase
        .from('events')
        .update({ 
          teams: teamSelections.map(team => team.teamNumber.toString())
        })
        .eq('id', event.id);

      if (updateEventError) {
        logger.error('Error updating event teams:', updateEventError);
      }

      toast.success('Session saved');
      return true;
    } catch (error) {
      logger.error('Error saving selections:', error);
      toast.error('The session wasn\'t saved. Your changes are still here: check your connection and try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Closes only once everything is saved, so a failed save never loses the coach's changes. */
  const saveAndClose = async () => {
    setSaving(true);
    const planSaved = !trainingPlanRef.current || (await trainingPlanRef.current.save());
    const selectionsSaved = await saveSelections();
    if (planSaved && selectionsSaved) onClose();
  };

  const currentTeam = getCurrentTeam();

  const pages = [
    { key: 'squad', label: 'Players' },
    { key: 'staff', label: 'Staff' },
    { key: 'training-plan', label: 'Session plan' },
  ];
  const groupName = (team: TeamSelection) => performanceCategories.find((category) => category.id === team.performanceCategory)?.name ?? `Group ${team.teamNumber}`;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-background p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] md:h-[94vh] md:w-[96vw] md:max-w-[1320px] md:rounded-[22px] md:border [&>button:last-child]:hidden">
        <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 md:px-6">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate font-display text-[30px] font-bold uppercase leading-9 md:text-[38px] md:leading-[44px]">Plan the session</DialogTitle>
            <DialogDescription className="truncate text-[15px] text-muted-foreground">
              {[teamData?.name, format(parseISO(event.date.slice(0, 10)), 'EEEE d MMMM')].filter(Boolean).join(' · ')}
            </DialogDescription>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="order-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground md:order-4"><X className="h-5 w-5" /></button>
          <div className="order-3 flex w-full flex-wrap gap-2 md:w-auto">
            {pages.map((page) => <Chip key={page.key} on={activeTab === page.key} onClick={() => setActiveTab(page.key)}>{page.label}</Chip>)}
            {!isReadOnly ? <Button className="ml-auto h-11 px-6 md:ml-4" disabled={saving || loadState !== 'ready'} onClick={() => void saveAndClose()}>{saving ? 'Saving…' : 'Save session'}</Button> : null}
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-6">
          {loadState === 'failed' ? (
            <div role="alert" className="flex flex-col items-center gap-4 px-6 py-16 text-center">
              <div className="space-y-1">
                <p className="text-[17px] font-semibold">The session couldn't be opened</p>
                <p className="text-[15px] text-muted-foreground">Nothing has been changed. Check your connection and try again.</p>
              </div>
              <Button onClick={() => setLoadAttempt(attempt => attempt + 1)}>Try again</Button>
            </div>
          ) : isInitializing || !currentTeam ? (
            <div role="status" aria-label="Loading" className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
          ) : (
            <>
              {teamSelections.length > 1 ? (
                <div className="mb-5 flex flex-wrap gap-2">
                  {teamSelections.map((team, index) => <Chip key={team.teamNumber} on={index === currentTeamIndex} onClick={() => setCurrentTeamIndex(index)}>{groupName(team)}</Chip>)}
                </div>
              ) : null}
              {activeTab === 'squad' ? (
                <div className="space-y-5">
                  <GuestPlayers
                    event={{ occasion: { eventId: event.id }, title: eventName({ type: event.event_type, title: event.title, opponent: event.opponent ?? null }), teamId, date: event.date.slice(0, 10), type: event.event_type, startTime: event.start_time?.slice(0, 5) ?? null, endTime: event.end_time?.slice(0, 5) ?? null }}
                    onChanged={() => setGuestsVersion((version) => version + 1)}
                  />
                  <AvailabilityDrivenSquadManagement
                    key={`team-${currentTeamIndex}-${guestsVersion}`}
                    teamId={teamId}
                    eventId={event.id}
                    onSquadChange={handleSquadChange}
                    allTeamSelections={teamSelections}
                    currentTeamIndex={currentTeamIndex}
                    repliesVersion={repliesVersion}
                    readOnly={isReadOnly}
                  />
                </div>
              ) : null}
              {activeTab === 'staff' ? (
                <div className="mx-auto max-w-3xl"><EventStaffAssignmentSection eventId={event.id} teamId={teamId} selectedStaff={currentTeam.selectedStaff || []} onStaffChange={handleStaffChange} readOnly={isReadOnly} /></div>
              ) : null}
              {activeTab === 'training-plan' || planOpened ? (
                <div hidden={activeTab !== 'training-plan'}>
                  <TrainingPlanEditor
                    ref={trainingPlanRef}
                    teamId={teamId}
                    eventId={event.id}
                    squadPlayers={currentTeam.squadPlayers}
                    teamNumber={currentTeam.teamNumber}
                    showing={activeTab === 'training-plan'}
                    {...(currentTeam.performanceCategory !== undefined ? { performanceCategoryId: currentTeam.performanceCategory } : {})}
                  />
                </div>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
