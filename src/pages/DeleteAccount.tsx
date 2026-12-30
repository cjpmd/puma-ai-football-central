import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from '@/lib/router-compat';
import { callApi } from '@/services/familyService';

const goes = ['Your sign-in and profile', 'Your place in your teams and clubs', 'Your links to players', 'Your own replies as staff, and notifications to your phone'];

/** What deleting an account does, for anyone to read, and the button itself for someone signed in. */
export default function DeleteAccount() {
  const { user, signOut } = useAuth();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const matches = typed.trim().toLowerCase() === (user?.email ?? '').toLowerCase();

  const remove = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await callApi('/api/public/account', undefined, 'DELETE');
    } catch {
      setProblem("Your account wasn't deleted. Check your connection and try again.");
      setBusy(false);
      return;
    }
    setDone(true);
    // The account has gone, so what this browser still holds about it goes too.
    await signOut().catch(() => undefined);
  };

  return (
    <main className="safe-area-root h-[100dvh] overflow-y-auto bg-background px-6 py-12 text-foreground">
      <div className="mx-auto max-w-xl space-y-8 pb-16">
        {done ? (
          <div role="status" className="space-y-4">
            <h1 className="text-3xl font-bold tracking-tight">Your account is deleted</h1>
            <p className="text-muted-foreground">You've been signed out. Anything your club keeps no longer names you.</p>
            <Button asChild variant="outline" className="min-h-11"><a href="/">Go to the front page</a></Button>
          </div>
        ) : (
          <>
            <h1 className="text-3xl font-bold tracking-tight">Delete your account</h1>
            <section>
              <h2 className="text-xl font-semibold">What goes</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">{goes.map((line) => <li key={line}>{line}</li>)}</ul>
            </section>
            <section>
              <h2 className="text-xl font-semibold">What stays with the club</h2>
              <p className="mt-3 text-muted-foreground">Players, events, match records and the replies saved for a player. They no longer name you. To have a player's record removed, ask the staff of their team.</p>
            </section>
            {user ? (
              <form className="space-y-4 rounded-xl bg-card p-5" onSubmit={(event) => { event.preventDefault(); if (matches && !busy) void remove(); }}>
                <p>You're signed in as <strong className="font-semibold">{user.email}</strong>. Deleting this account can't be undone.</p>
                <div>
                  <label htmlFor="confirm-email" className="mb-1 block text-sm font-medium">Type your email to confirm</label>
                  <Input id="confirm-email" type="email" autoComplete="off" autoCapitalize="none" className="h-11 text-base" value={typed} onChange={(event) => setTyped(event.target.value)} />
                </div>
                {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" variant="destructive" className="min-h-11" disabled={!matches || busy}>{busy ? 'Deleting…' : 'Delete my account'}</Button>
                  <Button asChild variant="outline" className="min-h-11"><Link to="/dashboard">Keep it</Link></Button>
                </div>
              </form>
            ) : (
              <section className="space-y-3">
                <h2 className="text-xl font-semibold">How to do it</h2>
                <p className="text-muted-foreground">Sign in, then come back to this page. In the phone app, open Me, then Delete account.</p>
                <Button asChild className="min-h-11"><Link to="/auth">Sign in</Link></Button>
              </section>
            )}
            <p className="text-sm text-muted-foreground">The <Link to="/privacy" className="underline underline-offset-4">privacy policy</Link> says what Origin Sports holds.</p>
          </>
        )}
      </div>
    </main>
  );
}
