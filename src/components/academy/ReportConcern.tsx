import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { problemText } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { reportConcern, type ConcernAlert } from '@/services/academyService';
import { Choice, Field } from './parts';

/**
 * Sends a concern to the academy's wellbeing officer. It stays on screen until it is certain the report was received,
 * and says plainly when the officer could not be emailed, so nobody walks away believing something that isn't so.
 */
export function ReportConcern({ academyId, players, about }: { academyId: string; players?: { id: string; name: string; team_id: string }[]; about?: { id: string; label: string } }) {
  const [player, setPlayer] = useState(about?.id ?? '');
  const [who, setWho] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState<ConcernAlert | null>(null);

  const send = async () => {
    setBusy(true);
    setProblem(null);
    try {
      setSent(await reportConcern(academyId, player || null, who, body));
      setBody('');
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="space-y-3">
        <p className="font-semibold">Your concern is with the wellbeing officer.</p>
        {sent === 'not_sent' ? <p className="text-warning">It is saved, but the email alert didn't go. Please tell the officer in person or by phone that it's waiting.</p> : <p className="text-sm text-muted-foreground">They have been emailed that it's waiting. The email has no details in it.</p>}
        <Button variant="outline" className="min-h-11" onClick={() => setSent(null)}>Report something else</Button>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-destructive/15 p-3 text-sm"><strong className="font-semibold">If a child is in immediate danger, call 999 first.</strong> Report it here afterwards.</p>
      {about ? <p className="text-sm">About {about.label}</p> : (
        <>
          {players?.length ? <Field id="c-player" label="Which player?"><Choice id="c-player" value={player} onChange={setPlayer} placeholder="Not about one player" options={players.map((entry) => ({ value: entry.id, label: shownName(entry) }))} /></Field> : null}
          {player ? null : <Field id="c-about" label="Who or what is it about?"><Input id="c-about" className="h-11 text-base" maxLength={200} value={who} onChange={(event) => setWho(event.target.value)} /></Field>}
        </>
      )}
      <Field id="c-body" label="What did you see or hear?" hint="Use their own words where you can. Stick to what happened and when.">
        <Textarea id="c-body" rows={5} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} />
      </Field>
      {problem ? <p role="alert" className="text-sm font-medium text-destructive">Not sent. {problem}</p> : null}
      <Button className="min-h-11" disabled={busy || !body.trim()} onClick={() => void send()}>{busy ? 'Sending…' : 'Send to the wellbeing officer'}</Button>
      <p className="text-xs text-muted-foreground">Only the academy's wellbeing officers can read this, and you can't read it back afterwards. If it concerns the officer, don't use this form: contact the safeguarding team at your national football association, the NSPCC on 0808 800 5000, or the police on 101. Sending this doesn't report it to the police or the council.</p>
    </div>
  );
}
