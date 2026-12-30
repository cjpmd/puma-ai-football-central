import { shownName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { EmptyNote } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { playersService } from '@/services/playersService';
import { useToast } from '@/hooks/use-toast';
import { Player, Team } from '@/types';
import { LayoutGrid, Plus, Rows3, Search, X } from 'lucide-react';
import { PlayerForm } from './PlayerForm';
import { type PlayerAction, SquadList } from './SquadList';
import { FifaStylePlayerCard } from './FifaStylePlayerCard';
import { PlayerParentModal } from './PlayerParentModal';
import { PlayerAttributesModal } from './PlayerAttributesModal';
import { PlayerObjectivesModal } from './PlayerObjectivesModal';
import { PlayerCommentsModal } from './PlayerCommentsModal';
import { PlayerStatsModal } from './PlayerStatsModal';
import { PlayerHistoryModal } from './PlayerHistoryModal';
import { PlayerTransferForm } from './PlayerTransferForm';
import { PlayerLeaveForm } from './PlayerLeaveForm';

interface PlayerManagementProps {
  team: Team;
}

const VIEW_KEY = 'squad-view';

// Type for user-player relationship
interface UserPlayerLink {
  player_id: string;
  relationship: string;
}

export const PlayerManagement: React.FC<PlayerManagementProps> = ({ team }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [view, setView] = useState<'list' | 'cards'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list'; } catch { return 'list'; } });
  const showAs = (next: 'list' | 'cards') => { setView(next); try { localStorage.setItem(VIEW_KEY, next); } catch { /* it is only remembered on this computer */ } };
  const [subscriptionFilter, setSubscriptionFilter] = useState<string>('all');
  const [showPlayerForm, setShowPlayerForm] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [userPlayerLinks, setUserPlayerLinks] = useState<UserPlayerLink[]>([]);
  const [parentCounts, setParentCounts] = useState<Record<string, number>>({});

  // Fetch user's player links to determine access control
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

  // Fetch active players
  const { data: players = [], isLoading, error } = useQuery({
    queryKey: ['active-players', team.id],
    queryFn: () => {
      logger.log('PlayerManagement: Fetching players for team:', team.id);
      return playersService.getActivePlayersByTeamId(team.id);
    },
  });

  // Fetch parent counts for all players
  useEffect(() => {
    const fetchParentCounts = async () => {
      if (players.length === 0) return;
      
      const playerIds = players.map(p => p.id);
      const { data, error } = await supabase
        .from('user_players')
        .select('player_id')
        .in('player_id', playerIds);
      
      if (!error && data) {
        const counts = data.reduce((acc, item) => {
          acc[item.player_id] = (acc[item.player_id] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
        setParentCounts(counts);
      }
    };
    
    fetchParentCounts();
  }, [players]);

  // Check if current user is linked to a specific player as "self" (hide Manage Parents)
  const isPlayerSelf = (playerId: string): boolean => {
    return userPlayerLinks.some(link => link.player_id === playerId && link.relationship === 'self');
  };

  // Create player mutation
  const createPlayerMutation = useMutation({
    mutationFn: (playerData: any) => playersService.createPlayer(playerData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
      setShowPlayerForm(false);
      toast({
        title: 'Player Added',
        description: 'Player has been successfully added to the team.',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.message || 'Failed to add player',
        variant: 'destructive',
      });
    },
  });

  // Update player mutation
  const updatePlayerMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Player> }) => 
      playersService.updatePlayer(id, data),
    onSuccess: (updatedPlayer) => { // updatedPlayer is the returned data from playersService.updatePlayer
      queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
      // Update selectedPlayer if it's the one being edited, to reflect changes immediately on the card
      if (selectedPlayer && selectedPlayer.id === updatedPlayer.id) {
        setSelectedPlayer(updatedPlayer);
      }
      if (editingPlayer && editingPlayer.id === updatedPlayer.id) {
        setEditingPlayer(updatedPlayer); // If editing in form, update that too
      }
      toast({
        title: 'Player Updated',
        description: 'Player information has been successfully updated.',
      });
    },
    onError: (error: any) => {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update player',
        variant: 'destructive',
      });
    },
  });

  // Delete player photo mutation
  const deletePlayerPhotoMutation = useMutation({
    mutationFn: (player: Player) => playersService.deletePlayerPhoto(player),
    onSuccess: (updatedPlayer) => {
      queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
      if (selectedPlayer && selectedPlayer.id === updatedPlayer.id) {
        setSelectedPlayer(prev => {
          if (!prev) return null;
          const { photoUrl: _deletedPhotoUrl, ...rest } = prev;
          return rest;
        });
      }
      toast({
        title: 'Photo Deleted',
        description: `Photo for ${shownName(updatedPlayer)} has been successfully deleted.`,
      });
    },
    onError: (error: any, variables) => {
      toast({
        title: 'Error Deleting Photo',
        description: error.message || `Failed to delete photo for ${shownName(variables)}.`,
        variant: 'destructive',
      });
    },
  });

  // Filter players based on search and subscription type
  const filteredPlayers = players.filter(player => {
    const matchesSearch = player.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      player.squadNumber?.toString().includes(searchTerm);
    
    const matchesSubscription = subscriptionFilter === 'all' || 
      player.subscriptionType === subscriptionFilter;
    
    return matchesSearch && matchesSubscription;
  });

  const handleModalOpen = (modal: string, player: Player) => {
    logger.log(`[PlayerManagement] handleModalOpen: Modal "${modal}" for player "${player.name}"`);
    setSelectedPlayer(player);
    setActiveModal(modal);
  };

  const handleClosePlayerForm = () => {
    setShowPlayerForm(false);
    setEditingPlayer(null);
  };

  const handleModalClose = () => {
    logger.log("[PlayerManagement] handleModalClose called");
    setSelectedPlayer(null);
    setActiveModal(null);
  };

  const handlePlayerSubmit = (playerData: any) => {
    if (editingPlayer) {
      updatePlayerMutation.mutate({
        id: editingPlayer.id,
        data: playerData
      }, {
        onSuccess: (updatedPlayer) => { 
          queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
          setEditingPlayer(null);
          setShowPlayerForm(false);
          toast({
            title: 'Player Updated',
            description: 'Player information has been successfully updated.',
          });
        }
      });
    } else {
      createPlayerMutation.mutate({
        ...playerData,
        team_id: team.id
      });
    }
  };

  const handlePlayerUpdate = (updatedData: any) => {
    if (!selectedPlayer) return;
    
    updatePlayerMutation.mutate({
      id: selectedPlayer.id,
      data: updatedData
    });
    // Modal close is handled by the specific modal's onClose or PlayerForm logic if it's a direct edit
    // If this is a generic update from a modal, close it:
    // handleModalClose(); // This might be too aggressive if called from PlayerForm, for example.
  };

  const handleEditPlayer = (player: Player) => {
    logger.log(`[PlayerManagement] handleEditPlayer called for player: ${player.name}`);
    setEditingPlayer(player);
    setShowPlayerForm(true);
  };

  const handleManageParents = (player: Player) => {
    logger.log(`[PlayerManagement] handleManageParents for player: ${player.name}`);
    handleModalOpen('parents', player);
  };
  
  const handleRemoveFromSquad = (player: Player) => {
    logger.log(`[PlayerManagement] handleRemoveFromSquad for player: ${player.name}`);
    if (window.confirm(`Are you sure you want to remove ${shownName(player)} from the squad? This usually means they are leaving the team.`)) {
      updatePlayerMutation.mutate({ id: player.id, data: { status: 'inactive' } }); 
       toast({
         title: 'Player Removed (Marked Inactive)',
         description: `${shownName(player)} has been marked as inactive.`,
       });
    }
  };

  const handleUpdatePhoto = async (player: Player, file: File) => {
    logger.log(`[PlayerManagement] handleUpdatePhoto for player: ${player.name}`);
    if (!player || !file) {
      toast({ title: 'Upload Error', description: 'Player or file missing.', variant: 'destructive' });
      return;
    }
    try {
      toast({ title: 'Uploading Photo...', description: `Uploading ${file.name} for ${shownName(player)}.` });
      const newPhotoUrl = await playersService.uploadPlayerPhoto(player.id, file);
      
      updatePlayerMutation.mutate({ 
        id: player.id, 
        data: { photoUrl: newPhotoUrl } 
      }, {
        onSuccess: (updatedPlayer) => {
          queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
          // If this player is currently selected for a modal or card view, update its state
          if (selectedPlayer && selectedPlayer.id === player.id) {
            setSelectedPlayer(prev => prev ? { ...prev, photoUrl: newPhotoUrl } : null);
          }
          // Update the player in the main 'players' list if possible, or rely on query invalidation
          const currentPlayers = queryClient.getQueryData<Player[]>(['active-players', team.id]);
          if (currentPlayers) {
            const updatedPlayers = currentPlayers.map(p => p.id === player.id ? { ...p, photoUrl: newPhotoUrl } : p);
            queryClient.setQueryData(['active-players', team.id], updatedPlayers);
          }

          toast({
            title: 'Photo Updated',
            description: `Photo for ${shownName(player)} has been successfully updated.`,
          });
        },
        onError: (error: any) => {
          toast({
            title: 'Photo Update Failed',
            description: error.message || `Failed to save photo URL for ${shownName(player)}.`,
            variant: 'destructive',
          });
        }
      });
    } catch (error: any) {
      logger.error('Error uploading photo:', error);
      toast({
        title: 'Upload Failed',
        description: error.message || 'An unexpected error occurred during photo upload.',
        variant: 'destructive',
      });
    }
  };

  const handleDeletePlayerPhoto = (playerToDeletePhoto: Player) => {
    if (!playerToDeletePhoto.photoUrl) {
      toast({ title: 'No Photo to Delete', description: 'This player does not have a photo.', variant: 'default' });
      return;
    }
    if (window.confirm(`Are you sure you want to delete the photo for ${playerToDeletePhoto.name}? This action cannot be undone.`)) {
      deletePlayerPhotoMutation.mutate(playerToDeletePhoto);
    }
  };

  const handleSaveFunStats = (player: Player, stats: Record<string, number>) => {
    logger.log(`[PlayerManagement] handleSaveFunStats for player: ${player.name}`, stats);
    updatePlayerMutation.mutate({
      id: player.id,
      data: { funStats: stats }
    });
  };

  const handleSavePlayStyle = (player: Player, playStyles: string[]) => {
    logger.log(`[PlayerManagement] handleSavePlayStyle for player: ${player.name}`, playStyles);
    updatePlayerMutation.mutate({
      id: player.id,
      data: { playStyle: JSON.stringify(playStyles) } // Ensure playStyle is stringified if stored as JSON string in DB
    });
  };

  const handleSaveCardDesign = (player: Player, designId: string) => {
    logger.log(`[PlayerManagement] handleSaveCardDesign for player: ${player.name}`, designId);
    updatePlayerMutation.mutate({
      id: player.id,
      data: { cardDesignId: designId }
    });
  };

  // New Handlers for Modals
  const handleManageAttributes = (player: Player) => {
    logger.log(`[PlayerManagement] handleManageAttributes for player: ${player.name}`);
    handleModalOpen('attributes', player);
  };

  const handleManageObjectives = (player: Player) => {
    logger.log(`[PlayerManagement] handleManageObjectives for player: ${player.name}`);
    handleModalOpen('objectives', player);
  };

  const handleManageComments = (player: Player) => {
    logger.log(`[PlayerManagement] handleManageComments for player: ${player.name}`);
    handleModalOpen('comments', player);
  };

  const handleViewStats = (player: Player) => {
    logger.log(`[PlayerManagement] handleViewStats for player: ${player.name}`);
    handleModalOpen('stats', player);
  };

  const handleViewHistory = (player: Player) => {
    logger.log(`[PlayerManagement] handleViewHistory for player: ${player.name}`);
    handleModalOpen('history', player);
  };

  const handleTransferPlayer = (player: Player) => {
    logger.log(`[PlayerManagement] handleTransferPlayer for player: ${player.name}`);
    handleModalOpen('transfer', player);
  };

  const handleLeaveTeam = (player: Player) => {
    logger.log(`[PlayerManagement] handleLeaveTeam for player: ${player.name}`);
    handleModalOpen('leave', player);
  };

  if (error) {
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="py-8">
            <div className="text-center text-destructive">
              <h3 className="font-semibold">Error loading players</h3>
              <p className="text-sm mt-2">{error.message}</p>
              <Button 
                onClick={() => window.location.reload()} 
                className="mt-4"
                variant="outline"
              >
                Retry
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid h-64 place-items-center"><LoadingSpinner /></div>
      </div>
    );
  }

  const act = (action: PlayerAction, player: Player) => (action === 'edit' ? handleEditPlayer(player) : handleModalOpen(action, player));
  const addPlayer = () => { setEditingPlayer(null); setShowPlayerForm(true); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Find a player" placeholder="Name or number" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
        </div>
        <Select value={subscriptionFilter} onValueChange={setSubscriptionFilter}>
          <SelectTrigger className="w-44" aria-label="Which players"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Everyone</SelectItem>
            <SelectItem value="full_squad">Full squad</SelectItem>
            <SelectItem value="training">Training only</SelectItem>
          </SelectContent>
        </Select>
        <p role="status" className="text-[15px] text-muted-foreground">{filteredPlayers.length} {filteredPlayers.length === 1 ? 'player' : 'players'}</p>
        <div className="ml-auto flex items-center gap-2">
          <div role="group" aria-label="Show players as" className="flex rounded-lg bg-card p-1">
            {([['list', 'List', Rows3], ['cards', 'Cards', LayoutGrid]] as const).map(([value, label, Icon]) => (
              <Button key={value} size="sm" variant={view === value ? 'default' : 'ghost'} aria-pressed={view === value} onClick={() => showAs(value)}><Icon />{label}</Button>
            ))}
          </div>
          <Button onClick={addPlayer}><Plus />Add player</Button>
        </div>
      </div>

      {filteredPlayers.length === 0 ? (
        players.length === 0
          ? <EmptyNote title="No players yet" action={<Button onClick={addPlayer}><Plus />Add player</Button>}>Add the squad, then link each player's parents so they can reply.</EmptyNote>
          : <EmptyNote title="Nobody matches" action={<Button variant="outline" onClick={() => { setSearchTerm(''); setSubscriptionFilter('all'); }}>Show everyone</Button>} />
      ) : view === 'list' ? <SquadList players={filteredPlayers} parents={parentCounts} onAction={act} /> : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
              {filteredPlayers.map((player) => (
                <FifaStylePlayerCard
                  key={player.id}
                  player={player}
                  team={team}
                  onEdit={handleEditPlayer}
                  onManageParents={handleManageParents}
                  linkedParentsCount={parentCounts[player.id] || 0}
                  onRemoveFromSquad={handleRemoveFromSquad}
                  onUpdatePhoto={handleUpdatePhoto}
                  onDeletePhoto={handleDeletePlayerPhoto}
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
              ))}
            </div>
      )}

      {/* Player Form Modal */}
      {showPlayerForm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="player-form-title" className="bg-card text-foreground rounded-[22px] p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto relative shadow-xl">
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
              onClick={handleClosePlayerForm}
              aria-label="Close player form"
            >
              <X className="h-5 w-5" />
            </Button>
            <h2 id="player-form-title" className="mb-4 font-display text-2xl font-bold uppercase leading-7">
              {editingPlayer ? 'Edit player' : 'Add a player'}
            </h2>
            <PlayerForm
              player={editingPlayer}
              onSubmit={handlePlayerSubmit}
              onCancel={handleClosePlayerForm}
              teamId={team.id}
            />
          </div>
        </div>
      )}

      {/* All Modals */}
      {selectedPlayer && (
        <>
          <PlayerParentModal
            player={selectedPlayer}
            isOpen={activeModal === 'parents'} 
            onClose={handleModalClose} 
          />
          
          <PlayerAttributesModal
            player={selectedPlayer}
            isOpen={activeModal === 'attributes'}
            onClose={handleModalClose}
            onSave={(attributes) => handlePlayerUpdate({ attributes })}
          />
          
          <PlayerObjectivesModal
            player={selectedPlayer}
            isOpen={activeModal === 'objectives'}
            onClose={handleModalClose}
            onSave={(objectives) => handlePlayerUpdate({ objectives })}
          />
          
          <PlayerCommentsModal
            player={selectedPlayer}
            isOpen={activeModal === 'comments'}
            onClose={handleModalClose}
            onSave={(comments) => handlePlayerUpdate({ comments })}
          />
          
          <PlayerStatsModal
            player={selectedPlayer}
            isOpen={activeModal === 'stats'}
            onClose={handleModalClose}
          />
          
          <PlayerHistoryModal
            player={selectedPlayer}
            isOpen={activeModal === 'history'}
            onClose={handleModalClose}
          />

          {activeModal === 'transfer' && (
            <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
              <div className="bg-card text-foreground rounded-[22px] p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto relative shadow-xl">
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
                  onClick={handleModalClose}
                  aria-label="Close transfer form"
                >
                  <X className="h-5 w-5" />
                </Button>
                <PlayerTransferForm
                  player={selectedPlayer}
                  currentTeamId={team.id}
                  onSubmit={() => {
                    handleModalClose();
                    queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
                  }}
                  onCancel={handleModalClose}
                />
              </div>
            </div>
          )}

          {activeModal === 'leave' && (
            <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
              <div className="bg-card text-foreground rounded-[22px] p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto relative shadow-xl">
                 <Button
                  variant="ghost"
                  size="icon"
                  className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
                  onClick={handleModalClose}
                  aria-label="Close leave form"
                >
                  <X className="h-5 w-5" />
                </Button>
                <PlayerLeaveForm
                  player={selectedPlayer}
                  onSubmit={(leaveDate, leaveComments) => {
                    if (!selectedPlayer) return;
                    updatePlayerMutation.mutate({
                      id: selectedPlayer.id,
                      data: { 
                        status: 'left', 
                        leaveDate: leaveDate, 
                        ...(leaveComments !== undefined ? { leaveComments } : {})
                      }
                    }, {
                      onSuccess: () => {
                        queryClient.invalidateQueries({ queryKey: ['active-players', team.id] });
                        handleModalClose();
                         toast({
                           title: 'Player Left Team',
                           description: `${shownName(selectedPlayer)} has been marked as left.`,
                         });
                      }
                    });
                  }}
                  onCancel={handleModalClose}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
