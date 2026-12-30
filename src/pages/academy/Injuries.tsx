import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { InjurySheet } from '@/components/academy/InjurySheet';
import { Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { availabilityLabel, concussionDates, painUp, painWord, REPEAT_DAYS, repeatText, samePlaceBefore, stageOf, stepName } from '@/lib/academy/care';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { addExercise, endExercise, loadRecovery, saveRecoveryPlan, setLookAgain, setSymptomFree, type RecoveryDay, type RecoveryExercise, type RecoveryPlan } from '@/services/academyCareService';
import { loadInjuries, loadPastInjuries, loadPlayers, moveInjury, type AcademyPlayer, type Injury } from '@/services/academyService';

function PlanSheet({ injury, plan, name, onClose }: { injury: Injury; plan: RecoveryPlan | undefined; name: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const [form, setForm] = useState({ summary: plan?.summary ?? '', aim: plan?.aim ?? '', nextOn: plan?.next_on ?? '', nextTime: plan?.next_time?.slice(0, 5) ?? '', nextPlace: plan?.next_place ?? '', contactName: plan?.contact_name ?? '', contactPhone: plan?.contact_phone ?? '' });
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }));
  const keep = async (share: boolean) => {
    const ok = await save(
      () => saveRecoveryPlan(!plan, {
        injury_id: injury.id, summary: form.summary.trim(), aim: form.aim.trim() || null, next_on: form.nextOn || null, next_time: form.nextOn && form.nextTime ? form.nextTime : null,
        next_place: form.nextPlace.trim() || null, contact_name: form.contactName.trim() || null, contact_phone: form.contactPhone.trim() || null, shared_at: plan?.shared_at ?? (share ? new Date().toISOString() : null),
      }),
      share && !plan?.shared_at ? 'Plan shared with the family' : 'Plan saved',
    );
    if (ok) onClose();
  };
  return (
    <Sheet title={`Recovery plan for ${name}`} detail="Written for the player and their family. Coaches don't see it." onClose={onClose}>
      <Field id="r-summary" label="What's wrong and what happens next" hint="Use words they'd use at home."><Textarea id="r-summary" rows={5} maxLength={2000} value={form.summary} onChange={(event) => set({ summary: event.target.value })} /></Field>
      <Field id="r-aim" label="Working towards" hint="For example: jogging without pain"><Input id="r-aim" className="h-11 text-base" maxLength={300} value={form.aim} onChange={(event) => set({ aim: event.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="r-next" label="Next appointment"><Input id="r-next" type="date" className="h-11 text-base" value={form.nextOn} onChange={(event) => set({ nextOn: event.target.value })} /></Field>
        <Field id="r-time" label="Time"><Input id="r-time" type="time" className="h-11 text-base" value={form.nextTime} onChange={(event) => set({ nextTime: event.target.value })} /></Field>
      </div>
      <Field id="r-place" label="Where"><Input id="r-place" className="h-11 text-base" maxLength={200} value={form.nextPlace} onChange={(event) => set({ nextPlace: event.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="r-contact" label="Who to ask"><Input id="r-contact" className="h-11 text-base" maxLength={120} value={form.contactName} onChange={(event) => set({ contactName: event.target.value })} /></Field>
        <Field id="r-phone" label="Phone"><Input id="r-phone" type="tel" className="h-11 text-base" maxLength={40} value={form.contactPhone} onChange={(event) => set({ contactPhone: event.target.value })} /></Field>
      </div>
      {plan?.shared_at ? (
        <Button className="min-h-11 w-full" disabled={saving || !form.summary.trim()} onClick={() => void keep(false)}>{saving ? 'Saving…' : 'Save. The family sees it straight away'}</Button>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="outline" className="min-h-11" disabled={saving || !form.summary.trim()} onClick={() => void keep(false)}>Save as a draft</Button>
          <Button className="min-h-11" disabled={saving || !form.summary.trim()} onClick={() => void keep(true)}>Share with the family</Button>
        </div>
      )}
    </Sheet>
  );
}

function ExerciseSheet({ injuryId, onClose }: { injuryId: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const [name, setName] = useState('');
  const [how, setHow] = useState('');
  const [link, setLink] = useState('');
  const badLink = link.trim() !== '' && !link.trim().startsWith('https://');
  return (
    <Sheet title="Add an exercise" onClose={onClose}>
      <Field id="e-name" label="Exercise"><Input id="e-name" className="h-11 text-base" maxLength={160} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field id="e-how" label="How much, and what to watch for"><Textarea id="e-how" rows={3} maxLength={1000} value={how} onChange={(event) => setHow(event.target.value)} /></Field>
      <Field id="e-link" label="Link to a video" hint={badLink ? 'The link needs to start with https://' : 'Leave empty if there is none.'}><Input id="e-link" type="url" className="h-11 text-base" maxLength={500} value={link} onChange={(event) => setLink(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !name.trim() || badLink} onClick={() => void save(() => addExercise(injuryId, name, how, link), 'Exercise added').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Add'}</Button>
    </Sheet>
  );
}

const repeatOf = (injury: Injury, past: Injury[]) => {
  const before = samePlaceBefore(injury, past);
  return before ? repeatText(before) : null;
};
const doneWord = { all: 'did all of it', some: 'did some of it', none: "didn't do it" } as const;

function InjuryCard({ injury, player, plan, exercises, days, plansOn, headSees, repeat }: { injury: Injury; player: AcademyPlayer | undefined; plan: RecoveryPlan | undefined; exercises: RecoveryExercise[]; days: RecoveryDay[]; plansOn: boolean; headSees: boolean; repeat: string | null }) {
  const { save, saving } = useSave();
  const [sheet, setSheet] = useState<'plan' | 'exercise' | null>(null);
  const [clear, setClear] = useState(injury.symptom_free_since ?? '');
  const [again, setAgain] = useState(injury.look_again_on ?? '');
  const name = shownName(player);
  const concussion = injury.injury_type === 'Concussion';
  const dates = concussionDates(injury.injury_date, injury.symptom_free_since);
  const today = localDay();
  const trainingWaits = concussion && injury.rtp_phase === 4 && (!dates.fullTraining || dates.fullTraining > today);
  const matchWaits = concussion && injury.rtp_phase === 5 && (!dates.match || dates.match > today);
  return (
    <Panel title={name} action={<Tag tone={painUp(days) ? 'warn' : 'plain'}>{painUp(days) ? 'Pain is up' : stepName(injury.rtp_phase, concussion)}</Tag>}>
      <p className="text-sm text-muted-foreground">{injury.body_part}, {injury.injury_type.toLowerCase()}, {dayText(injury.injury_date)}</p>
      {repeat ? <p className="mt-2 rounded-lg bg-warning/15 p-3 text-sm">{repeat}</p> : null}
      {injury.notes ? <p className="mt-1 whitespace-pre-line text-sm">{injury.notes}</p> : null}

      <ol aria-label="Steps back to playing" className="mt-4 grid grid-cols-6 gap-1">
        {[0, 1, 2, 3, 4, 5].map((step) => <li key={step} aria-current={step === injury.rtp_phase ? 'step' : undefined} aria-label={stepName(step, concussion)} className={`h-2 rounded-full ${step <= injury.rtp_phase ? 'bg-primary' : 'bg-secondary'}`} />)}
      </ol>
      <p className="mt-2 text-sm">{stepName(injury.rtp_phase, concussion)}{injury.rtp_phase < 5 ? <span className="text-muted-foreground">. Next: {stepName(injury.rtp_phase + 1, concussion).toLowerCase()}</span> : null}</p>

      {concussion ? (
        <div className="mt-4 space-y-3 rounded-lg bg-secondary p-3 text-sm">
          <p>{dates.fullTraining && dates.match ? `Earliest full training ${dayText(dates.fullTraining)}. Earliest match ${dayText(dates.match)}.` : 'Full training and matches wait until you record the first day without symptoms.'} A doctor or physio decides, never the dates alone.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field id={`clear-${injury.id}`} label="First day with no symptoms at rest"><Input id={`clear-${injury.id}`} type="date" className="h-11 text-base" min={injury.injury_date} max={today} value={clear} onChange={(event) => setClear(event.target.value)} /></Field>
            <Button variant="outline" className="min-h-11" disabled={saving || !clear || clear === injury.symptom_free_since} onClick={() => void save(() => setSymptomFree(injury.id, clear), 'Saved')}>Save</Button>
            {injury.symptom_free_since ? <Button variant="ghost" className="min-h-11" disabled={saving} onClick={() => void save(() => setSymptomFree(injury.id, null), 'The count starts again').then((ok) => ok && setClear(''))}>Symptoms are back</Button> : null}
          </div>
        </div>
      ) : null}

      {headSees ? (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Field id={`again-${injury.id}`} label="When you look at it again" hint={`The head of academy sees this day and "${availabilityLabel[stageOf(injury.rtp_phase)]}". Nothing else.`}><Input id={`again-${injury.id}`} type="date" className="h-11 text-base" min={today} value={again} onChange={(event) => setAgain(event.target.value)} /></Field>
          <Button variant="outline" className="min-h-11" disabled={saving || again === (injury.look_again_on ?? '')} onClick={() => void save(() => setLookAgain(injury.id, again || null), 'Saved')}>Save</Button>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {injury.rtp_phase < 5 ? (
          <Button className="min-h-11" disabled={saving || trainingWaits} onClick={() => void save(() => moveInjury(injury.id, { rtp_phase: injury.rtp_phase + 1 }), `Now: ${stepName(injury.rtp_phase + 1, concussion).toLowerCase()}`)}>Move to the next step</Button>
        ) : (
          <Button className="min-h-11" disabled={saving || matchWaits} onClick={() => void save(() => moveInjury(injury.id, { resolved_at: new Date().toISOString() }), 'Back to playing')}>Back to playing</Button>
        )}
        {injury.rtp_phase > 0 ? <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => moveInjury(injury.id, { rtp_phase: injury.rtp_phase - 1 }), `Back to: ${stepName(injury.rtp_phase - 1, concussion).toLowerCase()}`)}>Go back a step</Button> : null}
        {plansOn ? <Button variant="outline" className="min-h-11" onClick={() => setSheet('plan')}>{plan ? 'Change the plan' : 'Write a plan for the family'}</Button> : null}
      </div>

      {plan ? (
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-sm font-semibold">{plan.shared_at ? `Shared with the family ${dayText(plan.shared_at)}` : 'Draft. The family can\'t see this yet.'}</p>
          <p className="mt-1 whitespace-pre-line text-sm">{plan.summary}</p>
          {plan.next_on ? <p className="mt-2 text-sm text-muted-foreground">Next appointment {dayText(plan.next_on)}{plan.next_time ? ` at ${plan.next_time.slice(0, 5)}` : ''}{plan.next_place ? `, ${plan.next_place}` : ''}</p> : null}
          <div className="mt-4 flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Exercises</h3><Button variant="outline" size="sm" className="min-h-11" onClick={() => setSheet('exercise')}>Add an exercise</Button></div>
          {exercises.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
            <ul className="divide-y divide-border">
              {exercises.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <span><span className="font-medium">{entry.name}</span>{entry.how ? <span className="block whitespace-pre-line text-muted-foreground">{entry.how}</span> : null}{entry.link ? <a className="underline underline-offset-4" href={entry.link} target="_blank" rel="noreferrer">Video</a> : null}</span>
                  <Button variant="ghost" size="sm" className="min-h-11 shrink-0" disabled={saving} aria-label={`Stop ${entry.name}`} onClick={() => void save(() => endExercise(entry.id), 'Exercise stopped')}>Stop</Button>
                </li>
              ))}
            </ul>
          )}
          {plan.shared_at ? (
            <>
              <h3 className="mt-4 text-sm font-semibold">What they've told you</h3>
              {days.length === 0 ? <p className="text-sm text-muted-foreground">Nothing logged yet.</p> : (
                <ul className="mt-1 space-y-1 text-sm">
                  {days.slice(0, 7).map((day) => <li key={day.day} className="grid grid-cols-[6.5rem_1fr] gap-2"><span className="text-muted-foreground">{dayText(day.day)}</span><span>{painWord(day.pain)} ({day.pain} of 10), {doneWord[day.done as keyof typeof doneWord]}{day.note ? `. ${day.note}` : ''}</span></li>)}
                </ul>
              )}
            </>
          ) : null}
        </div>
      ) : null}
      {sheet === 'plan' ? <PlanSheet injury={injury} plan={plan} name={name} onClose={() => setSheet(null)} /> : null}
      {sheet === 'exercise' ? <ExerciseSheet injuryId={injury.id} onClose={() => setSheet(null)} /> : null}
    </Panel>
  );
}

function InjuriesBody({ academy, access }: AcademyContext) {
  const [adding, setAdding] = useState(false);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'injury-plans', academy.recovery_enabled],
    queryFn: async () => {
      const players = await loadPlayers(academy.id);
      const injuries = await loadInjuries(players.map((player) => player.id));
      const earliest = injuries.reduce((day, entry) => (entry.injury_date < day ? entry.injury_date : day), localDay());
      const past = injuries.length ? await loadPastInjuries(injuries.map((entry) => entry.player_id), addDays(earliest, -REPEAT_DAYS - 1)) : [];
      return { players, injuries, past, recovery: await loadRecovery(academy.recovery_enabled ? injuries.map((entry) => entry.id) : []) };
    },
  });
  return (
    <Loaded read={read}>
      {({ players, injuries, past, recovery }) => (
        <>
          <PageTitle
            title={injuries.length === 0 ? 'Nobody is injured' : injuries.length === 1 ? 'One player is injured' : `${injuries.length} players are injured`}
            detail="Only physios see this page. To tell coaches what to do differently, change the player's training."
            action={<Button className="min-h-11" onClick={() => setAdding(true)}>Record an injury</Button>}
          />
          {academy.recovery_enabled ? null : (
            <Panel title="Family recovery plans are switched off">
              <p className="text-sm text-muted-foreground">Once the head of academy switches them on, you can share a plan and exercises, and families can tell you how each day went.</p>
              {access.head ? <Button asChild variant="outline" className="mt-4 min-h-11"><Link to={areaPath(academy.id, 'settings')}>Go to Settings</Link></Button> : null}
            </Panel>
          )}
          {injuries.map((injury) => (
            <InjuryCard
              key={`${injury.id}-${injury.symptom_free_since}`}
              injury={injury}
              player={players.find((entry) => entry.id === injury.player_id)}
              plan={recovery.plans.find((entry) => entry.injury_id === injury.id)}
              exercises={recovery.exercises.filter((entry) => entry.injury_id === injury.id)}
              days={recovery.days.filter((entry) => entry.injury_id === injury.id && entry.day >= addDays(localDay(), -28))}
              plansOn={academy.recovery_enabled}
              headSees={academy.availability_enabled}
              repeat={repeatOf(injury, past)}
            />
          ))}
          {injuries.length === 0 ? <Panel><Empty>Injuries you record stay here until the player is back playing.</Empty></Panel> : null}
          {adding ? <InjurySheet players={players} onClose={() => setAdding(false)} /> : null}
        </>
      )}
    </Loaded>
  );
}

export default function Injuries() {
  return <AcademyShell area="injuries">{(context) => <InjuriesBody {...context} />}</AcademyShell>;
}
