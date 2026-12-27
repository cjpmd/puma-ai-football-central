import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { InvitePerson } from '@/components/invitations/InvitePerson';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { FAMILY_INVITES, STAFF_INVITES } from '@/lib/invitations';
import { shownName } from '@/lib/playerNames';

const field = 'h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground';

/** Inviting from the list of users: which team, and its staff or one player's family. Then the window every invitation uses. */
export function UserInvitationModal({ onClose, onInviteSent }: { onClose: () => void; onInviteSent: () => void }) {
  const { allTeams, teams } = useAuth();
  const choices = allTeams.length > 0 ? allTeams : teams;
  const [teamId, setTeamId] = useState(choices[0]?.id ?? '');
  const [playerId, setPlayerId] = useState('');
  const [ready, setReady] = useState(false);
  const players = useQuery({
    queryKey: ['invite-players', teamId],
    queryFn: async () => {
      const found = await supabase.from('players').select('id, name, team_id').eq('team_id', teamId).eq('status', 'active').order('name');
      if (found.error) throw found.error;
      return found.data;
    },
    enabled: teamId !== '',
  });
  const team = choices.find((entry) => entry.id === teamId);
  const player = players.data?.find((entry) => entry.id === playerId);
  if (ready && team) {
    return <InvitePerson to={player ? shownName(player) : team.name} roles={player ? FAMILY_INVITES : STAFF_INVITES} teamId={team.id} playerId={player?.id} onClose={onClose} onInvited={onInviteSent} />;
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Who is the invitation for?</DialogTitle>
          <DialogDescription>Choose the team, then its staff or one player's family.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="invite-team">Team</Label>
          <select id="invite-team" className={field} value={teamId} onChange={(event) => { setTeamId(event.target.value); setPlayerId(''); }}>
            {choices.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-for">For</Label>
          <select id="invite-for" className={field} value={playerId} onChange={(event) => setPlayerId(event.target.value)}>
            <option value="">The team's staff</option>
            {(players.data ?? []).map((entry) => <option key={entry.id} value={entry.id}>{shownName(entry)}'s family</option>)}
          </select>
        </div>
        <Button className="min-h-11 w-full" disabled={!team} onClick={() => setReady(true)}>Continue</Button>
      </DialogContent>
    </Dialog>
  );
}
