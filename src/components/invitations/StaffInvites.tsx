import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InvitationResendPanel } from '@/components/users/InvitationResendPanel';
import { supabase } from '@/integrations/supabase/client';
import { STAFF_INVITES } from '@/lib/invitations';
import { InvitePerson } from './InvitePerson';

/** Inviting a team's staff by email, and the invitations still waiting. Only there for whoever can change the team's staff. */
export function StaffInvites({ teamId, teamName }: { teamId: string; teamName: string }) {
  const client = useQueryClient();
  const [inviting, setInviting] = useState(false);
  const may = useQuery({
    queryKey: ['may-invite-staff', teamId],
    queryFn: async () => {
      const answer = await supabase.rpc('i_may_invite', { p_role: 'team_coach', p_team: teamId, p_club: null as unknown as string });
      if (answer.error) throw answer.error;
      return answer.data;
    },
  });
  if (!may.data) return null;
  return (
    <div className="space-y-4 rounded-xl border border-border p-4">
      <Button variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => setInviting(true)}><Mail className="mr-2 h-4 w-4" />Invite staff by email</Button>
      <InvitationResendPanel teamId={teamId} staffOnly />
      {inviting ? <InvitePerson to={teamName} roles={STAFF_INVITES} teamId={teamId} onClose={() => setInviting(false)} onInvited={() => void client.invalidateQueries({ queryKey: ['invitations'] })} /> : null}
    </div>
  );
}
