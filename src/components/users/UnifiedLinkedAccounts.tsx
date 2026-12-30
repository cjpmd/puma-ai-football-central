import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { 
  Link2, 
  Users, 
  Building2, 
  User, 
  X, 
  Plus,
  UserPlus,
  Shield,
  Trophy,
  QrCode
} from 'lucide-react';
import { TeamJoinModal } from '@/components/codes/TeamJoinModal';
import { PlayerLinkModal } from '@/components/codes/PlayerLinkModal';

interface LinkedEntity {
  id: string;
  type: 'team' | 'club' | 'player' | 'staff';
  name: string;
  role?: string;
  relationship?: string;
  context?: string;
  canRemove: boolean;
}

interface UnifiedLinkedAccountsProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdate?: () => void;
}

export const UnifiedLinkedAccounts: React.FC<UnifiedLinkedAccountsProps> = ({
  isOpen,
  onClose,
  onUpdate
}) => {
  const { user, teams, clubs, connectedPlayers, refreshUserData } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [linkedEntities, setLinkedEntities] = useState<LinkedEntity[]>([]);
  const [teamJoinModalOpen, setTeamJoinModalOpen] = useState(false);
  const [playerLinkModalOpen, setPlayerLinkModalOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadLinkedEntities();
    }
  }, [isOpen]);

  const loadLinkedEntities = async () => {
    if (!user?.id) return;

    setLoading(true);
    try {
      const entities: LinkedEntity[] = [];

      // Add teams
      if (teams) {
        teams.forEach(team => {
          entities.push({
            id: `team_${team.id}`,
            type: 'team',
            name: team.name,
            context: `${team.ageGroup || 'Team'} • ${team.gameFormat || 'Football'}`,
            canRemove: true
          });
        });
      }

      // Add clubs
      if (clubs) {
        clubs.forEach(club => {
          entities.push({
            id: `club_${club.id}`,
            type: 'club',
            name: club.name,
            context: club.serialNumber ? `Serial: ${club.serialNumber}` : 'Club Member',
            canRemove: true
          });
        });
      }

      // Add connected players
      if (connectedPlayers) {
        connectedPlayers.forEach(player => {
          entities.push({
            id: `player_${player.id}`,
            type: 'player',
            name: player.name,
            relationship: 'parent',
            context: 'Connected as Parent',
            canRemove: true
          });
        });
      }

      // Load staff assignments
      const { data: staffData } = await supabase
        .from('user_staff')
        .select(`
          id,
          relationship,
          team_staff!inner(
            id, name, role,
            teams!inner(name)
          )
        `)
        .eq('user_id', user.id);

      if (staffData) {
        staffData.forEach(link => {
          const staff = link.team_staff as any;
          const team = staff.teams;
          
          entities.push({
            id: `staff_${link.id}`,
            type: 'staff',
            name: staff.name,
            role: staff.role,
            context: `${staff.role} at ${team.name}`,
            canRemove: true
          });
        });
      }

      setLinkedEntities(entities);
    } catch (error: any) {
      logger.error('Error loading linked entities:', error);
      toast({
        title: 'Error',
        description: 'Failed to load linked accounts',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveEntity = async (entity: LinkedEntity) => {
    if (!confirm(`Are you sure you want to remove the connection to ${entity.name}?`)) {
      return;
    }

    setLoading(true);
    try {
      const [entityType, entityId] = entity.id.split('_') as [string, string];

      switch (entityType) {
        case 'team':
          if (!user) throw new TypeError('user is null');
          const { error: teamError } = await supabase
            .from('user_teams')
            .delete()
            .eq('user_id', user.id)
            .eq('team_id', entityId);
          if (teamError) throw teamError;
          break;

        case 'club':
          if (!user) throw new TypeError('user is null');
          const { error: clubError } = await supabase
            .from('user_clubs')
            .delete()
            .eq('user_id', user.id)
            .eq('club_id', entityId);
          if (clubError) throw clubError;
          break;

        case 'player':
          if (!user) throw new TypeError('user is null');
          const { error: playerError } = await supabase
            .from('user_players')
            .delete()
            .eq('user_id', user.id)
            .eq('player_id', entityId);
          if (playerError) throw playerError;
          break;

        case 'staff':
          const { error: staffError } = await supabase
            .from('user_staff')
            .delete()
            .eq('id', entityId);
          if (staffError) throw staffError;
          break;

        default:
          throw new Error('Unknown entity type');
      }

      toast({
        title: 'Success',
        description: `Removed connection to ${entity.name}`
      });

      await loadLinkedEntities();
      await refreshUserData();
      onUpdate?.();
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

  const getEntityIcon = (type: string) => {
    switch (type) {
      case 'team': return <Trophy className="h-4 w-4" />;
      case 'club': return <Building2 className="h-4 w-4" />;
      case 'player': return <User className="h-4 w-4" />;
      case 'staff': return <Shield className="h-4 w-4" />;
      default: return <Link2 className="h-4 w-4" />;
    }
  };

  const getEntityBadgeColor = (type: string) => {
    switch (type) {
      case 'team': return 'bg-primary/10 text-primary';
      case 'club': return 'bg-success/10 text-success';
      case 'player': return 'bg-primary/10 text-primary';
      case 'staff': return 'bg-warning/10 text-warning';
      default: return 'bg-secondary text-muted-foreground';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            Linked Accounts Management
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="current" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="current">Current Connections</TabsTrigger>
            <TabsTrigger value="add">Add Connections</TabsTrigger>
          </TabsList>

          <TabsContent value="current" className="space-y-4">
            {loading ? (
              <div className="flex items-center justify-center h-32">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : linkedEntities.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {linkedEntities.map((entity) => (
                  <Card key={entity.id} className="relative">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3 flex-1">
                          <div className="p-2 rounded-lg bg-muted">
                            {getEntityIcon(entity.type)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium truncate">{entity.name}</h4>
                            <p className="text-sm text-muted-foreground truncate">
                              {entity.context}
                            </p>
                            <div className="flex gap-2 mt-2">
                              <Badge 
                                variant="outline" 
                                className={getEntityBadgeColor(entity.type)}
                              >
                                {entity.type}
                              </Badge>
                              {entity.role && (
                                <Badge variant="outline">
                                  {entity.role}
                                </Badge>
                              )}
                              {entity.relationship && (
                                <Badge variant="outline">
                                  {entity.relationship}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                        {entity.canRemove && (
                          <Button aria-label="Close"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveEntity(entity)}
                            className="text-muted-foreground hover:text-destructive"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Link2 className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No linked accounts found</p>
                <p className="text-sm">Use the "Add Connections" tab to link accounts</p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="add" className="space-y-6">
            {/* Team Join */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <QrCode className="h-5 w-5" />
                  Join Team
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Parents and players use their own code from the coach. Coaches and staff use the team's code.
                </p>
                <Button 
                  onClick={() => setTeamJoinModalOpen(true)}
                  className="w-full"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Join Team with Code
                </Button>
              </CardContent>
            </Card>

            {/* Player Link */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-5 w-5" />
                  Link to Player
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">
                  Use a player or parent linking code to connect to a specific player
                </p>
                <Button 
                  onClick={() => setPlayerLinkModalOpen(true)}
                  className="w-full"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Link to Player
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Join Modals */}
        <TeamJoinModal
          isOpen={teamJoinModalOpen}
          onClose={() => setTeamJoinModalOpen(false)}
          onSuccess={() => {
            setTeamJoinModalOpen(false);
            loadLinkedEntities();
            refreshUserData();
            onUpdate?.();
          }}
        />

        <PlayerLinkModal
          isOpen={playerLinkModalOpen}
          onClose={() => setPlayerLinkModalOpen(false)}
          onSuccess={() => {
            setPlayerLinkModalOpen(false);
            loadLinkedEntities();
            refreshUserData();
            onUpdate?.();
          }}
        />
      </DialogContent>
    </Dialog>
  );
};