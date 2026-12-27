import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { inviteLink, invitePerson, inviteProblem, wordsFor, type InviteRole } from '@/lib/invitations';

const key = ['invitations'];

/** Invitations nobody has answered yet, that this person may send again or cancel. The database decides which those are. */
export function InvitationResendPanel({ teamId, staffOnly = false }: { teamId?: string; staffOnly?: boolean }) {
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const read = useQuery({
    queryKey: [...key, teamId ?? 'all', staffOnly],
    queryFn: async () => {
      const asked = supabase.from('user_invitations').select('id, email, name, role, team_id, player_id, club_id, expires_at, invitation_code').eq('status', 'pending').order('created_at', { ascending: false }).limit(200);
      const found = await (teamId ? asked.eq('team_id', teamId) : asked);
      if (found.error) throw found.error;
      return staffOnly ? found.data.filter((row) => !row.player_id) : found.data;
    },
  });
  type Row = NonNullable<typeof read.data>[number];
  const run = async (row: Row, work: () => Promise<string>) => {
    setBusy(row.id);
    try {
      toast.success(await work());
    } catch (error) {
      toast.error(inviteProblem(error));
    } finally {
      setBusy(null);
      setCancelling(null);
      void client.invalidateQueries({ queryKey: key });
    }
  };
  const again = (row: Row) => run(row, async () => {
    const done = await invitePerson(supabase, { role: row.role as InviteRole, email: row.email, name: row.name, teamId: row.team_id ?? undefined, playerId: row.player_id ?? undefined, clubId: row.club_id ?? undefined });
    return done.sent ? `Sent to ${row.email} again` : "It lasts another week, but the email couldn't be sent. Copy the link instead.";
  });
  const copy = (row: Row) => run(row, async () => { await navigator.clipboard.writeText(inviteLink(window.location.origin, row.invitation_code)); return 'Link copied'; });
  const cancel = (row: Row) => run(row, async () => {
    const gone = await supabase.from('user_invitations').delete().eq('id', row.id).select('id');
    if (gone.error) throw gone.error;
    if (gone.data.length === 0) throw new Error('invitation_used');
    return 'Invitation cancelled';
  });

  return (
    <section aria-label="Invitations waiting for an answer">
      <h3 className="mb-2 font-semibold">Waiting for an answer</h3>
      {read.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : read.error ? (
        <p className="text-sm text-muted-foreground">Invitations couldn't be loaded. <Button variant="link" className="h-auto p-0" onClick={() => void read.refetch()}>Try again</Button></p>
      ) : read.data.length === 0 ? <p className="text-sm text-muted-foreground">No invitations are waiting.</p> : (
        <ul className="divide-y divide-border">
          {read.data.map((row) => {
            const over = new Date(row.expires_at) < new Date();
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-3">
                <div className="min-w-0 flex-1 basis-52 text-sm"><p className="font-medium">{row.name}</p><p className="truncate text-muted-foreground">{row.email}</p><p className="text-muted-foreground">As {wordsFor(row.role)}, {over ? 'run out' : `until ${new Date(row.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}</p></div>
                <Button size="sm" variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => void again(row)}>{busy === row.id ? 'Working…' : 'Send again'}</Button>
                {over ? null : <Button size="sm" variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => void copy(row)}>Copy link</Button>}
                <Button size="sm" variant="outline" className="min-h-11" disabled={busy !== null} onClick={() => (cancelling === row.id ? void cancel(row) : setCancelling(row.id))}>{cancelling === row.id ? 'Cancel this invitation' : 'Cancel'}</Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
