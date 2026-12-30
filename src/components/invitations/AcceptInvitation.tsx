import { useCallback, useEffect, useState } from 'react';
import { AuthFrame, FrameTitle } from '@/components/auth/AuthFrame';
import { SignUpForm } from '@/components/auth/SignUpForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { acceptInvitation, inviteLink, inviteProblem, readInvitation, wordsFor, type OpenInvitation } from '@/lib/invitations';
import { logger } from '@/lib/logger';
import { useNavigate } from '@/lib/router-compat';

/** Where the link in an invitation email lands: what it is for, then an account if they need one, then in. */
export function AcceptInvitation({ code, onSignIn }: { code: string; onSignIn: (email: string) => void }) {
  const navigate = useNavigate();
  const { user, loading, refreshUserData } = useAuth();
  const [invitation, setInvitation] = useState<OpenInvitation | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');

  const read = useCallback(async () => {
    setProblem(null);
    try {
      const found = await readInvitation(supabase, code);
      setInvitation(found);
      setEmail(found.email);
    } catch (error) {
      logger.error('Invitation not read:', error);
      setProblem(inviteProblem(error));
    }
  }, [code]);
  useEffect(() => { void read(); }, [read]);

  const accept = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await acceptInvitation(supabase, code);
      navigate('/dashboard', { replace: true });
      void refreshUserData();
    } catch (error) {
      logger.error('Invitation not accepted:', error);
      setProblem(inviteProblem(error));
      setBusy(false);
    }
  };

  if (!invitation) {
    if (!problem) return <div className="min-h-dvh ios-wallpaper-twilight" aria-busy="true" />;
    return (
      <AuthFrame>
        <FrameTitle title="This invitation can't be opened">{problem}</FrameTitle>
        <Button className="h-12 w-full text-base" onClick={() => navigate(user ? '/dashboard' : '/auth', { replace: true })}>{user ? 'Go to Origin Sports' : 'Go to sign in'}</Button>
        <Button variant="link" className="mt-2 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40" onClick={() => void read()}>Try again</Button>
      </AuthFrame>
    );
  }

  const title = `Join ${invitation.joins}`;
  const as = invitation.player ? (invitation.role === 'parent' ? `the parent or guardian of ${invitation.player}` : invitation.player) : wordsFor(invitation.role);
  const said = `You've been invited${invitation.club ? ` by ${invitation.club}` : ''} to join as ${as}.`;
  const wrong = problem ? <p role="alert" className="mb-4 text-sm text-destructive">{problem}</p> : null;

  // The account may still be on its way after signing up here: the button stays busy until they are in.
  if (user || busy) {
    if (user && !busy && user.email?.toLowerCase() !== invitation.email.toLowerCase()) {
      return (
        <AuthFrame>
          <FrameTitle title={title}>
            This invitation is for <strong className="break-all text-foreground">{invitation.email}</strong>. You are signed in as <strong className="break-all text-foreground">{user.email}</strong>.
          </FrameTitle>
          <Button className="h-12 w-full text-base" onClick={() => void supabase.auth.signOut()}>Sign out and use the invitation</Button>
          <Button variant="link" className="mt-2 h-11 w-full text-foreground underline underline-offset-4 decoration-white/40" onClick={() => navigate('/dashboard', { replace: true })}>Not now</Button>
        </AuthFrame>
      );
    }
    return (
      <AuthFrame>
        <FrameTitle title={title}>{said}</FrameTitle>
        {wrong}
        <Button className="h-12 w-full text-base" disabled={busy} onClick={() => void accept()}>{busy ? 'Joining…' : 'Accept and join'}</Button>
      </AuthFrame>
    );
  }
  if (loading) return <div className="min-h-dvh ios-wallpaper-twilight" aria-busy="true" />;
  return (
    <AuthFrame>
      <div className="mb-8 rounded-xl border border-white/10 bg-card/80 p-4">
        <p className="font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{said}</p>
      </div>
      {wrong}
      <SignUpForm email={email} onEmail={setEmail} fixedEmail name={invitation.name} back={inviteLink(window.location.origin, code)} onSignedIn={() => void accept()} onSignIn={() => onSignIn(invitation.email)} />
    </AuthFrame>
  );
}
