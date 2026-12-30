
import { pickedName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Save, Users, Gamepad2, Target, Plus, X, FileText, Loader2, UserPlus, Lock, Unlock, Clipboard, Sparkles, ChevronLeft, UserCheck } from 'lucide-react';
import { format as formatDate, parseISO } from 'date-fns';
import { GameDayStyleFormationEditor } from './GameDayStyleFormationEditor';
import { MatchDayPackView } from './MatchDayPackView';
import { TrainingPlanEditor, TrainingPlanEditorHandle } from './TrainingPlanEditor';
import { SquadPlayer, FormationPeriod, TeamSelectionState } from '@/types/teamSelection';
import { DatabaseEvent } from '@/types/event';
import { GuestPlayers } from '@/components/academy/CallUp';
import { eventName } from '@/lib/academy/squads';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { AvailabilityDrivenSquadManagement } from './AvailabilityDrivenSquadManagement';
import { loadAnswers, withAnswers } from '@/lib/event-availability';
import { getFormationsByFormat, getPositionsForFormation, startingFormation } from '@/utils/formationUtils';
import { PlayDownNotice } from '@/components/academy/PlayDownNotice';
import { EventStaffAssignmentSection } from './EventStaffAssignmentSection';
import { AITeamBuilderDialog } from './AITeamBuilderDialog';
import { LineupSharing, useLineupSeenBy } from './LineupSharing';
import { useEffectiveRole } from '@/hooks/useEffectiveRole';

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

// Mirror of GameDayStyleFormationEditor's position-group classifier
const getPositionGroupFromName = (positionName: string): 'goalkeeper' | 'defender' | 'midfielder' | 'forward' => {
  const n = (positionName || '').toLowerCase();
  if (n.includes('goalkeeper')) return 'goalkeeper';
  if (n.includes('defender')) return 'defender';
  if (n.includes('midfielder')) return 'midfielder';
  if (n.includes('striker') || n.includes('attacking')) return 'forward';
  return 'midfielder';
};

const getDefaultAbbrev = (positionName: string): string => {
  const map: Record<string, string> = {
    'Goalkeeper': 'GK',
    'Defender Left': 'DL', 'Defender Right': 'DR', 'Defender Centre': 'DC',
    'Defender Centre Left': 'DCL', 'Defender Centre Right': 'DCR',
    'Midfielder Left': 'ML', 'Midfielder Right': 'MR', 'Midfielder Centre': 'MC',
    'Midfielder Centre Left': 'MCL', 'Midfielder Centre Right': 'MCR',
    'Defensive Midfielder Left': 'DML', 'Defensive Midfielder Right': 'DMR', 'Defensive Midfielder Centre': 'DMC',
    'Attacking Midfielder Left': 'AML', 'Attacking Midfielder Right': 'AMR', 'Attacking Midfielder Centre': 'AMC',
    'Attacking Midfielder Centre Left': 'AMCL', 'Attacking Midfielder Centre Right': 'AMCR',
    'Striker Left': 'SL', 'Striker Right': 'SR', 'Striker Centre': 'SC',
    'Striker Centre Left': 'SCL', 'Striker Centre Right': 'SCR',
  };
  return map[positionName] || positionName.split(' ').map(w => w[0]).join('').toUpperCase();
};

// Build new position slots for a formation, preserving prior player assignments by name then group.
// Orphans (players whose old position has no match in the new formation) are returned for benching.
const applyFormationChange = (
  oldPositions: Array<any>,
  oldSubstitutes: string[],
  newFormationId: string,
  gameFormat: string,
): { positions: Array<any>; substitutes: string[] } => {
  const slots = getPositionsForFormation(newFormationId, gameFormat as any);
  const newPositions = slots.map((pos) => ({
    id: `position-${Math.random().toString(36).substr(2, 9)}`,
    positionName: pos.position,
    abbreviation: getDefaultAbbrev(pos.position),
    positionGroup: getPositionGroupFromName(pos.position),
    x: pos.x,
    y: pos.y,
    playerId: undefined as string | undefined,
  }));

  (oldPositions || []).forEach((oldPos: any) => {
    if (!oldPos?.playerId) return;
    let idx = newPositions.findIndex(p => p.positionName === oldPos.positionName && !p.playerId);
    if (idx === -1) {
      const grp = getPositionGroupFromName(oldPos.positionName);
      idx = newPositions.findIndex(p => getPositionGroupFromName(p.positionName) === grp && !p.playerId);
    }
    const targetPos = idx !== -1 ? newPositions[idx] : undefined;
    if (targetPos) targetPos.playerId = oldPos.playerId;
  });

  const assigned = new Set(newPositions.filter(p => p.playerId).map(p => p.playerId));
  const previous = (oldPositions || []).filter((p: any) => p?.playerId).map((p: any) => p.playerId as string);
  const orphans = previous.filter(id => !assigned.has(id));
  const substitutes = [
    ...(oldSubstitutes || []).filter(id => !orphans.includes(id)),
    ...orphans,
  ];

  return { positions: newPositions, substitutes };
};

