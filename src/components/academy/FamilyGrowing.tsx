import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { clipLink, clipTime, familyKinds, helpedLabel, helpedWords, hoursText, kindLabel, lowerIsBetter, milestoneLabel, mindSkill, weekTo, type FamilyGrowing as Growing, type FamilyKind } from '@/lib/academy/growing';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { cn } from '@/lib/utils';
import { answerClip, loadFamilyGrowing, logMindTry, removeExam, removePractice, saveExam, savePractice } from '@/services/academyGrowingService';
import { Choice, Field, Panel, useSave } from './parts';

function Practice({ playerId, rows, refresh }: { playerId: string; rows: NonNullable<Growing['practice']>; refresh: string[] }) {
  const { save, saving } = useSave();
  const today = localDay();
  const [kind, setKind] = useState<FamilyKind>('home');
  const [minutes, setMinutes] = useState('30');
  const [day, setDay] = useState(today);
  const [what, setWhat] = useState('');
  const week = weekTo(rows, today);
  const length = Number(minutes);
  return (
    <Panel title="Time on the ball">
      <p className="text-lg font-semibold">{week.days ? `${hoursText(week.football)} on ${week.days} ${week.days === 1 ? 'day' : 'days'} in the last week` : 'Nothing logged in the last week'}</p>
      <p className="mt-1 text-sm text-muted-foreground">Coaches add club training and matches come from the team sheet. Add everything else here. Days off count too: rest is part of getting better.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field id="pr-kind" label="Where"><Choice id="pr-kind" value={kind} onChange={(value) => setKind(value as FamilyKind)} options={familyKinds.map((value) => ({ value, label: kindLabel[value] }))} /></Field>
        <Field id="pr-min" label="Minutes"><Input id="pr-min" type="number" inputMode="numeric" min={1} max={300} className="h-11 text-base" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></Field>
        <Field id="pr-day" label="Day"><Input id="pr-day" type="date" min={addDays(today, -14)} max={today} className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        <Field id="pr-what" label="Doing what?"><Input id="pr-what" className="h-11 text-base" maxLength={120} value={what} onChange={(event) => setWhat(event.target.value)} /></Field>
      </div>
      <Button className="mt-3 min-h-11" disabled={saving || !day || !(Number.isInteger(length) && length >= 1 && length <= 300)} onClick={() => void save(() => savePractice(playerId, day, kind, length, what), 'Practice added', refresh).then((ok) => ok && setWhat(''))}>Add practice</Button>
      {rows.length ? (
        <ul className="mt-4 divide-y divide-border">
          {rows.slice(0, 10).map((row) => (
            <li key={row.id} className="flex min-h-11 items-center justify-between gap-3 py-1 text-sm"><span>{dayText(row.day)}, {row.kind === 'match' ? `match${row.what ? ` v ${row.what}` : ''}` : `${kindLabel[row.kind].toLowerCase()}${row.what ? `, ${row.what}` : ''}`}</span><span className="flex items-center gap-2 tabular-nums">{hoursText(row.minutes)}{row.kind === 'club' || row.kind === 'match' ? null : <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${kindLabel[row.kind]} on ${dayText(row.day)}`} onClick={() => void save(() => removePractice(row.id), 'Removed', refresh)}>Remove</Button>}</span></li>
          ))}
        </ul>
      ) : null}
    </Panel>
  );
}

function Exams({ playerId, exams, refresh }: { playerId: string; exams: NonNullable<Growing['exams']>; refresh: string[] }) {
  const { save, saving } = useSave();
  const [what, setWhat] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const add = async () => {
    if (!(await save(() => saveExam(playerId, what, from, to), 'The coaches can see it', refresh))) return;
    setWhat('');
    setFrom('');
    setTo('');
  };
  return (
    <Panel title="Exams">
      <p className="text-sm text-muted-foreground">Tell the coaches when exams are, so they can ease training.</p>
      {exams.length ? <ul className="mt-3 divide-y divide-border">{exams.map((exam) => <li key={exam.id} className="flex min-h-11 items-center justify-between gap-3 py-1 text-sm"><span>{exam.what}, {dayText(exam.from)}{exam.to === exam.from ? '' : ` to ${dayText(exam.to)}`}</span><Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${exam.what}`} onClick={() => void save(() => removeExam(exam.id), 'Removed', refresh)}>Remove</Button></li>)}</ul> : null}
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end">
        <Field id="ex-what" label="What"><Input id="ex-what" className="h-11 text-base" maxLength={120} value={what} onChange={(event) => setWhat(event.target.value)} /></Field>
        <Field id="ex-from" label="First day"><Input id="ex-from" type="date" className="h-11 text-base" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
        <Field id="ex-to" label="Last day"><Input id="ex-to" type="date" min={from} className="h-11 text-base" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
        <Button variant="outline" className="min-h-11" disabled={saving || !what.trim() || !from || !to || to < from} onClick={() => void add()}>Add</Button>
      </div>
    </Panel>
  );
}

function ClipQuestion({ clip, refresh }: { clip: Growing['clips'][number]; refresh: string[] }) {
  const { save, saving } = useSave();
  const [answer, setAnswer] = useState(clip.answer ?? '');
  return (
    <li className="space-y-3 py-4">
      <p><a className="font-medium underline underline-offset-4" href={clipLink(clip.url, clip.startsAt)} target="_blank" rel="noreferrer">{clip.title}</a>{clip.startsAt ? <span className="text-sm text-muted-foreground">, from {clipTime(clip.startsAt)}</span> : null}</p>
      <Field id={`cq-${clip.id}`} label={clip.question}><Textarea id={`cq-${clip.id}`} rows={2} maxLength={1000} value={answer} onChange={(event) => setAnswer(event.target.value)} /></Field>
      <Button variant="outline" className="min-h-11" disabled={saving || !answer.trim() || answer === clip.answer} onClick={() => void save(() => answerClip(clip.id, answer), 'Sent to the coach', refresh)}>{clip.answer ? 'Change my answer' : 'Send my answer'}</Button>
    </li>
  );
}

function Mind({ mind, refresh }: { mind: NonNullable<Growing['mind']>; refresh: string[] }) {
  const { save, saving } = useSave();
  const today = localDay();
  const now = mind.tries.find((row) => row.day === today)?.helped;
  return (
    <Panel title={`Mind skill: ${mindSkill[mind.skill].label.toLowerCase()}`}>
      <p className="whitespace-pre-line">{mind.practice}</p>
      <p className="mb-2 mt-4 text-sm font-medium">Tried it today? Did it help?</p>
      <div className="flex flex-wrap gap-2">{helpedWords.map((value) => <button key={value} type="button" aria-pressed={now === value} disabled={saving} className={cn('min-h-11 rounded-lg px-4 text-sm font-medium', now === value ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground')} onClick={() => void save(() => logMindTry(mind.id, today, value), 'Saved', refresh)}>{helpedLabel[value]}</button>)}</div>
      <p className="mt-3 text-xs text-muted-foreground">The coaches and the sport psychologist can see your answer. If something is worrying you, talk to an adult you trust, or call Childline free on 0800 1111.</p>
    </Panel>
  );
}

/** Practice, exams, clip questions, mind skills, tests and steps on a family's academy plan. Draws only what there is. */
export function FamilyGrowing({ playerId }: { playerId: string }) {
  const refresh = ['family-care', 'growing', playerId];
  const read = useQuery({ queryKey: refresh, queryFn: () => loadFamilyGrowing(playerId) });
  if (read.error && !read.data) return <Panel title="Practice, exams and progress"><p className="text-sm">These couldn't be loaded.</p><Button variant="outline" className="mt-3 min-h-11" onClick={() => void read.refetch()}>Try again</Button></Panel>;
  const data = read.data;
  if (!data) return null;
  const tests = [...new Set(data.tests.map((row) => row.test))].map((test) => ({ test, rows: data.tests.filter((row) => row.test === test) }));
  return (
    <>
      {data.groups.length ? <Panel title="Extra sessions"><ul className="divide-y divide-border">{data.groups.map((group) => <li key={group.id} className="py-3"><span className="font-medium">{group.title}</span><span className="block text-sm text-muted-foreground">{[dayText(group.day), group.time, group.place].filter(Boolean).join(', ')}</span></li>)}</ul></Panel> : null}
      {data.clips.length ? <Panel title="Your coach has a question"><ul className="divide-y divide-border">{data.clips.map((clip) => <ClipQuestion key={clip.id} clip={clip} refresh={refresh} />)}</ul></Panel> : null}
      {data.practice ? <Practice playerId={playerId} rows={data.practice} refresh={refresh} /> : null}
      {data.mind ? <Mind mind={data.mind} refresh={refresh} /> : null}
      {data.exams ? <Exams playerId={playerId} exams={data.exams} refresh={refresh} /> : null}
      {tests.length ? (
        <Panel title="Fitness tests">
          <ul className="divide-y divide-border">
            {tests.map(({ test, rows }) => {
              const last = rows.at(-1)!;
              const first = rows[0]!;
              const change = Math.round((last.value - first.value) * 100) / 100;
              return <li key={test} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3"><span className="font-medium">{test}</span><span className="tabular-nums">{last.value} {last.unit}<span className="text-sm text-muted-foreground">, {dayText(last.day)}{change !== 0 && change < 0 === lowerIsBetter(test) ? `, ${Math.abs(change)} ${last.unit ?? ''} better than ${dayText(first.day, true)}` : ''}</span></span></li>;
            })}
          </ul>
        </Panel>
      ) : null}
      {data.milestones.length ? <Panel title="Steps"><ul className="divide-y divide-border">{data.milestones.map((step) => <li key={step.id} className="py-3"><span className="font-medium">{milestoneLabel[step.kind]}</span><span className="block text-sm text-muted-foreground">{[dayText(step.day, true), step.detail, step.until ? `until ${dayText(step.until, true)}` : null].filter(Boolean).join(', ')}</span></li>)}</ul></Panel> : null}
      {data.workshops.length ? <Panel title="Workshops"><ul className="divide-y divide-border">{data.workshops.map((shop) => <li key={shop.id} className="flex justify-between gap-4 py-3"><span>{shop.title}</span><span className="text-sm text-muted-foreground">{dayText(shop.day)}</span></li>)}</ul></Panel> : null}
    </>
  );
}
