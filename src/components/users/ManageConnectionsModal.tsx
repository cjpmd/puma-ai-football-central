import { shownName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Link2, X, QrCode, Hash } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { TeamJoinModal } from '@/components/codes/TeamJoinModal';
import { PlayerLinkModal } from '@/components/codes/PlayerLinkModal';

interface ManageConnectionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ConnectedPlayer {
  id: string;
  name: string;
  squad_number: number;
  team_name: string;
  age_group: string;
  relationship: string;
}

// All queries in this component are scoped to the authenticated user's own data
// (user_players filtered by user.id). Joining a team or a player goes through a code, which the database checks.
// There is no cross-user data exposure — no admin RLS bypass is needed here.
export const ManageConnectionsModal: React.FC<ManageConnectionsModalProps> = ({
  isOpen, onClose
}) => {
  const { user, profile, teams, clubs, refreshUserData } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [connectedPlayers, setConnectedPlayers] = useState<ConnectedPlayer[]>([]);
  const [teamJoinModalOpen, setTeamJoinModalOpen] = useState(false);
  const [playerLinkModalOpen, setPlayerLinkModalOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadConnectedPlayers();
    }
  }, [isOpen]);

  const loadConnectedPlayers = async () => {
    try {
      if (!user) throw new Error('User not authenticated');
      const { data, error } = await supabase
        .from('user_players')
        .select(`
          id,
          relationship,
          players!inner(
            id,
            name,
            squad_number,
            teams!inner(
              name,
              age_group
            )
          )
        `)
        .eq('user_id', user.id);

      if (error) throw error;

      const players = data?.map(connection => ({
        id: connection.id,
        name: (connection.players as any).name,
        squad_number: (connection.players as any).squad_number,
        team_name: (connection.players as any).teams?.name || 'Unknown Team',
        age_group: (connection.players as any).teams?.age_group || 'Unknown',
        relationship: connection.relationship
      })) || [];

      setConnectedPlayers(players);
    } catch (error: any) {
      logger.error('Error loading connected players:', error);
    }
  };

  const handleRemovePlayerConnection = async (connectionId: string, playerName: string) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('user_players')
        .delete()
        .eq('id', connectionId);

      if (error) throw error;

      toast({
        title: 'Success',
        description: `Removed connection to ${playerName}`
      });

      await loadConnectedPlayers();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            Manage Connections
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="connect" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="connect">Connect</TabsTrigger>
            <TabsTrigger value="current">Current Connections</TabsTrigger>
          </TabsList>

          <TabsContent value="connect" className="space-y-4">
            {/* New Team Join with Code */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <QrCode className="h-5 w-5" />
                  Join Team with Code
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Parents and players use their own code from the coach. Coaches and staff use the team's code.
                </p>
                <Button 
                  onClick={() => setTeamJoinModalOpen(true)}
                  className="w-full"
                >
                  Join Team with Code
                </Button>
              </CardContent>
            </Card>

            {/* New Player Link with Code */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Hash className="h-5 w-5" />
                  Link to Player
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Use a player or parent linking code to connect to a specific player
                </p>
                <Button 
                  onClick={() => setPlayerLinkModalOpen(true)}
                  className="w-full"
                >
                  Link to Player
                </Button>
              </CardContent>
            </Card>

          </TabsContent>

          <TabsContent value="current" className="space-y-4">
            {/* Current Teams */}
            {teams && teams.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Connected Teams</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {teams.map((team) => (
                      <div key={team.id} className="flex items-center justify-between p-2 border rounded">
                        <div>
                          <div className="font-medium">{team.name}</div>
                          <div className="text-sm text-muted-foreground">{team.ageGroup} • {team.gameFormat}</div>
                        </div>
                        <Badge variant="outline">Team Member</Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Current Clubs */}
            {clubs && clubs.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Connected Clubs</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {clubs.map((club) => (
                      <div key={club.id} className="flex items-center justify-between p-2 border rounded">
                        <div>
                          <div className="font-medium">{club.name}</div>
                          <div className="text-sm text-muted-foreground">
                            {club.serialNumber && `Serial: ${club.serialNumber}`}
                          </div>
                        </div>
                        <Badge variant="outline">Club Member</Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Connected Players */}
            {connectedPlayers && connectedPlayers.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Connected Players</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {connectedPlayers.map((player) => (
                      <div key={player.id} className="flex items-center justify-between p-2 border rounded">
                        <div>
                          <div className="font-medium">{shownName(player)} #{player.squad_number}</div>
                          <div className="text-sm text-muted-foreground">
                            {player.team_name} • {player.age_group}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{player.relationship}</Badge>
                          <Button aria-label="Close" 
                            variant="outline" 
                            size="sm"
                            onClick={() => handleRemovePlayerConnection(player.id, shownName(player))}
                            disabled={loading}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Current Roles */}
            {profile?.roles && profile.roles.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Your Roles</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {profile.roles.map((role) => (
                      <Badge key={role} variant="secondary">
                        {role.replace('_', ' ').toUpperCase()}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {(!teams || teams.length === 0) && (!clubs || clubs.length === 0) && (!connectedPlayers || connectedPlayers.length === 0) && (
              <div className="text-center py-8 text-muted-foreground">
                <Link2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No connections found. Use the Connect tab to link your account.</p>
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* New Code-Based Modals */}
        <TeamJoinModal 
          isOpen={teamJoinModalOpen} 
          onClose={() => setTeamJoinModalOpen(false)}
          onSuccess={refreshUserData}
        />
        <PlayerLinkModal 
          isOpen={playerLinkModalOpen} 
          onClose={() => setPlayerLinkModalOpen(false)}
          onSuccess={refreshUserData}
        />
      </DialogContent>
    </Dialog>
  );
};