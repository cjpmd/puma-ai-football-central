import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { coachLogKinds, coachLogLabel, type CoachLogKind } from '@/lib/academy/growing';
import { dayText, localDay, roleLabel, seasonOf } from '@/lib/academy/rules';
import { addCoachLog, loadCoachWork, loadStaff, removeCoachLog, saveCoachPlan, type CoachLog, type CoachPlan, type StaffMember } from '@/services/academyGrowingService';

type Season = ReturnType<typeof seasonOf>;
const own = coachLogKinds.filter((kind) => kind !== 'observed');

function PlanSheet({ academyId, person, season, plan, mine, onClose }: { academyId: string; person: StaffMember; season: Season; plan: CoachPlan | undefined; mine: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const [workingOn, setWorkingOn] = useState(plan?.working_on ?? '');
  const [support, setSupport] = useState(plan?.support ?? '');
  const [reviewOn, setReviewOn] = useState(plan?.review_on ?? '');
  return (
    <Sheet title={`${mine ? 'Your' : `${person.person_name}'s`} plan, ${season.label}`} detail="Between the coach and the head of academy." onClose={onClose}>
      <Field id="p-work" label="Working on" hint="Two or three things at most"><Textarea id="p-work" rows={4} maxLength={2000} value={workingOn} onChange={(event) => setWorkingOn(event.target.value)} /></Field>
      <Field id="p-support" label="Support needed"><Textarea id="p-support" rows={2} maxLength={1000} value={support} onChange={(event) => setSupport(event.target.value)} /></Field>
      <Field id="p-review" label="Talk about it again on"><Input id="p-review" type="date" className="h-11 text-base" value={reviewOn} onChange={(event) => setReviewOn(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !workingOn.trim()} onClick={() => void save(() => saveCoachPlan(academyId, person.user_id, season.label, { workingOn, support, reviewOn }), 'Plan saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

function LogSheet({ academyId, person, mine, onClose }: { academyId: string; person: StaffMember; mine: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const [kind, setKind] = useState<CoachLogKind>(mine ? 'reflection' : 'observed');
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(localDay());
  const [hours, setHours] = useState('');
  const [learned, setLearned] = useState('');
  const length = hours ? Number(hours) : null;
  return (
    <Sheet title={mine ? 'Add to your log' : `Observing ${person.person_name}`} detail={mine ? 'You and the head of academy can read this.' : `${person.person_name} can read this. Write what you saw and agree what to try next.`} onClose={onClose}>
      {mine ? <Field id="l-kind" label="What was it?"><Choice id="l-kind" value={kind} onChange={(value) => setKind(value as CoachLogKind)} options={own.map((value) => ({ value, label: coachLogLabel[value] }))} /></Field> : null}
      <Field id="l-title" label={mine ? 'Title' : 'Which session?'}><Input id="l-title" className="h-11 text-base" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="l-day" label="Day"><Input id="l-day" type="date" max={localDay()} className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        <Field id="l-hours" label="Hours"><Input id="l-hours" type="number" inputMode="decimal" step="0.5" min={0} max={100} className="h-11 text-base" value={hours} onChange={(event) => setHours(event.target.value)} /></Field>
      </div>
      <Field id="l-learned" label={mine ? 'What did you learn?' : 'What you saw, and what to try next'}><Textarea id="l-learned" rows={4} maxLength={2000} value={learned} onChange={(event) => setLearned(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !title.trim() || !day || (length !== null && !(length > 0 && length <= 100))} onClick={() => void save(() => addCoachLog({ academy_id: academyId, user_id: person.user_id, on_day: day, kind, title: title.trim(), hours: length, learned: learned.trim() || null }), 'Added').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Add'}</Button>
    </Sheet>
  );
}

function Person({ academyId, person, season, plan, log, mine, me }: { academyId: string; person: StaffMember; season: Season; plan: CoachPlan | undefined; log: CoachLog[]; mine: boolean; me: string }) {
  const { save, saving } = useSave();
  const [open, setOpen] = useState<'plan' | 'log' | null>(null);
  const hours = log.reduce((sum, row) => sum + Number(row.hours ?? 0), 0);
  return (
    <Panel title={mine ? 'Your plan' : person.person_name} action={<div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" className="min-h-11" onClick={() => setOpen('plan')}>{plan ? 'Change the plan' : 'Write a plan'}</Button><Button size="sm" className="min-h-11" onClick={() => setOpen('log')}>{mine ? 'Add to your log' : 'Write up an observation'}</Button></div>}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="text-sm">
          {plan ? <><p className="whitespace-pre-line text-base">{plan.working_on}</p>{plan.support ? <p className="mt-2"><span className="text-muted-foreground">Support: </span>{plan.support}</p> : null}<p className="mt-2 text-muted-foreground">{plan.review_on ? `Talk again ${dayText(plan.review_on)}. ` : ''}Last changed by {plan.updated_by_name}, {dayText(plan.updated_at)}</p></> : <Empty>No plan for {season.label} yet.</Empty>}
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold">This season{hours ? `, ${hours} ${hours === 1 ? 'hour' : 'hours'}` : ''}</h3>
          {log.length === 0 ? <p className="py-2 text-sm text-muted-foreground">Nothing logged.</p> : (
            <ul className="divide-y divide-border">
              {log.map((row) => (
                <li key={row.id} className="py-3 text-sm">
                  <div className="flex items-start justify-between gap-3"><span><span className="font-semibold">{row.title}</span><span className="block text-muted-foreground">{[coachLogLabel[row.kind as CoachLogKind], dayText(row.on_day), row.hours ? `${row.hours} h` : null, row.kind === 'observed' ? `by ${row.added_by_name}` : null].filter(Boolean).join(', ')}</span></span>{row.added_by === me ? <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${row.title}`} onClick={() => void save(() => removeCoachLog(row.id), 'Removed')}>Remove</Button> : null}</div>
                  {row.learned ? <p className="mt-1 whitespace-pre-line">{row.learned}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {open === 'plan' ? <PlanSheet academyId={academyId} person={person} season={season} plan={plan} mine={mine} onClose={() => setOpen(null)} /> : null}
      {open === 'log' ? <LogSheet academyId={academyId} person={person} mine={mine} onClose={() => setOpen(null)} /> : null}
    </Panel>
  );
}

function CoachesBody({ academy, access }: AcademyContext) {
  const { user } = useAuth();
  const me = user?.id ?? '';
  const season = seasonOf(localDay());
  const [chosen, setChosen] = useState<string | null>(null);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'coaches', season.label],
    queryFn: async () => {
      const [staff, work] = await Promise.all([loadStaff(academy.id), loadCoachWork(academy.id, season)]);
      return { staff, ...work };
    },
  });
  return (
    <Loaded read={read}>
      {({ staff, plans, log }) => {
        const part = (person: StaffMember) => ({ academyId: academy.id, person, season, plan: plans.find((row) => row.user_id === person.user_id), log: log.filter((row) => row.user_id === person.user_id), me });
        const myself = staff.find((person) => person.user_id === me);
        const others = access.leads ? staff.filter((person) => person.coaches && person.user_id !== me) : [];
        const open = others.find((person) => person.user_id === chosen);
        return (
          <>
            <PageTitle title="Coaches" detail={access.leads ? 'What each coach is working on, and how you help. Only the coach and academy leaders see it.' : 'What you are working on. Only you and the academy leaders see it.'} />
            {access.leads ? (
              <Panel title="Every coach">
                {others.length === 0 ? <Empty>No coaches yet. Add them in Settings.</Empty> : (
                  <ul className="divide-y divide-border">
                    {others.map((person) => {
                      const { plan, log: theirs } = part(person);
                      const seen = theirs.filter((row) => row.kind === 'observed');
                      return (
                        <li key={person.user_id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                          <span className="min-w-0 flex-1 basis-48"><span className="font-semibold">{person.person_name}</span><span className="block text-muted-foreground">{person.roles.map((role) => roleLabel[role] ?? role).join(', ')}</span></span>
                          {plan ? <Tag tone="good">Has a plan</Tag> : <Tag tone="warn">No plan yet</Tag>}
                          <Tag>{seen.length ? `Observed ${dayText(seen[0]!.on_day)}` : 'Not observed this season'}</Tag>
                          <Button variant="outline" size="sm" className="min-h-11" aria-expanded={chosen === person.user_id} aria-label={`Open ${person.person_name}`} onClick={() => setChosen(chosen === person.user_id ? null : person.user_id)}>{chosen === person.user_id ? 'Close' : 'Open'}</Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Panel>
            ) : null}
            {open ? <Person key={open.user_id} {...part(open)} mine={false} /> : null}
            {myself ? <Person {...part(myself)} mine /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Coaches() {
  return <AcademyShell area="coaches">{(context) => <CoachesBody {...context} />}</AcademyShell>;
}
