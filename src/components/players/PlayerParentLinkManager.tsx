import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, UserPlus, Trash2, Users } from 'lucide-react';
import { InvitePerson } from '@/components/invitations/InvitePerson';
import { FAMILY_INVITES } from '@/lib/invitations';

interface LinkedParent {
  id: string;
  userId: string;
  name: string;
  email: string;
  relationship: string;
}

interface PlayerParentLinkManagerProps {
  isOpen: boolean;
  onClose: () => void;
  playerId: string;
  playerName: string;
  onLinksUpdated: () => void;
}

export function PlayerParentLinkManager({
  isOpen,
  onClose,
  playerId,
  playerName,
  onLinksUpdated
}: PlayerParentLinkManagerProps) {
  const [linkedParents, setLinkedParents] = useState<LinkedParent[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen && playerId) {
      loadLinkedParents();
    }
  }, [isOpen, playerId]);

  const loadLinkedParents = async () => {
    try {
      setLoading(true);
      
      // Step 1: Fetch user_players links (no embedded join to avoid FK issues)
      const { data: userPlayersData, error: linksError } = await supabase
        .from('user_players')
        .select('id, user_id, relationship')
        .eq('player_id', playerId);

      if (linksError) {
        logger.error('Error fetching user_players:', linksError.code, linksError.message);
        throw linksError;
      }

      if (!userPlayersData || userPlayersData.length === 0) {
        setLinkedParents([]);
        return;
      }

      // Step 2: Fetch profiles for the linked user IDs
      const userIds = [...new Set(userPlayersData.map(link => link.user_id))];
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('id, name, email')
        .in('id', userIds);

      if (profilesError) {
        logger.error('Error fetching profiles:', profilesError.code, profilesError.message);
        throw profilesError;
      }

      // Step 3: Build profile map and assemble result
      const profileMap = (profilesData || []).reduce((acc, profile) => {
        acc[profile.id] = profile;
        return acc;
      }, {} as Record<string, { id: string; name: string | null; email: string | null }>);

      const parents = userPlayersData.map((link) => ({
        id: link.id,
        userId: link.user_id,
        name: profileMap[link.user_id]?.name || 'Unknown',
        email: profileMap[link.user_id]?.email || '',
        relationship: link.relationship || 'parent'
      }));

      setLinkedParents(parents);
    } catch (error: any) {
      logger.error('Error loading linked parents:', error.code, error.message, error);
      toast({ title: 'Error', description: `Failed to load linked parents: ${error.message || 'Unknown error'}`, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveLink = async (linkId: string) => {
    try {
      const { error } = await supabase
        .from('user_players')
        .delete()
        .eq('id', linkId);

      if (error) throw error;

      toast({ title: 'Link Removed', description: 'Parent link has been removed' });
      loadLinkedParents();
      onLinksUpdated();
    } catch (error: any) {
      logger.error('Error removing link:', error);
      toast({ title: 'Error', description: 'Failed to remove link', variant: 'destructive' });
    }
  };

  if (inviting) return <InvitePerson to={playerName} roles={FAMILY_INVITES} playerId={playerId} onClose={() => setInviting(false)} />;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Manage Parent Links
          </DialogTitle>
          <DialogDescription>
            Manage linked parents/guardians for {playerName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Current Links */}
          <div className="space-y-2">
            <Label className="text-sm font-medium">Linked Parents/Guardians</Label>
            {loading ? (
              <div className="flex items-center justify-center p-4">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : linkedParents.length === 0 ? (
              <div className="text-center py-4 text-muted-foreground text-sm">
                No parents linked yet
              </div>
            ) : (
              <div className="space-y-2">
                {linkedParents.map((parent) => (
                  <div key={parent.id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm truncate">{parent.name}</div>
                      <div className="text-xs text-muted-foreground truncate">{parent.email}</div>
                      <Badge variant="secondary" className="mt-1 capitalize text-xs">
                        {parent.relationship}
                      </Badge>
                    </div>
                    <Button aria-label="Delete"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-destructive"
                      onClick={() => handleRemoveLink(parent.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t pt-4">
            <Button onClick={() => setInviting(true)} className="min-h-11 w-full"><UserPlus className="mr-2 h-4 w-4" />Invite a parent by email</Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
