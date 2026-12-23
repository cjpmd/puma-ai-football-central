import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checkinQuestions, momentLabel, painWord, stepName, talkTo, talkToLabel, type CheckinKey, type FamilyCare as Care, type Recovery, type TalkTo } from '@/lib/academy/care';
import { dayText, localDay } from '@/lib/academy/rules';
import { agreeToCheckins, loadFamilyCare, logRecoveryDay, saveCheckin } from '@/services/academyCareService';
import { cn } from '@/lib/utils';
import { Choice, Field, Panel, useSave } from './parts';

const pick = (chosen: boolean) => cn('min-h-11 rounded-lg px-3 text-sm font-medium', chosen ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground');

function RecoveryView({ recovery, refresh }: { recovery: Recovery; refresh: string[] }) {
  const { save, saving } = useSave();
  const today = localDay();
  const logged = recovery.days.find((day) => day.day === today);
  const [done, setDone] = useState(logged?.done ?? null);
  const [pain, setPain] = useState(logged?.pain ?? null);
  const [note, setNote] = useState(logged?.note ?? '');
  return (
    <Panel title="Getting back to playing">
      <p className="font-medium">{stepName(recovery.step, recovery.concussion)}</p>
      <ol aria-hidden="true" className="mt-2 grid grid-cols-6 gap-1">{[0, 1, 2, 3, 4, 5].map((step) => <li key={step} className={`h-2 rounded-full ${step <= recovery.step ? 'bg-primary' : 'bg-secondary'}`} />)}</ol>
      <p className="mt-3 whitespace-pre-line">{recovery.summary}</p>
      {recovery.aim ? <p className="mt-2 text-sm"><span className="text-muted-foreground">Working towards: </span>{recovery.aim}</p> : null}
      {recovery.nextOn ? <p className="mt-2 text-sm"><span className="text-muted-foreground">Next appointment: </span>{[dayText(recovery.nextOn), recovery.nextTime, recovery.nextPlace].filter(Boolean).join(', ')}</p> : null}
      {recovery.contactName || recovery.contactPhone ? <p className="mt-2 text-sm"><span className="text-muted-foreground">Questions? </span>{recovery.contactName} {recovery.contactPhone ? <a className="underline underline-offset-4" href={`tel:${recovery.contactPhone.replace(/[^\d+]/g, '')}`}>{recovery.contactPhone}</a> : null}</p> : null}
      {recovery.concussion ? <p className="mt-3 rounded-lg bg-secondary p-3 text-sm">Call 999 for a headache that keeps getting worse, being sick again and again, a fit, unusual sleepiness, confusion, or weakness in an arm or leg. If symptoms come back, stop and tell the physio.</p> : null}
      {recovery.exercises.length ? (
        <ul className="mt-4 divide-y divide-border">
          {recovery.exercises.map((entry) => <li key={entry.id} className="py-3"><span className="font-medium">{entry.name}</span>{entry.how ? <span className="block whitespace-pre-line text-sm text-muted-foreground">{entry.how}</span> : null}{entry.link ? <a className="text-sm underline underline-offset-4" href={entry.link} target="_blank" rel="noreferrer">Watch how</a> : null}</li>)}
        </ul>
      ) : null}
      <fieldset className="mt-4 space-y-4 border-t border-border pt-4">
        <legend className="sr-only">Today</legend>
        <div><p className="mb-2 text-sm font-medium">Did you do today's exercises?</p><div className="flex flex-wrap gap-2">{([['all', 'All of them'], ['some', 'Some'], ['none', 'Not today']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={done === value} className={pick(done === value)} onClick={() => setDone(value)}>{label}</button>)}</div></div>
        <div><p className="mb-2 text-sm font-medium">How much does it hurt, from 0 to 10?{pain === null ? '' : ` ${painWord(pain)}.`}</p><div className="flex flex-wrap gap-1">{[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => <button key={value} type="button" aria-label={`Pain ${value}`} aria-pressed={pain === value} className={cn(pick(pain === value), 'min-w-11')} onClick={() => setPain(value)}>{value}</button>)}</div></div>
        <Field id={`rn-${recovery.injuryId}`} label="Anything the physio should know?"><Input id={`rn-${recovery.injuryId}`} className="h-11 text-base" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        <Button className="min-h-11" disabled={saving || done === null || pain === null} onClick={() => done && pain !== null && void save(() => logRecoveryDay(recovery.injuryId, today, done, pain, note), 'Saved for the physio', refresh)}>{logged ? 'Update today' : 'Save today'}</Button>
        <p className="text-xs text-muted-foreground">The physio reads this when they next open Origin. If it suddenly gets much worse, call them, or NHS 111.</p>
      </fieldset>
    </Panel>
  );
}

function CheckinView({ playerId, checkin, refresh }: { playerId: string; checkin: NonNullable<Care['checkin']>; refresh: string[] }) {
  const { save, saving } = useSave();
  const today = localDay();
  const latest = checkin.latest?.day === today ? checkin.latest : null;
  const [answers, setAnswers] = useState<Partial<Record<CheckinKey, number>>>(latest ? { sleep: latest.sleep, energy: latest.energy, body: latest.body, mood: latest.mood } : {});
  const [talk, setTalk] = useState<TalkTo | ''>(latest?.talkTo ?? '');
  const [stopping, setStopping] = useState(false);
  if (!checkin.agreed) {
    return (
      <Panel title="Daily check-in">
        <p className="text-sm">Four quick questions about sleep, energy, soreness and mood. The academy's physio reads the answers. A coach or the wellbeing officer sees only a request to talk to them. Everything is deleted after 28 days.</p>
        {checkin.mayAgree ? <Button className="mt-4 min-h-11" disabled={saving} onClick={() => void save(() => agreeToCheckins(playerId, true), 'Check-ins are on', refresh)}>I agree, switch it on</Button> : <p className="mt-3 text-sm text-muted-foreground">A parent or guardian needs to switch this on.</p>}
      </Panel>
    );
  }
  const { sleep, energy, body, mood } = answers;
  const ready = sleep !== undefined && energy !== undefined && body !== undefined && mood !== undefined;
  return (
    <Panel title={latest ? "Today's check-in" : 'How are you today?'}>
      <div className="space-y-5">
        {checkinQuestions.map((question) => (
          <div key={question.key} role="group" aria-label={question.ask}>
            <p className="mb-2 text-sm font-medium">{question.ask}</p>
            <div className="grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" aria-label={`${value} of 5${value === 1 ? `, ${question.low}` : value === 5 ? `, ${question.high}` : ''}`} aria-pressed={answers[question.key] === value} className={pick(answers[question.key] === value)} onClick={() => setAnswers((now) => ({ ...now, [question.key]: value }))}>{value}</button>)}</div>
            <p className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{question.low}</span><span>{question.high}</span></p>
          </div>
        ))}
        <Field id="talk" label="Would you like a word with someone?"><Choice id="talk" value={talk} onChange={(value) => setTalk(value as TalkTo | '')} placeholder="No thanks" options={talkTo.map((value) => ({ value, label: talkToLabel[value] }))} /></Field>
        {latest?.talkTo && latest.seenBy ? <p className="text-sm">{latest.seenBy} has seen that you'd like to talk.</p> : null}
        <Button className="min-h-11 w-full" disabled={saving || !ready} onClick={() => ready && void save(() => saveCheckin(playerId, today, { sleep, energy, body, mood }, talk || null), 'Thanks. Saved', refresh)}>{latest ? 'Update' : 'Save'}</Button>
        <p className="text-xs text-muted-foreground">Nobody is alerted straight away. If you need help now, tell an adult you trust, call Childline free on 0800 1111, or call 999 in an emergency.</p>
        {checkin.mayAgree ? <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} onClick={() => (stopping ? void save(() => agreeToCheckins(playerId, false), 'Check-ins are off and past answers deleted', refresh) : setStopping(true))}>{stopping ? 'Yes, stop and delete past answers' : 'Stop check-ins'}</Button> : null}
      </div>
    </Panel>
  );
}