interface TeamSelection {
  teamNumber: number;
  squadPlayers: SquadPlayer[];
  periods: FormationPeriod[];
  globalCaptainId?: string | undefined;
  performanceCategory?: string | undefined;
  isPositionsLocked?: boolean | undefined;
  selectedStaff?: string[] | undefined;
}

interface EnhancedTeamSelectionManagerProps {
  event: DatabaseEvent;
  teamId?: string;
  isOpen: boolean;
  onClose: () => void;
  initialTeamIndex?: number;
}

export const EnhancedTeamSelectionManager: React.FC<EnhancedTeamSelectionManagerProps> = ({
  event,
  teamId: propTeamId,
  isOpen,
  onClose,
  initialTeamIndex
}) => {
  const { user } = useAuth();
  const isMobile = useMobileDetection();
  const { isRestrictedParent, isRestrictedPlayer } = useEffectiveRole();
  const teamId = propTeamId || event.team_id;
  const lineupSeenBy = useLineupSeenBy(event.id, teamId);
  
  // Formation tab is read-only for restricted parents/players (no staff access)
  const isFormationReadOnly = isRestrictedParent || isRestrictedPlayer;
  const [teamSelections, setTeamSelections] = useState<TeamSelection[]>([]);
  const [currentTeamIndex, setCurrentTeamIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  // Nothing can be changed or saved until the saved line-ups have been read: saving blanks would replace them
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const isInitializing = loadState === 'loading';
  const [activeTab, setActiveTab] = useState('squad');
  const [showMatchDayPack, setShowMatchDayPack] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [repliesVersion, setRepliesVersion] = useState(0);
  // Goes up when somebody is called up from another squad, so the squad is read again.
  const [guestsVersion, setGuestsVersion] = useState(0);
  const [staffLinksRefresh, setStaffLinksRefresh] = useState(0);
  const [hasAutoSyncedFormation, setHasAutoSyncedFormation] = useState(false);
  const [showAIBuilder, setShowAIBuilder] = useState(false);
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

  // Load team name display option and kit designs
const { data: teamData } = useQuery({
  queryKey: ['team-settings', teamId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('teams')
      .select('name, kit_designs')
      .eq('id', teamId)
      .single();
      
      if (error) throw error;
      return data;
    },
    enabled: !!teamId,
  });

  // Load staff for coach display next to team groups
  const { data: teamStaffList = [] } = useQuery({
    queryKey: ['team-staff-lookup', teamId],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc('get_consolidated_team_staff', { p_team_id: teamId });
      if (error) return [];
      return (data || []).map((s: any) => ({
        id: s.linked_user_id || s.id,
        name: s.name || 'Unknown',
        role: s.role || '',
      })).filter((s: any) => s.id);
    },
    enabled: !!teamId,
  });

  const getStaffNamesForTeam = (staffIds: string[]): string[] => {
    return staffIds
      .map(id => teamStaffList.find((s: any) => s.id === id)?.name)
      .filter((n): n is string => !!n);
  };

  // Get the appropriate kit design based on event kit selection
  const getEventKitDesign = () => {
    if (!teamData?.kit_designs) return undefined;
    const kitSelection = event.kit_selection || 'home';
    return teamData.kit_designs[kitSelection as keyof typeof teamData.kit_designs];
  };

  // Get goalkeeper kit design
  const getGoalkeeperKitDesign = () => {
    if (!teamData?.kit_designs) return undefined;
    const designs = teamData.kit_designs as { goalkeeper?: any };
    return designs.goalkeeper;
  };

  const eventKitDesign = getEventKitDesign();
  const goalkeeperKitDesign = getGoalkeeperKitDesign();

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

  // Auto-sync formation coordinates when formation tab opens
  useEffect(() => {
    if (!isOpen || activeTab !== 'formation' || hasAutoSyncedFormation) return;
    if (teamSelections.length === 0) return;
    
    const currentTeam = teamSelections[currentTeamIndex];
    if (!currentTeam || currentTeam.periods.length === 0) return;
    
    logger.log('Auto-syncing formation layouts on tab open');
    
    // Helper function for consistent position abbreviations
    const getPositionAbbreviation = (positionName: string): string => {
      const positionMap: Record<string, string> = {
        'Goalkeeper': 'GK',
        'Defender Left': 'DL',
        'Defender Centre': 'DC',
        'Defender Right': 'DR',
        'Defender Centre Left': 'DCL',
        'Defender Centre Right': 'DCR',
        'Midfielder Left': 'ML',
        'Midfielder Centre': 'MC',
        'Midfielder Right': 'MR',
        'Midfielder Centre Left': 'MCL',
        'Midfielder Centre Right': 'MCR',
        'Midfielder Defensive': 'DM',
        'Midfielder Attacking': 'AM',
        'Midfielder Attacking Left': 'AML',
        'Midfielder Attacking Right': 'AMR',
        'Midfielder Attacking Centre': 'AMC',
        'Striker Left': 'STL',
        'Striker Centre': 'STC',
        'Striker Right': 'STR',
        'Forward Left': 'FL',
        'Forward Centre': 'FC',
        'Forward Right': 'FR',
        'Wing Left': 'LW',
        'Wing Right': 'RW',
        'Winger Left': 'LW',
        'Winger Right': 'RW',
      };
      return positionMap[positionName] || positionName.slice(0, 3).toUpperCase();
    };

    // Helper to create position slots from formation
    const createPositionSlots = (formationId: string): any[] => {
      const formations = getFormationsByFormat(event.game_format as any);
      const formation = formations.find(f => f.id === formationId);
      if (!formation) return [];
      
      return formation.positions.map((pos, index) => ({
        id: `position-${index}`,
        positionName: pos.position,
        abbreviation: getPositionAbbreviation(pos.position),
        positionGroup: pos.position.toLowerCase().includes('goalkeeper') ? 'goalkeeper' :
                       pos.position.toLowerCase().includes('def') ? 'defender' :
                       pos.position.toLowerCase().includes('mid') ? 'midfielder' : 'forward',
        x: pos.x,
        y: pos.y,
        playerId: undefined
      }));
    };
    
    let needsUpdate = false;
    const updatedPeriods = currentTeam.periods.map(period => {
      const templatePositions = createPositionSlots(period.formation);
      
      // Check if update is needed
      const positionsNeedUpdate = period.positions.some((pos, idx) => {
        const template = templatePositions[idx];
        return template && (
          Math.abs(pos.x - template.x) > 0.1 ||
          Math.abs(pos.y - template.y) > 0.1
        );
      });
      
      if (!positionsNeedUpdate) return period;
      
      needsUpdate = true;
      
      // Sync positions while preserving player assignments
      const syncedPositions = period.positions.map((pos, idx) => {
        const template = templatePositions[idx];
        if (!template) return pos;
        
        return {
          ...pos,
          x: template.x,
          y: template.y,
          abbreviation: template.abbreviation,
          positionGroup: template.positionGroup,
          positionName: template.positionName
        };
      });
      
      return {
        ...period,
        positions: syncedPositions
      };
    });
    
    if (needsUpdate) {
      logger.log('Applied auto-sync to formation coordinates');
      updateCurrentTeam({ periods: updatedPeriods });
    }
    
    setHasAutoSyncedFormation(true);
  }, [isOpen, activeTab, hasAutoSyncedFormation, currentTeamIndex, teamSelections, event.game_format]);

  const addTeam = async () => {
    const newTeamNumber = teamSelections.length + 1;
    const defaultPeriod = createDefaultPeriod(
      event.game_format || '7-a-side', 
      event.game_duration || 50
    );
    
    const newTeam: TeamSelection = {
      teamNumber: newTeamNumber,
          squadPlayers: [],
          periods: [defaultPeriod],
          globalCaptainId: undefined,
          performanceCategory: 'none',
          isPositionsLocked: false,
      selectedStaff: []
    };
    
    logger.log('Adding new team:', newTeam);
    
    try {
      // First update the event's teams data
      const { error: updateEventError } = await supabase
        .from('events')
        .update({ 
          teams: [...teamSelections.map(t => t.teamNumber.toString()), newTeamNumber.toString()]
        })
        .eq('id', event.id);

      if (updateEventError) {
        logger.error('Error updating event teams:', updateEventError);
        throw updateEventError;
      }

      // Create initial event_selection record for the new team
      const { data: insertedSelection, error: selectionError } = await supabase
        .from('event_selections')
        .insert({
          event_id: event.id,
          team_id: teamId,
          team_number: newTeamNumber,
          period_number: 1,
          formation: startingFormation(event.game_format),
          duration_minutes: event.game_duration || 90,
          player_positions: [],
          substitute_players: [],
          staff_selection: [],
          performance_category_id: null
        })
        .select()
        .single();

      if (selectionError) {
        logger.error('Error creating initial selection record:', selectionError);
        throw selectionError;
      }

      logger.log('Successfully saved new team to database:', insertedSelection);
      
      // Update local state
      const updatedTeamSelections = [...teamSelections, newTeam];
      setTeamSelections(updatedTeamSelections);
      setCurrentTeamIndex(teamSelections.length);
      setActiveTab('squad');
      
      toast.success('New team added and saved successfully');
    } catch (error) {
      logger.error('Error saving new team:', error);
      toast.error('Failed to save new team');
    }
  };

  const deleteTeam = async (teamIndex: number) => {
    if (teamSelections.length <= 1) {
      toast.error('Cannot delete the last remaining team');
      return;
    }

    const teamToDelete = teamSelections[teamIndex];
    if (!teamToDelete) return;

    logger.log('Deleting team:', teamToDelete.teamNumber);
    
    try {
      // Delete from database
      const { error: deleteError } = await supabase
        .from('event_selections')
        .delete()
        .eq('event_id', event.id)
        .eq('team_id', teamId)
        .eq('team_number', teamToDelete.teamNumber);

      if (deleteError) {
        logger.error('Error deleting team from database:', deleteError);
        throw deleteError;
      }

      // Update local state
      const updatedTeamSelections = teamSelections.filter((_, index) => index !== teamIndex);
      
      // Renumber teams to maintain sequential order
      const renumberedTeams = updatedTeamSelections.map((team, index) => ({
        ...team,
        teamNumber: index + 1
      }));

      setTeamSelections(renumberedTeams);
      
      // Adjust current team index if necessary
      if (currentTeamIndex >= teamIndex) {
        setCurrentTeamIndex(Math.max(0, currentTeamIndex - 1));
      }

      // Update event's teams data
      const { error: updateEventError } = await supabase
        .from('events')
        .update({ 
          teams: renumberedTeams.map(team => team.teamNumber.toString())
        })
        .eq('id', event.id);

      if (updateEventError) {
        logger.error('Error updating event teams:', updateEventError);
      }
      
      toast.success('Team deleted successfully');
    } catch (error) {
      logger.error('Error deleting team:', error);
      toast.error('Failed to delete team');
    }
  };

  const isTrainingEvent = event?.event_type === 'training';

  const getCurrentTeam = (): TeamSelection | null => {
    return teamSelections[currentTeamIndex] || null;
  };

  const handleTogglePositionsLock = () => {
    const currentTeam = getCurrentTeam();
    if (!currentTeam) return;
    
    const newLockedState = !currentTeam.isPositionsLocked;
    updateCurrentTeam({ isPositionsLocked: newLockedState });
    toast.success(newLockedState ? 'Player positions locked' : 'Player positions unlocked');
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

  const handlePeriodsChange = (periods: FormationPeriod[]) => {
    updateCurrentTeam({ periods });
  };

  const handleCaptainChange = (captainId: string) => {
    const actualCaptainId = captainId === 'no-captain' ? undefined : captainId;
    
    const updatedPeriods: FormationPeriod[] = getCurrentTeam()?.periods.map(period => {
      const { captainId: _previousCaptainId, ...rest } = period;
      return actualCaptainId !== undefined ? { ...rest, captainId: actualCaptainId } : rest;
    }) || [];
    
    updateCurrentTeam({ 
      globalCaptainId: actualCaptainId,
      periods: updatedPeriods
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

  const handlePerformanceCategoryChange = async (categoryId: string) => {
    const actualCategoryId = categoryId === 'none' ? null : categoryId;
    const teamNumber = currentTeamIndex + 1;
    
    // Update local state immediately (optimistic update)
    updateCurrentTeam({ performanceCategory: categoryId });
    
    logger.log('Saving performance category:', { 
      categoryId: actualCategoryId, 
      teamId, 
      eventId: event.id, 
      teamNumber 
    });
    
      try {
        // Ensure event_selection record exists first
        const { data: existingSelections, error: checkError } = await supabase
          .from('event_selections')
          .select('id')
          .eq('event_id', event.id)
          .eq('team_id', teamId)
          .eq('team_number', teamNumber);

        if (checkError) {
          logger.error('Error checking existing selection:', checkError);
          throw checkError;
        }

        const existingSelection = Array.isArray(existingSelections)
          ? existingSelections[0]
          : existingSelections || null;

        if (existingSelection) {
        // Update existing record
        const { error: updateError } = await supabase
          .from('event_selections')
          .update({ 
            performance_category_id: actualCategoryId,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingSelection.id);

        if (updateError) {
          logger.error('Error updating performance category:', updateError);
          throw updateError;
        }
      } else {
        // Create new record
        const { error: insertError } = await supabase
          .from('event_selections')
          .insert({
            event_id: event.id,
            team_id: teamId,
            team_number: teamNumber,
            period_number: 1,
            formation: startingFormation(event.game_format),
            duration_minutes: event.game_duration || 90,
            player_positions: [],
            substitute_players: [],
            staff_selection: [],
            performance_category_id: actualCategoryId
          });

        if (insertError) {
          logger.error('Error creating new selection:', insertError);
          throw insertError;
        }
      }

      const categoryName = actualCategoryId 
        ? performanceCategories.find(c => c.id === actualCategoryId)?.name || 'Unknown'
        : 'None';
      toast.success(`Performance category saved: ${categoryName}`);
      
    } catch (error: any) {
      logger.error('Error saving performance category:', error);
      toast.error(`Failed to save performance category: ${error.message}`);
      
      // Revert local state on error
      updateCurrentTeam({ performanceCategory: 'none' });
    }
  };

  const handleApplyAISelection = (periods: FormationPeriod[], captainId?: string, reasoning?: string) => {
    logger.log('Applying AI selection:', { periods, captainId, reasoning });
    updateCurrentTeam({ 
      periods,
      globalCaptainId: captainId
    });
    if (reasoning) {
      toast.success(reasoning);
    }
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

      toast.success('Team selections saved successfully!');
      return true;
    } catch (error) {
      logger.error('Error saving selections:', error);
      toast.error('Team selection not saved. Your changes are still here: check your connection and try again.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  /** Closes only once everything is saved, so a failed save never loses the coach's changes. */
  const saveAndClose = async () => {
    setSaving(true);
    const planSaved = !isTrainingEvent || !trainingPlanRef.current || (await trainingPlanRef.current.save());
    const selectionsSaved = await saveSelections();
    if (planSaved && selectionsSaved) onClose();
  };

  const handleCopyTeams = async () => {
    try {
      let copyText = `${event.title}\n`;
      copyText += `${event.date}\n\n`;

      teamSelections.forEach((team) => {
        const captainPlayer = team.squadPlayers.find(p => p.id === team.globalCaptainId);
        const captainText = captainPlayer 
          ? `(Captain: ${pickedName(captainPlayer)} #${captainPlayer.squadNumber})`
          : '';

        copyText += `Team ${team.teamNumber} ${captainText}\n`;
        
        team.squadPlayers.forEach((player, index) => {
          copyText += `${index + 1}. ${pickedName(player)} (#${player.squadNumber})\n`;
        });
        
        copyText += `\n`;
      });

      await navigator.clipboard.writeText(copyText);
      toast.success('Team lists copied to clipboard!');
    } catch (error) {
      logger.error('Error copying teams:', error);
      toast.error('Failed to copy team lists');
    }
  };

  const currentTeam = getCurrentTeam();

return (
  <>
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className={`sm:max-w-6xl xl:max-w-7xl w-full max-w-[95vw] max-h-[92vh] overflow-hidden p-0 [&>button]:hidden ${isMobile ? 'border-0 bg-transparent shadow-none p-0 max-w-none w-screen top-0 left-0 translate-x-0 translate-y-0 h-[100dvh] max-h-[100dvh] rounded-none' : ''}`}>
        <div className={`${isMobile ? 'h-full ios-wallpaper-dawn text-white pb-[env(safe-area-inset-bottom)]' : 'h-[88vh] bg-background rounded-xl'} flex flex-col min-h-0 w-full max-w-full overflow-hidden`}>
          {/* Simplified Header - Single action row */}
          <div className={`border-b ${isMobile ? 'border-white/10 px-3 py-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] bg-white/[0.03]' : 'px-4 py-3'}`}>
            <div className="flex items-center gap-2">
              {/* Back / Close - left */}
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                className={`${isMobile ? 'h-10 w-10 text-white hover:bg-white/10' : 'h-8 w-8'} p-0 shrink-0`}
                aria-label="Close"
              >
                {isMobile ? <ChevronLeft className="h-5 w-5" /> : <X className="h-4 w-4" />}
              </Button>

              {/* Title */}
              <div className={`flex-1 min-w-0 text-center ${isMobile ? 'text-white' : ''}`}>
                <div className={`${isMobile ? 'text-[10px] uppercase tracking-wider text-white/55' : 'text-xs uppercase tracking-wider text-muted-foreground'}`}>
                  Team Selection
                </div>
                <div className={`truncate font-semibold ${isMobile ? 'text-sm text-white' : 'text-sm'}`}>
                  {teamData?.name || event.title}
                </div>
              </div>

              {/* Save & Close - right */}
              {!isFormationReadOnly ? (
                <Button
                  onClick={saveAndClose}
                  disabled={saving || loadState !== 'ready'}
                  size="sm"
                  className={`${isMobile ? 'h-10 px-3 bg-primary text-primary-foreground' : 'h-8 px-3'} shrink-0`}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  <span className="ml-1.5 text-xs">Save & Close</span>
                </Button>
              ) : (
                <div className={`${isMobile ? 'h-10 w-10' : 'h-8 w-8'} shrink-0`} />
              )}
            </div>
          </div>

        {!isTrainingEvent && !isFormationReadOnly && currentTeam && <PlayDownNotice players={currentTeam.squadPlayers} day={event.date.slice(0, 10)} />}

        {/* Persistent 3-box hero - all tabs (mobile, non-training) */}
        {isMobile && !isTrainingEvent && currentTeam && (
          <div className="px-3 pt-2 pb-1 flex-shrink-0">
            <div className="grid grid-cols-3 gap-2 items-stretch">
              {/* Left: Performance Category picker */}
              {!isFormationReadOnly && performanceCategories.length > 0 ? (
                <Select
                  value={currentTeam.performanceCategory || 'none'}
                  onValueChange={handlePerformanceCategoryChange}
                >
                  <SelectTrigger className="ios-card h-auto p-2 flex flex-col items-center justify-center text-center border-0 bg-white/[0.04] [&>svg]:hidden gap-0">
                    <div className="text-[9px] uppercase tracking-wider text-muted-foreground leading-tight mb-0.5">Category</div>
                    <div className="text-sm font-semibold text-white leading-tight truncate w-full">
                      {(() => {
                        const cat = performanceCategories.find(c => c.id === currentTeam.performanceCategory);
                        return cat ? cat.name : 'None';
                      })()}
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No category</SelectItem>
                    {performanceCategories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="ios-card p-2 flex flex-col items-center justify-center text-center">
                  <div className="text-[9px] uppercase tracking-wider text-muted-foreground leading-tight mb-0.5">Category</div>
                  <div className="text-sm font-semibold text-white leading-tight">
                    {(() => {
                      const cat = performanceCategories.find(c => c.id === currentTeam.performanceCategory);
                      return cat ? cat.name : '—';
                    })()}
                  </div>
                </div>
              )}

              {/* Centre: Formation picker */}
              {!isFormationReadOnly && currentTeam.periods[0] ? (
                <Select
                  value={currentTeam.periods[0]?.formation || ''}
                  onValueChange={(value) => {
                    const updatedPeriods = currentTeam.periods.map((p, i) => {
                      if (i !== 0) return p;
                      const { positions, substitutes } = applyFormationChange(
                        p.positions || [],
                        p.substitutes || [],
                        value,
                        event.game_format || '11-a-side',
                      );
                      return { ...p, formation: value, positions, substitutes };
                    });
                    handlePeriodsChange(updatedPeriods);
                  }}
                >
                  <SelectTrigger className="rounded-2xl bg-primary/25 border border-primary/40 h-auto p-2 flex flex-col items-center justify-center text-center [&>svg]:hidden gap-0">
                    <div className="text-[9px] uppercase tracking-wider text-muted-foreground leading-tight mb-0.5">Formation</div>
                    <div className="text-base font-bold text-white leading-tight">
                      {currentTeam.periods[0]?.formation || '—'}
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {getFormationsByFormat(event.game_format as any).map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="rounded-2xl bg-primary/25 border border-primary/40 p-2 flex flex-col items-center justify-center text-center">
                  <div className="text-[9px] uppercase tracking-wider text-muted-foreground leading-tight mb-0.5">Formation</div>
                  <div className="text-base font-bold text-white leading-tight">
                    {currentTeam.periods[0]?.formation || '—'}
                  </div>
                </div>
              )}

              {/* Right: Opponent + Date — also acts as team switcher when multiple teams exist */}
              {teamSelections.length > 1 ? (
                <Select
                  value={String(currentTeamIndex)}
                  onValueChange={(v) => setCurrentTeamIndex(parseInt(v, 10))}
                >
                  <SelectTrigger className="ios-card h-auto p-2 flex flex-col items-center justify-center text-center border-0 bg-white/[0.04] [&>svg]:hidden gap-0 min-w-0 overflow-hidden">
                    <div className="text-[9px] uppercase tracking-wider text-muted-foreground leading-tight mb-0.5 truncate w-full">
                      {event.opponent ? (event.is_home ? 'Home · vs' : 'Away · vs') : 'Date'}
                    </div>
                    <div className="text-sm font-semibold text-white leading-tight truncate w-full">
                      {event.opponent || (event.date ? formatDate(parseISO(event.date), 'EEE d MMM') : '—')}
                    </div>
                    {event.opponent && event.date && (
                      <div className="text-[9px] text-muted-foreground leading-tight mt-0.5 truncate w-full">
                        {formatDate(parseISO(event.date), 'EEE d MMM')}
                      </div>
                    )}
                  </SelectTrigger>
                  <SelectContent>
                    {teamSelections.map((t, i) => {
                      const cat = performanceCategories.find(c => c.id === t.performanceCategory);
                      const label = cat ? cat.name : `Team ${i + 1}`;
                      const coaches = getStaffNamesForTeam(t.selectedStaff || []);
                      return (
                        <SelectItem key={i} value={String(i)}>
                          <div className="flex flex-col">
                            <span>{label}</span>
                            {coaches.length > 0 && (
                              <span className="text-xs text-muted-foreground">{coaches.join(', ')}</span>
                            )}
                          </div>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              ) : (
                <div className="ios-card p-2 flex flex-col items-center justify-center text-center min-w-0 overflow-hidden">
                  <div className="text-[9px] uppercase tracking-wider text-muted-foreground leading-tight mb-0.5 truncate w-full">
                    {event.opponent ? (event.is_home ? 'Home · vs' : 'Away · vs') : 'Date'}
                  </div>
                  <div className="text-sm font-semibold text-white leading-tight truncate w-full">
                    {event.opponent || (event.date ? formatDate(parseISO(event.date), 'EEE d MMM') : '—')}
                  </div>
                  {event.opponent && event.date && (
                    <div className="text-[9px] text-muted-foreground leading-tight mt-0.5 truncate w-full">
                      {formatDate(parseISO(event.date), 'EEE d MMM')}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Coaches assigned to this team group */}
        {isMobile && currentTeam && (currentTeam.selectedStaff || []).length > 0 && (() => {
          const coachNames = getStaffNamesForTeam(currentTeam.selectedStaff || []);
          if (coachNames.length === 0) return null;
          return (
            <div className="px-3 pb-1 flex-shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <UserCheck className="w-3 h-3 text-muted-foreground shrink-0" />
                <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Coaches:</span>
                {coachNames.map((name, i) => (
                  <span key={i} className="text-[11px] font-medium text-muted-foreground">{name}</span>
                ))}
              </div>
            </div>
          );
        })()}

        <div className="flex-1 min-h-0 overflow-hidden w-full max-w-full">
          {loadState === 'failed' ? (
            <div role="alert" className="flex flex-col items-center gap-4 px-6 py-16 text-center">
              <div className="space-y-1">
                <p className="font-semibold">Couldn't load the team selection</p>
                <p className="text-sm text-muted-foreground">Nothing has been changed. Check your connection and try again.</p>
              </div>
              <Button onClick={() => setLoadAttempt(attempt => attempt + 1)}>Try again</Button>
            </div>
          ) : null}
          {/* Determine if Formation tab should be shown based on privacy settings */}
          {loadState === 'failed' ? null : (() => {
            const showFormationTab = !(
              (isRestrictedParent && !lineupSeenBy.parents) ||
              (isRestrictedPlayer && !lineupSeenBy.players)
            );
            const tabCount = showFormationTab ? 3 : 2;
            
            return (
              <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full min-h-0 flex flex-col w-full max-w-full">
                <div className={`${isMobile ? 'px-2 pb-2 pt-2' : 'p-6'} flex-shrink-0 w-full max-w-full`}>
                  <TabsList className={`grid w-full grid-cols-${tabCount} ${isMobile ? 'bg-white/[0.06] border border-white/10' : ''}`}>
                    <TabsTrigger value="squad" className={`flex items-center gap-1 ${isMobile ? 'text-xs text-muted-foreground data-[state=active]:bg-white/15 data-[state=active]:text-white' : ''}`}>
                      <Users className="h-3 w-3" />
                      Squad
                    </TabsTrigger>
                    <TabsTrigger value="staff" className={`flex items-center gap-1 ${isMobile ? 'text-xs text-muted-foreground data-[state=active]:bg-white/15 data-[state=active]:text-white' : ''}`}>
                      <UserPlus className="h-3 w-3" />
                      Staff
                    </TabsTrigger>
                    {showFormationTab && (
                      <TabsTrigger value={isTrainingEvent ? "training-plan" : "formation"} className={`flex items-center gap-1 ${isMobile ? 'text-xs text-muted-foreground data-[state=active]:bg-white/15 data-[state=active]:text-white' : ''}`}>
                        <Gamepad2 className="h-3 w-3" />
                        {isTrainingEvent ? "Training Plan" : "Formation"}
                      </TabsTrigger>
                    )}
                  </TabsList>
                </div>

            <div className={`flex-1 min-h-0 px-2 pb-2 w-full max-w-full ${activeTab === 'formation' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
              <TabsContent value="squad" className="mt-0 h-auto data-[state=active]:block data-[state=inactive]:hidden" style={{ height: 'auto' }}>
                {isInitializing ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : currentTeam ? (
                  <div className="space-y-3">
                  {!isTrainingEvent && !isFormationReadOnly ? <LineupSharing eventId={event.id} teamId={teamId} /> : null}
                  <GuestPlayers
                    event={{ occasion: { eventId: event.id }, title: eventName({ type: event.event_type, title: event.title, opponent: event.opponent ?? null }), teamId, date: event.date.slice(0, 10), type: event.event_type, startTime: event.start_time?.slice(0, 5) ?? null, endTime: event.end_time?.slice(0, 5) ?? null }}
                    onChanged={() => setGuestsVersion((version) => version + 1)}
                  />
                  <AvailabilityDrivenSquadManagement
                    key={`team-${currentTeamIndex}-${guestsVersion}`}
                    teamId={teamId}
                    eventId={event.id}
                    {...(currentTeam.globalCaptainId !== undefined ? { globalCaptainId: currentTeam.globalCaptainId } : {})}
                    onSquadChange={handleSquadChange}
                    onCaptainChange={(captainId) => {
                      const actualCaptainId = captainId === '' ? undefined : captainId;
                      handleCaptainChange(actualCaptainId || 'no-captain');
                    }}
                    allTeamSelections={teamSelections}
                    currentTeamIndex={currentTeamIndex}
                    eventType={event.event_type}
                    repliesVersion={repliesVersion}
                  />
                  </div>
                ) : null}
              </TabsContent>

              <TabsContent value="staff" className="mt-0 h-auto data-[state=active]:block data-[state=inactive]:hidden" style={{ height: 'auto' }}>
                {isInitializing ? (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : currentTeam ? (
                  <EventStaffAssignmentSection
                    eventId={event.id}
                    teamId={teamId}
                    selectedStaff={currentTeam.selectedStaff || []}
                    onStaffChange={handleStaffChange}
                    refreshToken={staffLinksRefresh}
                  />
                ) : null}
              </TabsContent>

              {isTrainingEvent ? (
                <TabsContent value="training-plan" {...(planOpened ? { forceMount: true as const } : {})} className="mt-0 h-auto data-[state=active]:block data-[state=inactive]:hidden" style={{ height: 'auto' }}>
                  {currentTeam && (
                    <TrainingPlanEditor
                      ref={trainingPlanRef}
                      teamId={teamId}
                      eventId={event.id}
                      squadPlayers={currentTeam.squadPlayers}
                      teamNumber={currentTeam.teamNumber}
                      showing={activeTab === 'training-plan'}
                      {...(currentTeam.performanceCategory !== undefined ? { performanceCategoryId: currentTeam.performanceCategory } : {})}
                    />
                  )}
                </TabsContent>
              ) : (
                <TabsContent value="formation" className="mt-0 h-full data-[state=active]:flex data-[state=active]:flex-col data-[state=inactive]:hidden overflow-hidden">
                  {!currentTeam || currentTeam.squadPlayers.length === 0 ? (
                    <Card>
                      <CardContent className={`text-center ${isMobile ? 'py-4' : 'py-8'}`}>
                        <Users className={`mx-auto text-muted-foreground mb-2 ${isMobile ? 'h-8 w-8' : 'h-12 w-12'}`} />
                        <h3 className={`font-semibold mb-2 ${isMobile ? 'text-sm' : 'text-lg'}`}>No Squad Selected</h3>
                        <p className={`text-muted-foreground mb-4 ${isMobile ? 'text-xs' : 'text-sm'}`}>
                          Please add players to your squad first before creating formations.
                        </p>
                        <Button onClick={() => setActiveTab('squad')} size={isMobile ? "sm" : "default"}>
                          Go to Squad Management
                        </Button>
                      </CardContent>
                    </Card>
                  ) : (
                    <GameDayStyleFormationEditor
                      squadPlayers={currentTeam.squadPlayers}
                      periods={currentTeam.periods}
                      gameFormat={event.game_format || '7-a-side'}
                      {...(currentTeam.globalCaptainId !== undefined ? { globalCaptainId: currentTeam.globalCaptainId } : {})}
                      onPeriodsChange={handlePeriodsChange}
                      onCaptainChange={handleCaptainChange}
                      gameDuration={event.game_duration || 50}
                      isPositionsLocked={currentTeam.isPositionsLocked || false}
                      eventType={event.event_type}
                      {...(eventKitDesign !== undefined ? { kitDesign: eventKitDesign } : {})}
                      {...(goalkeeperKitDesign !== undefined ? { goalkeeperKitDesign } : {})}
                      readOnly={isFormationReadOnly}
                    />
                  )}
                </TabsContent>
              )}
            </div>
          </Tabs>
            );
          })()}
        </div>
      </div>
      </DialogContent>
    </Dialog>

    {/* Match Day Pack Modal */}
    <Dialog open={showMatchDayPack} onOpenChange={setShowMatchDayPack}>
      <DialogContent className="max-w-[95vw] max-h-[95vh] overflow-hidden p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>Match Day Pack</DialogTitle>
        </DialogHeader>
        <ScrollArea className="h-[95vh] match-day-pack-scroll">
          <MatchDayPackView 
            event={event} 
            onClose={() => setShowMatchDayPack(false)} 
          />
        </ScrollArea>
      </DialogContent>
    </Dialog>


    {/* AI Team Builder Dialog */}
    {currentTeam && (
      <AITeamBuilderDialog
        isOpen={showAIBuilder}
        onClose={() => setShowAIBuilder(false)}
        onApply={handleApplyAISelection}
        teamId={teamId}
        eventId={event.id}
        gameFormat={event.game_format || '11-a-side'}
        gameDuration={event.game_duration || 90}
        teamNumber={currentTeam.teamNumber}
        squadPlayers={currentTeam.squadPlayers}
        {...(currentTeam.periods[0]?.formation !== undefined ? { currentFormation: currentTeam.periods[0].formation } : {})}
      />
    )}
  </>
);
};
