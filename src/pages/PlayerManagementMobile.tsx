import { shownName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useChosenTeam } from '@/hooks/useChosenTeam';
import { useRunsTeam } from '@/hooks/useRunsTeam';
import { Link } from '@/lib/router-compat';
import { Search, Plus, Key, UserPlus, Heart, LayoutGrid, List, ChevronRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { withDetails, withPlayerDetails } from '@/lib/player-details';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { useAuth } from '@/contexts/AuthContext';
import { useClubContext } from '@/contexts/ClubContext';
import { useTeamContext } from '@/contexts/TeamContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { FifaStylePlayerCard } from '@/components/players/FifaStylePlayerCard';
import { PlayerForm } from '@/components/players/PlayerForm';
import { CodeManagementModal } from '@/components/codes/CodeManagementModal';
import { StaffManagementModal } from '@/components/teams/StaffManagementModal';
import { Player, Team } from '@/types';

// Mobile-specific components
import { PlayerActionSheet } from '@/components/players/mobile/PlayerActionSheet';
import { EditPlayerModal } from '@/components/players/mobile/EditPlayerModal';
import { PlayerStatsModal } from '@/components/players/mobile/PlayerStatsModal';
import { PlayerAttributesModal } from '@/components/players/mobile/PlayerAttributesModal';
import { PlayerObjectivesModal } from '@/components/players/mobile/PlayerObjectivesModal';
import { PlayerCommentsModal } from '@/components/players/mobile/PlayerCommentsModal';
import { PlayerHistoryModal } from '@/components/players/mobile/PlayerHistoryModal';
import { PlayerParentsModal } from '@/components/players/mobile/PlayerParentsModal';
import { PlayerTrainingPlansModal } from '@/components/players/PlayerTrainingPlansModal';
import { PlayerTransferForm } from '@/components/players/PlayerTransferForm';
import { LoadingSpinner } from '@/components/ui/loading-spinner';

type DatabasePlayerRow = {
  id: string;
  name: string;
  squad_number: number;
  team_id: string;
  availability: string;
  type: string;
  date_of_birth: string;
  attributes?: any;
  objectives?: any;
  comments?: any;
  match_stats?: any;
  kit_sizes?: any;
  subscription_type?: string;
  subscription_status?: string;
  status?: string;
  leave_date?: string;
  leave_comments?: string;
  performance_category_id?: string;
  photo_url?: string;
  card_design_id?: string;
  fun_stats?: any;
  play_style?: string;
  parent_id?: string;
  created_at: string;
  updated_at: string;
};

type MedicalRecord = {
  id: string;
  name: string;
  squadNumber?: number;
  photoUrl?: string;
  medicalConditions?: string;
  medicalTreatment?: string;
};

export default function PlayerManagementMobile() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [viewModeSquad, setViewModeSquad] = useState<'cards' | 'list'>(() => {
    if (typeof window === 'undefined') return 'cards';
    return (localStorage.getItem('squad-view-mode') as 'cards' | 'list') || 'cards';
  });

  const handleSetViewModeSquad = (mode: 'cards' | 'list') => {
    setViewModeSquad(mode);
    try { localStorage.setItem('squad-view-mode', mode); } catch {}
  };
  const { toast } = useToast();
  const { filteredTeams: teams } = useClubContext();
  const { currentTeam, viewMode } = useTeamContext();
  // The Staff page is about one team, even while every team's players are listed here.
  const { team: staffTeam } = useChosenTeam();
  const runsTeam = useRunsTeam(staffTeam?.id);
  const { user } = useAuth();

  const { hasPermission, isGlobalAdmin } = useAuthorization();

  // Modal states
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [attributesModalOpen, setAttributesModalOpen] = useState(false);
  const [objectivesModalOpen, setObjectivesModalOpen] = useState(false);
  const [commentsModalOpen, setCommentsModalOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [parentsModalOpen, setParentsModalOpen] = useState(false);
  const [trainingPlansModalOpen, setTrainingPlansModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);

  // New modal states for team management
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [showCodeManagement, setShowCodeManagement] = useState(false);
  const [showStaffManagement, setShowStaffManagement] = useState(false);
  const [showMedicalSummary, setShowMedicalSummary] = useState(false);
  const [medicalData, setMedicalData] = useState<MedicalRecord[]>([]);
  const [medicalLoading, setMedicalLoading] = useState(false);
  const [medicalProblem, setMedicalProblem] = useState<string | null>(null);
  
  // User-player links for access control
  const [userPlayerLinks, setUserPlayerLinks] = useState<{player_id: string; relationship: string}[]>([]);

  // Permission checks
  const canManageTeam = () => {
    if (isGlobalAdmin) return true;
    if (!currentTeam) return false;
    return hasPermission({ resource: 'players', action: 'manage', resourceId: currentTeam.id }) ||
           hasPermission({ resource: 'players', action: 'manage' });
  };

  const canManageStaff = () => {
    if (isGlobalAdmin) return true;
    if (!currentTeam) return false;
    return hasPermission({ resource: 'staff', action: 'manage', resourceId: currentTeam.id }) ||
           hasPermission({ resource: 'staff', action: 'manage' });
  };

  // Check if current user is linked to a specific player as "self" (hide Manage Parents for them)
  const isPlayerSelf = (playerId: string): boolean => {
    return userPlayerLinks.some(link => link.player_id === playerId && link.relationship === 'self');
  };

  // Fetch user's player links for access control
  useEffect(() => {
    const fetchUserPlayerLinks = async () => {
      if (!user?.id) return;
      
      const { data, error } = await supabase
        .from('user_players')
        .select('player_id, relationship')
        .eq('user_id', user.id);
      
      if (!error && data) {
        setUserPlayerLinks(data);
      }
    };
    
    fetchUserPlayerLinks();
  }, [user?.id]);

  useEffect(() => {
    loadPlayers();
  }, [currentTeam, viewMode]);

  const loadPlayers = async () => {
    try {
      // Use current team if in single mode, otherwise don't load players
      if (viewMode === 'all' || !currentTeam) {
        setPlayers([]);
        setLoading(false);
        return;
      }
      
      const { data, error } = await supabase
        .from('players')
        .select('id,name,squad_number,team_id,availability,type,kit_sizes,subscription_type,subscription_status,status,leave_date,performance_category_id,photo_url,card_design_id,fun_stats,play_style,parent_id,created_at,updated_at')
        .eq('team_id', currentTeam.id)
        .order('squad_number', { ascending: true });

      if (error) throw error;
      
      // Transform database players to display format
      const transformedPlayers: Player[] = ((await withPlayerDetails(supabase, data || [])) as unknown as DatabasePlayerRow[]).map((player: DatabasePlayerRow) => ({
        id: player.id,
        name: player.name,
        squadNumber: player.squad_number,
        teamId: player.team_id,
        team_id: player.team_id,
        dateOfBirth: player.date_of_birth,
        type: (player.type === 'goalkeeper' ? 'goalkeeper' : 'outfield') as 'goalkeeper' | 'outfield',
        availability: (player.availability || 'green') as 'green' | 'amber' | 'red',
        status: player.status || 'active',
        subscriptionType: (player.subscription_type || 'full_squad') as 'full_squad' | 'training' | 'trialist',
        subscriptionStatus: (player.subscription_status || 'active') as 'active' | 'inactive' | 'pending' | 'paused',
        attributes: player.attributes || [],
        objectives: player.objectives || [],
        comments: player.comments || [],
        matchStats: player.match_stats || {},
        kitSizes: player.kit_sizes || {},
        ...(player.performance_category_id !== undefined ? { performanceCategoryId: player.performance_category_id } : {}),
        ...(player.photo_url !== undefined ? { photoUrl: player.photo_url } : {}),
        cardDesignId: player.card_design_id || 'goldRare',
        funStats: player.fun_stats || {},
        ...(player.play_style !== undefined ? { playStyle: player.play_style } : {}),
        ...(player.parent_id !== undefined ? { parentId: player.parent_id } : {}),
        ...(player.leave_date !== undefined ? { leaveDate: player.leave_date } : {}),
        ...(player.leave_comments !== undefined ? { leaveComments: player.leave_comments } : {}),
        createdAt: player.created_at,
        updatedAt: player.updated_at
      }));
      
      setPlayers(transformedPlayers);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to load players',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadMedicalData = async () => {
    if (!currentTeam) return;
    setMedicalLoading(true);
    setMedicalProblem(null);
    try {
      // An empty list must never stand for "you can't see this" or "it didn't load".
      const sees = await supabase.rpc('cares_on_team_trips', { p_team: currentTeam.id });
      if (sees.error) throw sees.error;
      if (!sees.data) {
        setMedicalData([]);
        setMedicalProblem('Only staff who look after this squad can read medical notes.');
        return;
      }
      const { data, error } = await supabase
        .from('players')
        .select('id,name,squad_number,photo_url,player_medical!inner(conditions,treatment)')
        .eq('team_id', currentTeam.id)
        .order('squad_number', { ascending: true });
      if (error) throw error;
      setMedicalData(
        (data || []).map((r: any) => ({
          id: r.id,
          name: r.name,
          squadNumber: r.squad_number,
          photoUrl: r.photo_url,
          medicalConditions: r.player_medical?.conditions || undefined,
          medicalTreatment: r.player_medical?.treatment || undefined,
        })).filter(r => r.medicalConditions || r.medicalTreatment)
      );
    } catch {
      setMedicalProblem("The medical notes couldn't be loaded. Close this and try again.");
    } finally {
      setMedicalLoading(false);
    }
  };

  const filteredPlayers = players.filter(player =>
    player.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    player.squadNumber?.toString().includes(searchTerm)
  );

  // Mock team data for the cards - use current team from context
  // Placeholder team: seasonStart/seasonEnd are intentionally left unset, hence the assertion.
  const teamForCard: Team = currentTeam || ({
    id: 'mock-team-id',
    name: 'Team',
    ageGroup: 'Unknown',
    gameFormat: '11-a-side' as const,
    subscriptionType: 'free' as const,
    kitIcons: {
      home: '',
      away: '',
      training: '',
      goalkeeper: ''
    },
    performanceCategories: [] as string[],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  } as Team);

  const handleEditPlayer = (player: Player) => {
    setSelectedPlayer(player);
    setEditModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleManageParents = (player: Player) => {
    setSelectedPlayer(player);
    setParentsModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleRemoveFromSquad = async (player: Player) => {
    if (!confirm(`Are you sure you want to remove ${shownName(player)} from the squad?`)) {
      return;
    }
    
    try {
      const { error } = await supabase
        .from('players')
        .update({ status: 'inactive' })
        .eq('id', player.id);

      if (error) throw error;

      toast({
        title: 'Player Removed',
        description: `${shownName(player)} has been removed from the squad`,
      });
      
      // Reload players
      loadPlayers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to remove player',
        variant: 'destructive',
      });
    }
  };

  const handleUpdatePhoto = async (player: Player, file: File) => {
    try {
      toast({ 
        title: 'Uploading Photo', 
        description: `Processing and uploading photo for ${shownName(player)}...`,
      });

      // Import the utility dynamically
      const { prepareImageForUpload, isHeicFormat, isSupportedImageFormat, formatFileSize } = await import('@/utils/imageUtils');
      
      // Validate format
      if (isHeicFormat(file)) {
        throw new Error('HEIC/HEIF format is not supported. Please convert to JPEG or PNG.');
      }
      if (!isSupportedImageFormat(file)) {
        throw new Error(`Unsupported format: ${file.type || 'unknown'}. Use JPEG, PNG, or WebP.`);
      }
      
      // Process the image (resize/compress)
      const processedBlob = await prepareImageForUpload(file, {
        maxDimension: 1024,
        quality: 0.85,
        outputFormat: 'image/jpeg',
      });
      
      logger.log(`[PlayerManagementMobile] Photo processed: ${formatFileSize(file.size)} -> ${formatFileSize(processedBlob.size)}`);
      
      const fileName = `${player.id}/${Date.now()}.jpg`;
      
      const { error: uploadError } = await supabase.storage
        .from('player_photos')
        .upload(fileName, processedBlob, {
          contentType: 'image/jpeg',
          cacheControl: '3600',
          upsert: true,
        });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data } = supabase.storage
        .from('player_photos')
        .getPublicUrl(fileName);

      // Update player with photo URL
      const { data: updateData, error: updateError } = await supabase
        .from('players')
        .update({ photo_url: data.publicUrl })
        .eq('id', player.id)
        .select('id')
        .single();

      if (updateError) throw updateError;
      if (!updateData) throw new Error('Permission denied: Unable to update this player.');

      toast({
        title: 'Photo Updated',
        description: `Photo updated for ${shownName(player)}`,
      });
      
      loadPlayers();
    } catch (error: any) {
      logger.error('[PlayerManagementMobile] Photo upload error:', error);
      toast({
        title: 'Upload Failed',
        description: error.message || 'Failed to update photo. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleDeletePhoto = async (player: Player) => {
    if (!player.photoUrl) {
      toast({ title: 'No Photo', description: 'This player has no photo to delete' });
      return;
    }

    if (!confirm(`Are you sure you want to delete the photo for ${shownName(player)}?`)) {
      return;
    }

    try {
      const { data, error } = await supabase
        .from('players')
        .update({ photo_url: null })
        .eq('id', player.id)
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Permission denied: Unable to update this player.');

      toast({
        title: 'Photo Deleted',
        description: `Photo deleted for ${shownName(player)}`,
      });
      
      loadPlayers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete photo',
        variant: 'destructive',
      });
    }
  };

  const handleSaveFunStats = async (player: Player, stats: Record<string, number>) => {
    try {
      const { data, error } = await supabase
        .from('players')
        .update({ fun_stats: stats })
        .eq('id', player.id)
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Permission denied: Unable to update this player.');

      toast({
        title: 'Stats Updated',
        description: `Fun stats updated for ${shownName(player)}`,
      });
      
      loadPlayers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update stats',
        variant: 'destructive',
      });
    }
  };

  const handleSavePlayStyle = async (player: Player, playStyles: string[]) => {
    try {
      const playStyleJson = JSON.stringify(playStyles);
      const { data, error } = await supabase
        .from('players')
        .update({ play_style: playStyleJson })
        .eq('id', player.id)
        .select('id, play_style')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Permission denied: Unable to update this player.');

      // Update local player state with DB-returned value for consistency
      setPlayers(prev => prev.map(p => 
        p.id === player.id ? { ...p, playStyle: data.play_style as string } : p
      ));

      toast({
        title: 'Play Style Updated',
        description: `Play style updated for ${shownName(player)}`,
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update play style',
        variant: 'destructive',
      });
    }
  };

  const handleSaveCardDesign = async (player: Player, designId: string) => {
    try {
      const { data, error } = await supabase
        .from('players')
        .update({ card_design_id: designId })
        .eq('id', player.id)
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('Permission denied: Unable to update this player.');

      toast({
        title: 'Card Design Updated',
        description: `Card design updated for ${shownName(player)}`,
      });
      
      loadPlayers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update card design',
        variant: 'destructive',
      });
    }
  };

  const handleManageAttributes = (player: Player) => {
    setSelectedPlayer(player);
    setAttributesModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleManageObjectives = (player: Player) => {
    setSelectedPlayer(player);
    setObjectivesModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleManageComments = (player: Player) => {
    setSelectedPlayer(player);
    setCommentsModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleViewStats = (player: Player) => {
    setSelectedPlayer(player);
    setStatsModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleViewHistory = (player: Player) => {
    setSelectedPlayer(player);
    setHistoryModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleViewTrainingPlans = (player: Player) => {
    setSelectedPlayer(player);
    setTrainingPlansModalOpen(true);
    setActionSheetOpen(false);
  };

  const handleTransferPlayer = (player: Player) => {
    setSelectedPlayer(player);
    setActionSheetOpen(false);
    setTransferModalOpen(true);
  };

  const executeTransfer = async (data: {
    toTeamId: string;
    dataTransferOptions: { full: boolean; attributes: boolean; comments: boolean; objectives: boolean; events: boolean; performanceHistory: boolean };
  }) => {
    if (!selectedPlayer) return;
    if (!confirm(`Confirm transfer of ${shownName(selectedPlayer)} to the selected team? This cannot be undone.`)) return;

    setTransferring(true);
    try {
      const updateData: TablesUpdate<'players'> = { team_id: data.toTeamId };
      if (!data.dataTransferOptions.attributes) updateData.attributes = null;
      if (!data.dataTransferOptions.objectives) updateData.objectives = null;
      if (!data.dataTransferOptions.comments) updateData.comments = null;
      if (!data.dataTransferOptions.events) updateData.match_stats = null;

      // Read before the move: afterwards these are the new team's to see.
      let performanceHistorySnapshot: any = null;
      if (data.dataTransferOptions.performanceHistory) {
        performanceHistorySnapshot = {
          snapshotDate: new Date().toISOString().split('T')[0],
          careerStats: (await withDetails(supabase, { id: selectedPlayer.id })).match_stats,
        };
      }

      const { error: updateError } = await supabase
        .from('players')
        .update(updateData)
        .eq('id', selectedPlayer.id);
      if (updateError) throw updateError;


      await supabase.from('player_transfers').insert({
        player_id: selectedPlayer.id,
        from_team_id: selectedPlayer.teamId || selectedPlayer.team_id,
        to_team_id: data.toTeamId,
        data_transfer_options: { ...data.dataTransferOptions, performanceHistorySnapshot },
        status: 'completed',
        transfer_date: new Date().toISOString(),
        requested_by: (user?.id ?? null) as string,
      });

      toast({ title: 'Transfer Complete', description: `${shownName(selectedPlayer)} has been transferred successfully.` });
      setTransferModalOpen(false);
      setSelectedPlayer(null);
      loadPlayers();
    } catch (error: any) {
      toast({ title: 'Transfer Failed', description: error.message || 'Failed to complete transfer', variant: 'destructive' });
    } finally {
      setTransferring(false);
    }
  };

  const handleLeaveTeam = async (player: Player) => {
    setActionSheetOpen(false);
    if (!confirm(`Are you sure ${shownName(player)} wants to leave the team?`)) {
      return;
    }

    try {
      const { error } = await supabase
        .from('players')
        .update({ 
          status: 'left',
          leave_date: new Date().toISOString().split('T')[0]!,
          leave_comments: 'Left team via mobile interface'
        })
        .eq('id', player.id);

      if (error) throw error;

      toast({
        title: 'Player Left Team',
        description: `${shownName(player)} has left the team`,
      });
      
      loadPlayers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to process team leave',
        variant: 'destructive',
      });
    }
  };

  const handlePlayerCardClick = (player: Player) => {
    setSelectedPlayer(player);
    setActionSheetOpen(true);
  };

  return (
    <MobileLayout>
      <div className="space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or squad number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 h-12 ios-card border-white/10 text-white placeholder:text-muted-foreground focus-visible:ring-white/30"
          />
        </div>

        {/* Management Buttons - Role-based visibility */}
        {canManageTeam() && (
          <div className="flex gap-2 w-full">
            <button
              onClick={() => setShowAddPlayer(true)}
              className="flex-1 min-w-0 flex items-center justify-center gap-1 ios-card-strong h-10 px-3 text-sm font-medium text-white active:scale-[0.98] transition-transform"
            >
              <Plus className="h-4 w-4 flex-shrink-0" />
              <span className="truncate">Add Player</span>
            </button>
            <button
              onClick={() => setShowCodeManagement(true)}
              className="flex-shrink-0 flex items-center justify-center ios-card h-10 px-3 text-white active:scale-[0.98] transition-transform"
              title="Codes"
            >
              <Key className="h-4 w-4" />
            </button>
            {canManageStaff() && (
              <button
                onClick={() => setShowStaffManagement(true)}
                className="flex-shrink-0 flex items-center justify-center ios-card h-10 px-3 text-white active:scale-[0.98] transition-transform"
                title="Add or change staff"
                aria-label="Add or change staff"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() => { setShowMedicalSummary(true); loadMedicalData(); }}
              className="flex-shrink-0 flex items-center justify-center ios-card h-10 px-3 text-white active:scale-[0.98] transition-transform"
              title="Medical"
            >
              <Heart className="h-4 w-4" />
            </button>
          </div>
        )}

        {runsTeam && staffTeam ? (
          <Link to={`/players/staff?team=${staffTeam.id}`} className="flex min-h-12 items-center justify-between ios-card px-4 text-[17px] text-white">
            Staff
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        ) : null}

        {/* View toggle + Player Count */}
        <div className="flex items-center justify-between">
          <Badge className="text-xs bg-white/10 text-white border-white/15 hover:bg-white/10">
            {filteredPlayers.length} player{filteredPlayers.length !== 1 ? 's' : ''}
          </Badge>
          <div className="inline-flex rounded-full ios-card p-0.5">
            <button
              type="button"
              onClick={() => handleSetViewModeSquad('cards')}
              className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full transition-colors ${
                viewModeSquad === 'cards'
                  ? 'bg-white/[0.06] text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-white'
              }`}
              aria-label="Card view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => handleSetViewModeSquad('list')}
              className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full transition-colors ${
                viewModeSquad === 'list'
                  ? 'bg-white/[0.06] text-primary shadow-xs'
                  : 'text-muted-foreground hover:text-white'
              }`}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
          </div>
        </div>

        {/* Player Cards Grid - Single Column with Max Width */}
        <div className="space-y-4">
          {loading ? (
            <div className="text-center py-8">
              <LoadingSpinner size="md" message="Loading players..." />
            </div>
          ) : filteredPlayers.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">No players found</p>
            </div>
          ) : viewModeSquad === 'cards' ? (
            <div className="grid grid-cols-1 gap-4">
              {filteredPlayers.map((player) => (
                  <div key={player.id} className="flex justify-center">
                    <div className="w-full max-w-[300px] relative">
                      <FifaStylePlayerCard
                        player={player}
                        team={teamForCard}
                        onEdit={handleEditPlayer}
                        onManageParents={handleManageParents}
                        onRemoveFromSquad={handleRemoveFromSquad}
                        onUpdatePhoto={handleUpdatePhoto}
                        onDeletePhoto={handleDeletePhoto}
                        onSaveFunStats={handleSaveFunStats}
                        onSavePlayStyle={handleSavePlayStyle}
                        onSaveCardDesign={handleSaveCardDesign}
                        onManageAttributes={handleManageAttributes}
                        onManageObjectives={handleManageObjectives}
                        onManageComments={handleManageComments}
                        onViewStats={handleViewStats}
                        onViewHistory={handleViewHistory}
                        onTransferPlayer={handleTransferPlayer}
                        onLeaveTeam={handleLeaveTeam}
                      />
                    </div>
                  </div>
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredPlayers.map((player) => {
                const availabilityColor =
                  player.availability === 'green' ? 'bg-success' :
                  player.availability === 'amber' ? 'bg-warning' :
                  player.availability === 'red' ? 'bg-destructive' : 'bg-white/40';
                const isGK = player.type === 'goalkeeper';
                return (
                  <button
                    key={player.id}
                    onClick={() => handlePlayerCardClick(player)}
                    className="w-full flex items-center gap-3 p-3 ios-card text-white active:scale-[0.99] transition-transform"
                  >
                    {player.photoUrl ? (
                      <img
                        src={player.photoUrl}
                        alt={shownName(player)}
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-white/20 flex-shrink-0"
                      />
                    ) : (
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center text-base font-bold flex-shrink-0 ring-2 ring-white/20 ${
                        isGK ? 'bg-warning text-warning' : 'bg-white/15 text-white'
                      }`}>
                        {player.squadNumber ?? '?'}
                      </div>
                    )}
                    <div className="flex-1 min-w-0 text-left">
                      <div className="font-semibold truncate text-white">{shownName(player)}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        #{player.squadNumber ?? '—'} · {isGK ? 'Goalkeeper' : 'Outfield'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`w-2.5 h-2.5 rounded-full ${availabilityColor}`} aria-hidden />
                      <ChevronRight className="h-5 w-5 text-muted-foreground" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Modals */}
      {selectedPlayer && (
        <>
          <PlayerActionSheet
            player={selectedPlayer}
            isOpen={actionSheetOpen}
            onClose={() => setActionSheetOpen(false)}
            onEditPlayer={handleEditPlayer}
            onManageParents={handleManageParents}
            onManageAttributes={handleManageAttributes}
            onManageObjectives={handleManageObjectives}
            onManageComments={handleManageComments}
            onViewStats={handleViewStats}
            onViewHistory={handleViewHistory}
            onViewTrainingPlans={handleViewTrainingPlans}
            onTransferPlayer={handleTransferPlayer}
            onLeaveTeam={handleLeaveTeam}
          />
          
          <EditPlayerModal
            player={selectedPlayer}
            isOpen={editModalOpen}
            onClose={() => setEditModalOpen(false)}
            onSave={() => {
              loadPlayers();
              setEditModalOpen(false);
            }}
          />
          
          <PlayerStatsModal
            player={selectedPlayer}
            isOpen={statsModalOpen}
            onClose={() => setStatsModalOpen(false)}
          />
          
          <PlayerAttributesModal
            player={selectedPlayer}
            isOpen={attributesModalOpen}
            onClose={() => setAttributesModalOpen(false)}
            onSave={() => {
              loadPlayers();
              setAttributesModalOpen(false);
            }}
          />
          
          <PlayerObjectivesModal
            player={selectedPlayer}
            isOpen={objectivesModalOpen}
            onClose={() => setObjectivesModalOpen(false)}
            onSave={() => {
              loadPlayers();
              setObjectivesModalOpen(false);
            }}
          />
          
          <PlayerCommentsModal
            player={selectedPlayer}
            isOpen={commentsModalOpen}
            onClose={() => setCommentsModalOpen(false)}
            onSave={() => {
              loadPlayers();
              setCommentsModalOpen(false);
            }}
          />
          
          <PlayerHistoryModal
            player={selectedPlayer}
            isOpen={historyModalOpen}
            onClose={() => setHistoryModalOpen(false)}
          />
          
          <PlayerParentsModal
            player={selectedPlayer}
            isOpen={parentsModalOpen}
            onClose={() => setParentsModalOpen(false)}
            onSave={() => {
              loadPlayers();
              setParentsModalOpen(false);
            }}
          />

          <PlayerTrainingPlansModal
            player={selectedPlayer}
            isOpen={trainingPlansModalOpen}
            onClose={() => setTrainingPlansModalOpen(false)}
          />
        </>
      )}

      {/* Transfer Player Modal */}
      <Dialog open={transferModalOpen} onOpenChange={(open) => { if (!transferring) { setTransferModalOpen(open); if (!open) setSelectedPlayer(null); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Transfer Player</DialogTitle>
          </DialogHeader>
          {selectedPlayer && currentTeam && (
            <PlayerTransferForm
              player={selectedPlayer}
              currentTeamId={currentTeam.id}
              onSubmit={executeTransfer}
              onCancel={() => { setTransferModalOpen(false); setSelectedPlayer(null); }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Add Player Modal */}
      <Dialog open={showAddPlayer} onOpenChange={setShowAddPlayer}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Player</DialogTitle>
          </DialogHeader>
          {currentTeam && (
            <PlayerForm
              teamId={currentTeam.id}
              onSubmit={async (playerData) => {
                try {
                  const { error } = await supabase
                    .from('players')
                    .insert({
                      name: playerData.name!,
                      squad_number: playerData.squadNumber!,
                      date_of_birth: playerData.dateOfBirth!,
                      type: playerData.type!,
                      availability: playerData.availability || 'green',
                      subscription_type: playerData.subscriptionType || 'full_squad',
                      team_id: currentTeam.id,
                      kit_sizes: playerData.kit_sizes || {},
                      // Passed on to player_medical, where only the staff and the player's family read them.
                      medical_conditions: playerData.medicalConditions || null,
                      medical_treatment: playerData.medicalTreatment || null
                    });
                  if (error) throw error;
                  toast({ title: 'Player Added', description: `${shownName({ name: playerData.name })} has been added to the team` });
                  loadPlayers();
                  setShowAddPlayer(false);
                } catch (error: any) {
                  toast({ title: 'Error', description: error.message || 'Failed to add player', variant: 'destructive' });
                }
              }}
              onCancel={() => setShowAddPlayer(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Code Management Modal */}
      {currentTeam && (
        <CodeManagementModal
          isOpen={showCodeManagement}
          onClose={() => setShowCodeManagement(false)}
          teamId={currentTeam.id}
        />
      )}

      {/* Staff Management Modal */}
      {currentTeam && (
        <StaffManagementModal
          isOpen={showStaffManagement}
          onClose={() => setShowStaffManagement(false)}
          team={currentTeam}
          onUpdate={() => loadPlayers()}
        />
      )}

      {/* Medical Summary Sheet */}
      <Sheet open={showMedicalSummary} onOpenChange={setShowMedicalSummary}>
        <SheetContent side="bottom" className="h-[85vh] flex flex-col">
          <SheetHeader className="border-b pb-4">
            <SheetTitle className="flex items-center gap-2">
              <Heart className="h-5 w-5 text-destructive" />
              Medical Conditions Summary
            </SheetTitle>
          </SheetHeader>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {medicalLoading ? (
              <div className="text-center py-8">
                <LoadingSpinner size="md" message="Loading medical data..." />
              </div>
            ) : medicalProblem ? (
              <p role="alert" className="py-8 text-center text-sm text-warning">{medicalProblem}</p>
            ) : medicalData.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Heart className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No players with medical conditions recorded</p>
              </div>
            ) : (
              medicalData.map(record => (
                <div key={record.id} className="border rounded-lg p-4 space-y-2">
                  <div className="flex items-center gap-3">
                    {record.photoUrl ? (
                      <img src={record.photoUrl} alt={shownName(record)} className="w-10 h-10 rounded-full object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold">
                        {record.squadNumber || '?'}
                      </div>
                    )}
                    <div>
                      <h4 className="font-semibold">{shownName(record)}</h4>
                      <p className="text-sm text-muted-foreground">#{record.squadNumber}</p>
                    </div>
                  </div>

                  {record.medicalConditions && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Conditions</p>
                      <p className="text-sm">{record.medicalConditions}</p>
                    </div>
                  )}

                  {record.medicalTreatment && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Treatment / Medicines</p>
                      <p className="text-sm">{record.medicalTreatment}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </MobileLayout>
  );
}
