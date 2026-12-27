import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { inviteLink, invitePerson, inviteProblem, wordsFor, type InviteRole } from '@/lib/invitations';
import { logger } from '@/lib/logger';

const LABELS: Record<InviteRole, string> = {
  team_coach: 'Coach', team_assistant_manager: 'Assistant manager', team_manager: 'Manager', parent: 'Parent or guardian', player: 'The player',
  club_admin: 'Club admin', club_chair: 'Club chair', club_secretary: 'Club secretary',
};

interface Props {
  /** The team, player or club they join, as the person inviting knows it. */
  to: string;
  roles: readonly InviteRole[];
  teamId?: string | undefined;
  playerId?: string | undefined;
  clubId?: string | undefined;
  name?: string;
  email?: string;
  onClose: () => void;
  onInvited?: () => void;
}

/** Inviting someone by email: the one window for a team's staff, a player's family and a club's people. */
export function InvitePerson({ to, roles, teamId, playerId, clubId, name: known = '', email: address = '', onClose, onInvited }: Props) {
  const [name, setName] = useState(known);
  const [email, setEmail] = useState(address);
  const [role, setRole] = useState<InviteRole>(roles[0]!);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [made, setMade] = useState<{ link: string; sent: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setBusy(true);
    setProblem(null);
    try {
      const done = await invitePerson(supabase, { role, email, name, teamId, playerId, clubId });
      setMade({ link: inviteLink(window.location.origin, done.code), sent: done.sent });
      onInvited?.();
    } catch (error) {
      logger.error('Invitation not made:', error);
      setProblem(inviteProblem(error));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(made!.link);
      setCopied(true);
    } catch {
      // The link is on screen to select by hand.
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        {made ? (
          <>
            <DialogHeader>
              <DialogTitle>{made.sent ? 'Invitation sent' : 'Invitation ready to pass on'}</DialogTitle>
              <DialogDescription>
                {made.sent ? `We've emailed ${email.trim()}. The invitation lasts a week.` : `The email couldn't be sent. Send ${name.trim()} this link yourself. It lasts a week and only works for ${email.trim()}.`}
              </DialogDescription>
            </DialogHeader>
            <p className="select-all break-all rounded-lg border border-border p-3 text-sm">{made.link}</p>
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button className="min-h-11 flex-1" onClick={onClose}>Done</Button>
              <Button variant="outline" className="min-h-11 flex-1" onClick={() => void copy()}><span aria-live="polite">{copied ? 'Link copied' : 'Copy the link'}</span></Button>
            </div>
          </>
        ) : (
          <form noValidate onSubmit={(event) => void send(event)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Invite by email</DialogTitle>
              <DialogDescription>To {to}. They get a link that lasts a week and only works with their own email address.</DialogDescription>
            </DialogHeader>
            {roles.length > 1 ? (
              <div className="space-y-2">
                <Label htmlFor="invite-role">Invite as</Label>
                <select id="invite-role" className="h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground" value={role} onChange={(event) => setRole(event.target.value as InviteRole)}>
                  {roles.map((value) => <option key={value} value={value}>{LABELS[value]}</option>)}
                </select>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="invite-name">Their name</Label>
              <Input id="invite-name" className="h-11 text-base" autoComplete="off" maxLength={120} value={name} onChange={(event) => { setName(event.target.value); setProblem(null); }} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-email">Their email</Label>
              <Input id="invite-email" type="email" inputMode="email" className="h-11 text-base" autoComplete="off" maxLength={254} value={email} onChange={(event) => { setEmail(event.target.value); setProblem(null); }} />
            </div>
            <p className="text-sm text-muted-foreground">They join as {wordsFor(role)} as soon as they accept.</p>
            {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}
            <Button type="submit" className="min-h-11 w-full" disabled={busy || !name.trim() || !email.trim()}>{busy ? 'Sending…' : 'Send invitation'}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