/** Recovery, check-ins, clips and food on a family's academy plan. Draws nothing until there is something to show. */
export function FamilyCare({ playerId, goals }: { playerId: string; goals: { id: string; title: string }[] }) {
  const refresh = ['family-care', playerId];
  const read = useQuery({ queryKey: refresh, queryFn: () => loadFamilyCare(playerId) });
  const [guide, setGuide] = useState<string | null>(null);
  if (read.error && !read.data) return <Panel title="Recovery, check-ins and food"><p className="text-sm">These couldn't be loaded.</p><Button variant="outline" className="mt-3 min-h-11" onClick={() => void read.refetch()}>Try again</Button></Panel>;
  const care = read.data;
  if (!care) return null;
  return (
    <>
      {care.recovery.map((recovery) => <RecoveryView key={recovery.injuryId} recovery={recovery} refresh={refresh} />)}
      {care.checkin ? <CheckinView key={String(care.checkin.agreed)} playerId={playerId} checkin={care.checkin} refresh={refresh} /> : null}
      {care.clips.length ? <Panel title="Clips to watch"><ul className="divide-y divide-border">{care.clips.map((clip) => <li key={clip.id} className="py-3"><a className="font-medium underline underline-offset-4" href={clip.url} target="_blank" rel="noreferrer">{clip.title}</a><span className="block text-sm text-muted-foreground">{goals.find((goal) => goal.id === clip.goalId)?.title}</span></li>)}</ul></Panel> : null}
      {care.food.length ? (
        <Panel title="Food">
          <ul className="divide-y divide-border">
            {care.food.map((entry) => (
              <li key={entry.id} className="py-2">
                <button type="button" aria-expanded={guide === entry.id} className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-medium" onClick={() => setGuide(guide === entry.id ? null : entry.id)}><span>{entry.title}</span><span className="text-sm font-normal text-muted-foreground">{momentLabel[entry.moment]}</span></button>
                {guide === entry.id ? <div className="pb-2"><p className="whitespace-pre-line">{entry.body}</p><p className="mt-2 text-xs text-muted-foreground">Approved by {entry.approvedBy}, {entry.qualification}. General advice: follow your own doctor or dietitian first.</p></div> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}
