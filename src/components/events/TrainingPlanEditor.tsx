import { pressable } from '@/lib/pressable';
import { shownName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import { useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Plus, Clock, Users, Play, Search, Filter, Upload, Tag, Trash2, Edit, Target, Sparkles, ChevronDown, UserCheck } from 'lucide-react';
import { SessionCarePanel } from '@/components/training/SessionCarePanel';
import { RecommendedDrillsPanel } from '@/components/training/RecommendedDrillsPanel';
import { AITrainingBuilderDialog } from '@/components/training/AITrainingBuilderDialog';
import { DrillLibraryManager } from '@/components/training/DrillLibraryManager';
import type { BuiltDrill } from '@/components/training/drill-board/DrillBuilder';
import { DrillBuilderDialog } from '@/components/training/drill-board/DrillBuilderDialog';
import { DrillPlayer } from '@/components/training/drill-board/DrillPlayer';
import { DrillStill } from '@/components/training/drill-board/DrillStill';
import { useDrillLibrary } from '@/components/training/drill-library/useDrillLibrary';
import { kitFor } from '@/lib/drill-board';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { SquadPlayer } from '@/types/teamSelection';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { useTrainingSession } from '@/hooks/useTrainingSession';

interface Drill {
  id: string;
  name: string;
  description?: string;
  duration_minutes?: number;
  difficulty_level?: 'beginner' | 'intermediate' | 'advanced';
  is_public?: boolean;
  tags?: DrillTag[];
}

interface DrillTag {
  id: string;
  name: string;
  color: string;
}

interface TrainingSessionDrill {
  id: string;
  drill_id?: string;
  custom_drill_name?: string;
  custom_drill_description?: string;
  sequence_order: number;
  duration_minutes: number;
  notes?: string;
  drill?: Drill;
  subgroups?: DrillSubgroup[];
  selected_tags?: DrillTag[];
}

interface DrillSubgroup {
  id: string;
  subgroup_name: string;
  players: string[];
  coach_id?: string;
}

interface EventStaffMember {
  id: string;
  name: string;
  role: string;
}

interface Equipment {
  id: string;
  name: string;
  quantity_needed: number;
  notes?: string;
}

interface TrainingPlanEditorProps {
  teamId: string;
  eventId: string;
  squadPlayers: SquadPlayer[];
  teamNumber: number;
  performanceCategoryId?: string;
  /** False while another tab is in front of it. */
  showing?: boolean;
  onSave?: () => Promise<void>;
}

export interface TrainingPlanEditorHandle {
  /** False when the plan was not saved. */
  save: () => Promise<boolean>;
}

export const TrainingPlanEditor = forwardRef<TrainingPlanEditorHandle, TrainingPlanEditorProps>(function TrainingPlanEditor({
  teamId,
  eventId,
  squadPlayers,
  teamNumber,
  performanceCategoryId,
  showing = true,
  onSave
}, ref) {
  const isMobile = useMobileDetection();
  const { saveTrainingSession, saving } = useTrainingSession();
  const [sessionDrills, setSessionDrills] = useState<TrainingSessionDrill[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [showDrillLibrary, setShowDrillLibrary] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [expandedDrills, setExpandedDrills] = useState<Set<string>>(new Set());
  const [showAIBuilder, setShowAIBuilder] = useState(false);
  const [sessionInstructions, setSessionInstructions] = useState('');
  const [showRecommendedDrills, setShowRecommendedDrills] = useState(false);
  // The drill being drawn: a new one, or one already in the plan (`row` is its place in it).
  const [drawing, setDrawing] = useState<{ row: string | null; drillId: string | null } | null>(null);
  const [watching, setWatching] = useState<string | null>(null);
  const library = useDrillLibrary();
  const boardOf = (drill: TrainingSessionDrill) => library.data?.find((one) => one.id === drill.drill_id)?.board ?? null;
  const [liveSquadPlayers, setLiveSquadPlayers] = useState<SquadPlayer[]>([]);

  // Load drill tags
  const { data: drillTags = [] } = useQuery({
    queryKey: ['drill-tags'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('drill_tags')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data || [];
    },
  });

  // Load event staff (coaches) for subgroup assignment
  const { data: eventStaff = [] } = useQuery<EventStaffMember[]>({
    queryKey: ['event-staff', eventId, teamId],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc('get_consolidated_team_staff', { p_team_id: teamId });
      if (error) return [];
      return (data || []).map((s: any) => ({
        id: s.linked_user_id || s.id,
        name: s.name || 'Unknown',
        role: s.role || '',
      })).filter((s: EventStaffMember) => s.id);
    },
  });

  // Load drill library
  const { data: drillLibrary = [] } = useQuery({
    queryKey: ['drill-library', searchTerm, selectedTags],
    queryFn: async () => {
      let query = supabase
        .from('drills')
        .select(`
          *,
          drill_tag_assignments!inner(
            drill_tags(*)
          )
        `)
        .or('is_public.eq.true,created_by.eq.' + (await supabase.auth.getUser()).data.user?.id);

      if (searchTerm) {
        query = query.ilike('name', `%${searchTerm}%`);
      }

      const { data, error } = await query.order('name');
      
      if (error) throw error;
      
      // Filter by tags if selected
      let filtered = data || [];
      if (selectedTags.length > 0) {
        filtered = filtered.filter(drill => 
          drill.drill_tag_assignments?.some((assignment: any) =>
            selectedTags.includes(assignment.drill_tags.id)
          )
        );
      }

      return filtered.map((drill: any) => ({
        ...drill,
        tags: drill.drill_tag_assignments?.map((assignment: any) => assignment.drill_tags) || []
      }));
    },
  });

  // Load existing training session. Until it is read there is nothing to change or save: saving blanks would delete its drills
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setLoadState('loading');
    const loadTrainingSession = async () => {
      try {
        const { data: session, error } = await supabase
          .from('training_sessions')
          .select(`
            *,
            training_session_drills(
              *,
              drills(*),
              drill_subgroups(
                *,
                drill_subgroup_players(player_id)
              )
            ),
            training_session_equipment(*)
          `)
          .eq('event_id', eventId)
          .eq('team_id', teamId)
          .maybeSingle();

        if (error) throw error;
        if (!current) return;

        if (session) {
          const sortedDrills = (session.training_session_drills || [])
            .slice()
            .sort((a: any, b: any) => (a.sequence_order || 0) - (b.sequence_order || 0));

          setSessionDrills(sortedDrills.map((drill: any) => ({
            ...drill,
            // Supabase returns the joined drills table as 'drills'; map to 'drill'
            drill: drill.drills || undefined,
            subgroups: drill.drill_subgroups?.map((subgroup: any) => ({
              ...subgroup,
              players: subgroup.drill_subgroup_players?.map((p: any) => p.player_id) || []
            })) || []
          })) || []);

          setEquipment(session.training_session_equipment?.map((eq: any) => ({
            id: eq.id,
            name: eq.custom_equipment_name || eq.equipment?.name || 'Unknown',
            quantity_needed: eq.quantity_needed,
            notes: eq.notes
          })) || []);

          if (session.session_objectives) {
            setSessionInstructions(session.session_objectives);
          }
        }
        setLoadState('ready');
      } catch (error) {
        logger.error('Error loading training session:', error);
        if (current) setLoadState('failed');
      }
    };

    loadTrainingSession();
    return () => { current = false; };
  }, [eventId, teamId, loadAttempt]);

  // Load the squad directly from team_squads so we always see the players
  // assigned in the Squad tab, regardless of what the parent passed via prop.
  useEffect(() => {
    const loadSquadPlayers = async () => {
      if (!eventId || !teamId || !showing) return;
      try {
        const { data } = await supabase
          .from('team_squads')
          .select(`
            player_id,
            squad_role,
            availability_status,
            players!inner(id, name, squad_number, type)
          `)
          .eq('team_id', teamId)
          .eq('event_id', eventId)
          .eq('team_number', teamNumber);

        if (data) {
          const players: SquadPlayer[] = (data as any[]).map(row => ({
            id: row.players.id,
            name: row.players.name,
            squadNumber: row.players.squad_number,
            type: row.players.type === 'goalkeeper' ? 'goalkeeper' : 'outfield',
            availabilityStatus: (row.availability_status || 'pending') as 'available' | 'unavailable' | 'pending',
            isAssignedToSquad: true,
            squadRole: (row.squad_role || 'player') as 'player' | 'captain' | 'vice_captain',
          }));
          setLiveSquadPlayers(players);
        }
      } catch (error) {
        logger.error('Error loading squad players for training plan:', error);
      }
    };
    loadSquadPlayers();
  }, [eventId, teamId, teamNumber, showing]);

  const addDrillFromLibrary = (drill: Drill) => {
    const newDrill: TrainingSessionDrill = {
      id: `temp-${Date.now()}`,
      drill_id: drill.id,
      sequence_order: sessionDrills.length + 1,
      duration_minutes: drill.duration_minutes || 10,
      drill,
      subgroups: []
    };

    setSessionDrills([...sessionDrills, newDrill]);
    setShowDrillLibrary(false);
    toast.success(`Added "${drill.name}" to training plan`);
  };

  /** A drill saved in the builder goes into the plan, or takes the place of the one that was opened. */
  const takeDrawnDrill = (saved: BuiltDrill) => {
    const row = drawing?.row;
    const drill: Drill = {
      id: saved.id,
      name: saved.name,
      ...(saved.description ? { description: saved.description } : {}),
      ...(saved.duration_minutes ? { duration_minutes: saved.duration_minutes } : {}),
    };
    if (row) {
      updateDrill(row, { drill_id: saved.id, drill });
      setWatching(null);
    } else addDrillFromLibrary(drill);
    setDrawing(null);
  };

  const addCustomDrill = () => {
    logger.log('➕ Adding custom drill...');
    const newDrill: TrainingSessionDrill = {
      id: `temp-${Date.now()}`,
      custom_drill_name: 'New Custom Drill',
      custom_drill_description: '',
      sequence_order: sessionDrills.length + 1,
      duration_minutes: 10,
      subgroups: [],
      selected_tags: []
    };

    setSessionDrills([...sessionDrills, newDrill]);
    setExpandedDrills(prev => new Set([...prev, newDrill.id]));
    logger.log('✅ Custom drill added. Total drills:', sessionDrills.length + 1);
  };

  const updateDrill = (drillId: string, updates: Partial<TrainingSessionDrill>) => {
    setSessionDrills(drills => 
      drills.map(drill => 
        drill.id === drillId ? { ...drill, ...updates } : drill
      )
    );
  };

  const removeDrill = (drillId: string) => {
    setSessionDrills(drills => drills.filter(drill => drill.id !== drillId));
  };

  const addSubgroup = (drillId: string) => {
    const subgroupName = `Group ${(sessionDrills.find(d => d.id === drillId)?.subgroups?.length || 0) + 1}`;
    
    setSessionDrills(drills =>
      drills.map(drill =>
        drill.id === drillId
          ? {
              ...drill,
              subgroups: [
                ...(drill.subgroups || []),
                {
                  id: `temp-subgroup-${Date.now()}`,
                  subgroup_name: subgroupName,
                  players: []
                }
              ]
            }
          : drill
      )
    );
  };

  const updateSubgroup = (drillId: string, subgroupId: string, updates: Partial<DrillSubgroup>) => {
    setSessionDrills(drills =>
      drills.map(drill =>
        drill.id === drillId
          ? {
              ...drill,
              ...(drill.subgroups
                ? {
                    subgroups: drill.subgroups.map(subgroup =>
                      subgroup.id === subgroupId ? { ...subgroup, ...updates } : subgroup
                    )
                  }
                : {})
            }
          : drill
      )
    );
  };

  const addEquipment = () => {
    const newEquipment: Equipment = {
      id: `temp-${Date.now()}`,
      name: '',
      quantity_needed: 1,
      notes: ''
    };

    setEquipment([...equipment, newEquipment]);
  };

  const updateEquipment = (equipmentId: string, updates: Partial<Equipment>) => {
    setEquipment(equipment =>
      equipment.map(eq =>
        eq.id === equipmentId ? { ...eq, ...updates } : eq
      )
    );
  };

  const drawnKit = kitFor(sessionDrills.flatMap((drill) => boardOf(drill) ?? []));
  /** Adds what the drawings need. Anything already listed keeps its notes and is only ever raised. */
  const addDrawnKit = () => {
    setEquipment((listed) => {
      const same = (name: string, kit: (typeof drawnKit)[number]) => [kit.one, kit.more].includes(name.trim().toLowerCase());
      const raised = listed.map((item) => {
        const kit = drawnKit.find((one) => same(item.name, one));
        return kit ? { ...item, quantity_needed: Math.max(item.quantity_needed, kit.count) } : item;
      });
      const missing = drawnKit.filter((kit) => !listed.some((item) => same(item.name, kit)));
      return [...raised, ...missing.map((kit) => ({ id: crypto.randomUUID(), name: (kit.count === 1 ? kit.one : kit.more).replace(/^./, (first) => first.toUpperCase()), quantity_needed: kit.count, notes: '' }))];
    });
    toast.success('Equipment filled in from the drawings');
  };

  const removeEquipment = (equipmentId: string) => {
    setEquipment(equipment => equipment.filter(eq => eq.id !== equipmentId));
  };

  const getTotalDuration = () => {
    return sessionDrills.reduce((total, drill) => total + drill.duration_minutes, 0);
  };

  const toggleDrillExpanded = (drillId: string) => {
    setExpandedDrills(prev => {
      const newSet = new Set(prev);
      if (newSet.has(drillId)) {
        newSet.delete(drillId);
      } else {
        newSet.add(drillId);
      }
      return newSet;
    });
  };

  // Prefer players loaded directly from team_squads; fall back to parent prop
  const effectiveSquadPlayers = liveSquadPlayers.length > 0 ? liveSquadPlayers : squadPlayers;

  const getPrimaryTagColor = (drill: TrainingSessionDrill) => {
    const tags = drill.drill?.tags || drill.selected_tags || [];
    return tags.length > 0 ? tags[0]!.color : '#94a3b8'; // Default gray
  };

  const handleSave = useCallback(async () => {
    logger.log('🚀 Training Plan Save!', {
      eventId,
      teamId,
      drillsCount: sessionDrills.length,
      equipmentCount: equipment.length,
    });

    if (!eventId || !teamId) {
      logger.error('❌ Missing required IDs for save:', { eventId, teamId });
      toast.error('Cannot save: Missing event or team information');
      return false;
    }

    // Not read, so not changed either
    if (loadState !== 'ready') return true;

    const success = await saveTrainingSession(eventId, teamId, sessionDrills, equipment, sessionInstructions);
    logger.log('💾 Save result:', success);
    if (success && onSave) {
      await onSave();
    }
    return success;
  }, [eventId, teamId, sessionDrills, equipment, sessionInstructions, saveTrainingSession, onSave, loadState]);

  // Expose save() so parent (EnhancedTeamSelectionManager) can call it from Save & Close
  useImperativeHandle(ref, () => ({ save: handleSave }), [handleSave]);

  const handleAISessionApply = (aiSession: any) => {
    const isCustom = (drill: any) => !drill.drillId || drill.drillId === 'custom';
    // Convert AI-generated drills to training session drills
    const newDrills: TrainingSessionDrill[] = aiSession.drills.map((drill: any, index: number) => ({
      id: crypto.randomUUID(),
      drill_id: isCustom(drill) ? undefined : drill.drillId,
      custom_drill_name: isCustom(drill) ? drill.name : undefined,
      custom_drill_description: isCustom(drill) ? drill.description : undefined,
      sequence_order: sessionDrills.length + index + 1,
      duration_minutes: drill.duration,
      notes: drill.notes || '',
      selected_tags: drill.tags ? drill.tags.map((t: string) => ({ 
        id: crypto.randomUUID(), 
        name: t, 
        color: 'blue' 
      })) : [],
      subgroups: []
    }));

    // Add to existing drills
    setSessionDrills(prev => [...prev, ...newDrills]);

    // Add equipment if provided
    if (aiSession.equipment && aiSession.equipment.length > 0) {
      const newEquipment: Equipment[] = aiSession.equipment.map((item: any) => ({
        id: crypto.randomUUID(),
        name: item.name,
        quantity: item.quantity,
        notes: ''
      }));
      setEquipment(prev => [...prev, ...newEquipment]);
    }

    toast.success(`Added ${newDrills.length} drills from AI builder`);
  };

  if (loadState === 'loading') return <LoadingSpinner size="md" />;
  if (loadState === 'failed') {
    return (
      <div role="alert" className="flex flex-col items-center gap-4 px-6 py-16 text-center text-white">
        <div className="space-y-1">
          <p className="font-semibold">Couldn't load the training plan</p>
          <p className="text-sm text-muted-foreground">Nothing has been changed. Check your connection and try again.</p>
        </div>
        <Button onClick={() => setLoadAttempt(attempt => attempt + 1)}>Try again</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-white">
      {/* Training Plan Overview — stacks on mobile */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold text-white">Training Plan</h3>
          <p className="text-xs text-muted-foreground">
            {effectiveSquadPlayers.length} players • {sessionDrills.length} drills • {getTotalDuration()} mins total
          </p>
        </div>
        <Button className="h-11 w-full sm:w-auto" onClick={() => setDrawing({ row: null, drillId: null })}>
          Draw a drill
        </Button>
        {/* Action buttons — single row, equal width */}
        <div className="flex gap-2">
          <Button
            onClick={() => setShowAIBuilder(true)}
            variant="outline"
            size="sm"
            className="flex-1 flex items-center justify-center gap-1 text-xs bg-white/5 border-white/20 text-white hover:bg-white/10 min-w-0"
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span className="truncate">AI Builder</span>
          </Button>
          <Dialog open={showDrillLibrary} onOpenChange={setShowDrillLibrary}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="flex-1 flex items-center justify-center gap-1 text-xs bg-white/5 border-white/20 text-white hover:bg-white/10 min-w-0">
                <Search className="w-3 h-3 shrink-0" />
                <span className="truncate">Drill Library</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Drill Library</DialogTitle>
              </DialogHeader>
              <DrillLibraryManager onAddToPlan={(drill) => addDrillFromLibrary(drill as any)} />
            </DialogContent>
          </Dialog>
          <Button onClick={addCustomDrill} variant="outline" size="sm" className="flex-1 flex items-center justify-center gap-1 text-xs bg-white/5 border-white/20 text-white hover:bg-white/10 min-w-0">
            <Plus className="w-3 h-3 shrink-0" />
            <span className="truncate">+ Custom</span>
          </Button>
        </div>
      </div>

      {/* Session Instructions */}
      <div className="ios-card p-3 space-y-2">
        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Session Instructions</label>
        <Textarea
          placeholder="Enter free-form instructions for this training session…"
          value={sessionInstructions}
          onChange={(e) => setSessionInstructions(e.target.value)}
          rows={3}
          className="bg-white/5 border-white/15 text-white placeholder:text-white/35 text-sm resize-none focus:border-white/30"
        />
      </div>

      <SessionCarePanel eventId={eventId} />

      {/* Recommended Drills — collapsible, collapsed by default */}
      <div className="ios-card overflow-hidden">
        <button
          type="button"
          className="w-full flex items-center justify-between px-3 py-2.5 text-white"
          onClick={() => setShowRecommendedDrills(prev => !prev)}
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Recommended Drills</span>
          <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${showRecommendedDrills ? 'rotate-180' : ''}`} />
        </button>
        {showRecommendedDrills && (
          <div className="border-t border-white/10 p-2">
            <RecommendedDrillsPanel
              teamId={teamId}
              onAddDrill={addDrillFromLibrary}
            />
          </div>
        )}
      </div>

      {/* Drill Sequence */}
      <div>
        <h4 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Training Session Drills</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sessionDrills.map((drill, index) => {
          const isExpanded = expandedDrills.has(drill.id);
          const primaryColor = getPrimaryTagColor(drill);
          const tags = drill.drill?.tags || drill.selected_tags || [];
          const board = boardOf(drill);
          
          return (
            <Card 
              key={drill.id}
              className="relative overflow-hidden transition-all duration-200 hover:shadow-lg"
              style={{
                borderLeftColor: primaryColor,
                borderLeftWidth: '4px',
                boxShadow: `0 4px 6px -1px ${primaryColor}20, 0 2px 4px -1px ${primaryColor}10`
              }}
            >
              {board && watching === drill.id ? (
                <DrillPlayer board={board} />
              ) : board ? (
                <button type="button" className="relative block w-full" aria-label={`Watch ${drill.drill?.name ?? 'the drill'}`} onClick={() => setWatching(drill.id)}>
                  <DrillStill board={board} className="block aspect-[8/5] w-full bg-[#2a7340]" />
                  <span className="absolute bottom-2 right-2 grid h-11 w-11 place-items-center rounded-full bg-black/70 text-white">
                    <Play className="h-5 w-5" aria-hidden="true" />
                  </span>
                </button>
              ) : null}
              {/* Compact Header */}
              <CardHeader className="pb-2 space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-xs">#{index + 1}</Badge>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span className="text-xs font-medium">{drill.duration_minutes}m</span>
                  </div>
                </div>
                
                <div className="space-y-1">
                  <h4 className="font-medium text-sm leading-tight">
                    {drill.drill?.name || drill.custom_drill_name || 'Untitled Drill'}
                  </h4>
                  
                  {/* Tags */}
                  {tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {tags.slice(0, 2).map((tag) => (
                        <Badge 
                          key={tag.id} 
                          variant="secondary" 
                          className="text-xs px-1.5 py-0.5"
                          style={{ backgroundColor: `${tag.color}20`, color: tag.color }}
                        >
                          <div className="w-1.5 h-1.5 rounded-full mr-1" style={{ backgroundColor: tag.color ?? undefined }} />
                          {tag.name}
                        </Badge>
                      ))}
                      {tags.length > 2 && (
                        <Badge variant="outline" className="text-xs px-1.5 py-0.5">
                          +{tags.length - 2}
                        </Badge>
                      )}
                    </div>
                  )}
                  
                  {/* Description Preview */}
                  {(drill.drill?.description || drill.custom_drill_description) && (
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {drill.drill?.description || drill.custom_drill_description}
                    </p>
                  )}
                  
                  {/* Groups summary */}
                  {drill.subgroups && drill.subgroups.length > 0 && (
                    <div className="space-y-0.5">
                      {drill.subgroups.map(sg => {
                        const coach = eventStaff.find(s => s.id === sg.coach_id);
                        return (
                          <div key={sg.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Users className="w-3 h-3 shrink-0" />
                            <span>{sg.subgroup_name}</span>
                            {coach && (
                              <>
                                <span className="text-muted-foreground/50">·</span>
                                <UserCheck className="w-3 h-3 shrink-0" />
                                <span>{coach.name}</span>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </CardHeader>

              {/* Action Buttons */}
              <div className="px-4 pb-3 flex items-center justify-between">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => toggleDrillExpanded(drill.id)}
                  className="h-6 px-2 text-xs"
                >
                  <Edit className="w-3 h-3 mr-1" />
                  {isExpanded ? 'Collapse' : 'Edit'}
                </Button>
                {drill.drill_id ? (
                  <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setDrawing({ row: drill.id, drillId: drill.drill_id ?? null })}>
                    {board ? 'Change drawing' : 'Draw it'}
                  </Button>
                ) : null}
                <Button aria-label="Delete" 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => removeDrill(drill.id)}
                  className="h-6 px-2 text-xs hover:text-destructive"
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>

              {/* Expanded Details */}
              {isExpanded && (
                <CardContent className="pt-0 space-y-3 border-t">
                  {/* Name Input for Custom Drills */}
                  {!drill.drill && (
                    <div>
                      <Label className="text-xs font-medium">Name</Label>
                      <Input
                        value={drill.custom_drill_name || ''}
                        onChange={(e) => updateDrill(drill.id, { custom_drill_name: e.target.value })}
                        className="h-8 text-sm"
                        placeholder="Drill name"
                      />
                    </div>
                  )}
                  
                  {/* Duration */}
                  <div>
                    <Label className="text-xs font-medium">Duration (minutes)</Label>
                    <Input
                      type="number"
                      value={drill.duration_minutes}
                      onChange={(e) => updateDrill(drill.id, { duration_minutes: parseInt(e.target.value) || 0 })}
                      className="h-8 text-sm"
                      min="1"
                    />
                  </div>

                  {/* Tag Selection for Custom Drills */}
                  {!drill.drill && (
                    <div>
                      <Label className="text-xs font-medium">Tags</Label>
                      <Select 
                        value={drill.selected_tags?.map(t => t.id).join(',') || 'none'} 
                        onValueChange={(value) => {
                          if (value === 'none') {
                            updateDrill(drill.id, { selected_tags: [] });
                          } else {
                            const selectedTagIds = value.split(',');
                            const selectedTagObjects = drillTags.filter(tag => selectedTagIds.includes(tag.id));
                            updateDrill(drill.id, { selected_tags: selectedTagObjects as DrillTag[] });
                          }
                        }}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue placeholder="Select tags" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No tags</SelectItem>
                          {drillTags.map((tag) => (
                            <SelectItem key={tag.id} value={tag.id}>
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: tag.color ?? undefined }} />
                                {tag.name}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Description for Custom Drills */}
                  {!drill.drill && (
                    <div>
                      <Label className="text-xs font-medium">Description</Label>
                      <Textarea
                        placeholder="Drill description..."
                        value={drill.custom_drill_description || ''}
                        onChange={(e) => updateDrill(drill.id, { custom_drill_description: e.target.value })}
                        rows={2}
                        className="text-sm"
                      />
                    </div>
                  )}

                  {/* Notes */}
                  <div>
                    <Label className="text-xs font-medium">Notes</Label>
                    <Textarea
                      placeholder="Additional notes..."
                      value={drill.notes || ''}
                      onChange={(e) => updateDrill(drill.id, { notes: e.target.value })}
                      rows={2}
                      className="text-sm"
                    />
                  </div>

                  {/* Subgroups */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Label className="text-xs font-medium">Player Groups</Label>
                      <Button variant="outline" size="sm" onClick={() => addSubgroup(drill.id)} className="h-6 px-2 text-xs">
                        <Plus className="w-3 h-3 mr-1" />
                        Add Group
                      </Button>
                    </div>
                    
                    {drill.subgroups && drill.subgroups.length > 0 ? (
                      <div className="space-y-2">
                        {drill.subgroups.map((subgroup) => {
                          const assignedCoach = eventStaff.find(s => s.id === subgroup.coach_id);
                          return (
                            <div key={subgroup.id} className="border rounded-lg p-2 space-y-2">
                              <div className="flex items-center gap-2">
                                <Input
                                  value={subgroup.subgroup_name}
                                  onChange={(e) => updateSubgroup(drill.id, subgroup.id, { subgroup_name: e.target.value })}
                                  className="flex-1 h-6 text-xs"
                                  placeholder="Group name"
                                />
                                <Badge variant="outline" className="text-xs shrink-0">
                                  {subgroup.players?.length || 0} players
                                </Badge>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 text-destructive hover:text-destructive shrink-0"
                                  onClick={() => updateSubgroup(drill.id, subgroup.id, { players: [] })}
                                  title="Clear players"
                                >
                                  ×
                                </Button>
                              </div>

                              {/* Coach assignment */}
                              {eventStaff.length > 0 && (
                                <div className="flex items-center gap-2">
                                  <UserCheck className="w-3 h-3 text-muted-foreground shrink-0" />
                                  <Select
                                    value={subgroup.coach_id || 'none'}
                                    onValueChange={(v) => updateSubgroup(drill.id, subgroup.id, { coach_id: v === 'none' ? undefined : v } as Partial<DrillSubgroup>)}
                                  >
                                    <SelectTrigger className="h-6 text-xs flex-1">
                                      <SelectValue placeholder="Assign coach" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="none">No coach assigned</SelectItem>
                                      {eventStaff.map(staff => (
                                        <SelectItem key={staff.id} value={staff.id}>
                                          {staff.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}

                              {/* Player selection */}
                              <div className="flex flex-wrap gap-1">
                                {effectiveSquadPlayers.map((player) => (
                                  <Badge
                                    key={player.id}
                                    variant={subgroup.players?.includes(player.id) ? "default" : "outline"}
                                    className="cursor-pointer text-xs"
                                    {...pressable(() => {
                                      const isSelected = subgroup.players?.includes(player.id);
                                      const newPlayers = isSelected
                                        ? subgroup.players?.filter(id => id !== player.id) || []
                                        : [...(subgroup.players || []), player.id];
                                      updateSubgroup(drill.id, subgroup.id, { players: newPlayers });
                                    })}
                                  >
                                    {shownName(player)}
                                  </Badge>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No groups created. All squad players will participate together.</p>
                    )}
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>

      {sessionDrills.length === 0 && (
        <Card className="text-center py-8">
          <CardContent>
            <Play className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
            <h3 className="font-semibold mb-2">No Drills Added</h3>
            <p className="text-muted-foreground mb-4">
              Start building your training plan by adding drills from the library or creating custom drills.
            </p>
            <div className="flex justify-center gap-2">
              <Button onClick={() => setShowDrillLibrary(true)} variant="outline">
                Browse Library
              </Button>
              <Button onClick={addCustomDrill}>
                Add Custom Drill
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      </div>{/* end Drill Sequence wrapper */}

      {/* Equipment */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Equipment</CardTitle>
            <div className="flex flex-wrap justify-end gap-2">
              {drawnKit.length > 0 ? (
                <Button variant="outline" size="sm" onClick={addDrawnKit}>
                  Fill in from the drawings
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={addEquipment}>
                <Plus className="w-4 h-4 mr-1" />
                Add Equipment
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {equipment.length > 0 ? (
            <div className="space-y-3">
              {equipment.map((item) => (
                <div key={item.id} className="flex items-center gap-3 p-3 border rounded-lg">
                  <Input
                    placeholder="Equipment name"
                    value={item.name}
                    onChange={(e) => updateEquipment(item.id, { name: e.target.value })}
                    className="flex-1"
                  />
                  <div className="flex items-center gap-1">
                    <span className="text-sm">Qty:</span>
                    <Input
                      type="number"
                      value={item.quantity_needed}
                      onChange={(e) => updateEquipment(item.id, { quantity_needed: parseInt(e.target.value) || 1 })}
                      className="w-16"
                      min="1"
                    />
                  </div>
                  <Input
                    placeholder="Notes"
                    value={item.notes || ''}
                    onChange={(e) => updateEquipment(item.id, { notes: e.target.value })}
                    className="flex-1"
                  />
                  <Button aria-label="Delete" variant="ghost" size="sm" onClick={() => removeEquipment(item.id)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
          <p className="text-center text-muted-foreground py-4 break-words px-2">
              No equipment added. Click "Add Equipment" to specify what's needed for training.
            </p>
          )}
        </CardContent>
      </Card>

      {drawing ? <DrillBuilderDialog drillId={drawing.drillId} onSaved={takeDrawnDrill} onClose={() => setDrawing(null)} /> : null}

      <AITrainingBuilderDialog
        open={showAIBuilder}
        onClose={() => setShowAIBuilder(false)}
        onApply={handleAISessionApply}
        teamId={teamId}
        eventId={eventId}
      />
    </div>
  );
});