import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { RegisterSheet } from '@/components/academy/RegisterSheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { listFor, type TrainingSession } from '@/lib/academy/curriculum';
import { addDays, cornerLabel, CORNERS, dayText, localDay, type Corner } from '@/lib/academy/rules';
import { weekOf, weeksFrom, weeksOf, type Week } from '@/lib/academy/weeks';
import { Link } from '@/lib/router-compat';
import { loadCoachedSquads, loadCurriculum, loadTraining, type CurriculumTopic } from '@/services/academyCurriculumService';
import { loadRegisters, loadWeeks, saveWeek, type Taken } from '@/services/academyWeeksService';

function WeekSheet({ teamId, week, listed, topics, onClose }: { teamId: string; week: Week; listed: CurriculumTopic[]; topics: CurriculumTopic[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [focus, setFocus] = useState(week.focus ?? '');
  const [chosen, setChosen] = useState(week.planned.map((entry) => entry.id));
  // Something taken off the list since stays on a week that had it.
  const shown = [...listed, ...topics.filter((topic) => week.planned.some((entry) => entry.id === topic.id) && !listed.includes(topic))];
  return (
    <Sheet title={`Week of ${dayText(week.weekOn)}`} detail="What you want players to work on. Two or three things is plenty." onClose={onClose}>
      <Field id="w-focus" label="Focus" hint="For example: playing out from the back"><Input id="w-focus" className="h-11 text-base" maxLength={200} value={focus} onChange={(event) => setFocus(event.target.value)} /></Field>
      {CORNERS.filter((corner) => shown.some((topic) => topic.corner === corner)).map((corner) => (
        <fieldset key={corner}>
          <legend className="mb-1 text-sm font-semibold">{cornerLabel[corner as Corner]}</legend>
          {shown.filter((topic) => topic.corner === corner).map((topic) => (
            <label key={topic.id} className="flex min-h-11 items-center gap-3 py-1 text-sm">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={chosen.includes(topic.id)} onChange={(event) => setChosen((now) => (event.target.checked ? [...now, topic.id] : now.filter((id) => id !== topic.id)))} />{topic.title}
            </label>
          ))}
        </fieldset>
      ))}
      {chosen.length > 12 ? <p role="alert" className="text-sm text-warning">Twelve at most for one week.</p> : null}
      <Button className="min-h-11 w-full" disabled={saving || chosen.length > 12} onClick={() => void save(() => saveWeek(teamId, week.weekOn, focus, chosen), 'Week saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

function WeekPanel({ week, today, titleOf, taken, onPlan, onRegister }: { week: Week; today: string; titleOf: (id: string) => string; taken: Map<string, Taken>; onPlan: () => void; onRegister: (session: TrainingSession) => void }) {
  const now = weekOf(today) === week.weekOn;
  const over = addDays(week.weekOn, 6) < today;
  const planned = week.focus || week.planned.length;
  return (
    <Panel title={now ? 'This week' : `Week of ${dayText(week.weekOn)}`} action={<Button variant="outline" size="sm" className="min-h-11" aria-label={`${planned ? 'Change the plan' : 'Plan'} for the week of ${dayText(week.weekOn)}`} onClick={onPlan}>{planned ? 'Change' : 'Plan it'}</Button>}>
      {week.focus ? <p className="text-[17px] font-semibold">{week.focus}</p> : null}
      {week.planned.length ? (
        <ul className="mt-2 space-y-1.5 text-sm">
          {week.planned.map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2"><span>{titleOf(entry.id)}</span>{entry.done ? <Tag tone="good">Worked on</Tag> : over ? <Tag tone="warn">Not reached</Tag> : null}</li>)}
        </ul>
      ) : null}
      {planned ? null : <p className="text-sm text-muted-foreground">Nothing planned{over ? '' : ' yet'}.</p>}
      {week.extra.length ? <p className="mt-2 text-sm text-muted-foreground">Also worked on: {week.extra.map(titleOf).join(', ')}</p> : null}
      {week.sessions.length ? (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {week.sessions.map((session) => {
            const register = taken.get(session.id);
            return (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1 basis-44"><span className="text-base font-medium">{dayText(session.day)}{session.startTime ? `, ${session.startTime}` : ''}</span>
                  <span className="block text-muted-foreground">{register ? `${register.came} of ${register.listed} came, ${register.minutes} minutes` : session.day > today ? session.title : 'No register yet'}</span></span>
                {session.day <= today ? <Button variant={register ? 'outline' : 'default'} size="sm" className="min-h-11" aria-label={`${register ? 'Change' : 'Take'} the register for ${dayText(session.day)}${session.startTime ? `, ${session.startTime}` : ''}`} onClick={() => onRegister(session)}>{register ? 'Register' : 'Take register'}</Button> : null}
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-2 text-sm text-muted-foreground">No training in the calendar.</p>}
    </Panel>
  );
}

const AHEAD = 6;
function TrainingBody({ academy }: AcademyContext) {
  const today = localDay();
  const [chosen, setChosen] = useState('');
  // How many weeks back the list starts.
  const [back, setBack] = useState(2);
  const [planning, setPlanning] = useState<string | null>(null);
  const [marking, setMarking] = useState<TrainingSession | null>(null);
  const first = addDays(weekOf(today), -7 * back);
  const last = addDays(weekOf(today), 7 * AHEAD - 1);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'training', first, last],
    queryFn: async () => {
      const [topics, squads, sessions, plans, registers] = await Promise.all([loadCurriculum(academy.id), loadCoachedSquads(academy.id), loadTraining(academy.id, first, last), loadWeeks(academy.id, first, last), loadRegisters(academy.id, first, last)]);
      return { topics, squads, sessions, plans, taken: new Map(registers.map((row) => [row.eventId, row])) };
    },
    placeholderData: (before) => before,
  });
  return (
    <Loaded read={read}>
      {({ topics, squads, sessions, plans, taken }) => {
        const squad = squads.find((entry) => entry.id === chosen) ?? squads[0];
        if (!squad) return <><PageTitle title="Training" /><Panel><Empty>No squads yet.</Empty></Panel></>;
        const listed = listFor(topics, squad.age);
        const weeks = weeksOf(weeksFrom(first, back + AHEAD), plans.filter((plan) => plan.teamId === squad.id), sessions.filter((session) => session.teamId === squad.id), today);
        const owed = weeks.flatMap((entry) => entry.sessions).filter((session) => session.day < today && !taken.has(session.id)).reverse();
        const missing = owed.length;
        const now = weekOf(today);
        const earlier = weeks.filter((entry) => entry.weekOn < now).reverse();
        const week = weeks.find((entry) => entry.weekOn === planning);
        const titleOf = (id: string) => topics.find((topic) => topic.id === id)?.title ?? 'Something no longer listed';
        const panel = (entry: Week) => <WeekPanel key={entry.weekOn} week={entry} today={today} titleOf={titleOf} taken={taken} onPlan={() => setPlanning(entry.weekOn)} onRegister={setMarking} />;
        return (
          <>
            <PageTitle title="Training" detail={missing ? `${missing} ${missing === 1 ? 'session needs' : 'sessions need'} a register.` : 'What each week is for, what you got to, and who came.'} />
            {squads.length > 1 ? <div className="max-w-xs"><label htmlFor="w-squad" className="sr-only">Squad</label><Choice id="w-squad" value={squad.id} onChange={setChosen} options={squads.map((entry) => ({ value: entry.id, label: entry.name }))} /></div> : null}
            {listed.length === 0 ? <p className="text-sm text-muted-foreground">There is no curriculum list for this squad yet, so a week can only have a focus. <Link to={areaPath(academy.id, 'curriculum')} className="underline underline-offset-4">Open Curriculum</Link></p> : null}
            {missing ? (
              <Panel title="Registers to take">
                <ul className="divide-y divide-border">
                  {owed.slice(0, 5).map((session) => (
                    <li key={session.id} className="flex items-center justify-between gap-3 py-2"><span className="text-base font-medium">{dayText(session.day)}{session.startTime ? `, ${session.startTime}` : ''}</span><Button size="sm" className="min-h-11" aria-label={`Take the register for ${dayText(session.day)}${session.startTime ? `, ${session.startTime}` : ''}`} onClick={() => setMarking(session)}>Take register</Button></li>
                  ))}
                </ul>
                {missing > 5 ? <p className="mt-2 text-sm text-muted-foreground">And {missing - 5} more under Earlier weeks.</p> : null}
              </Panel>
            ) : null}
            {weeks.filter((entry) => entry.weekOn >= now).map(panel)}
            <h2 className="pt-2 font-display text-[22px] font-bold uppercase leading-7">Earlier weeks</h2>
            {earlier.map(panel)}
            {back < 50 ? <Button variant="outline" className="min-h-11" disabled={read.isFetching} onClick={() => setBack((count) => count + 4)}>Show more</Button> : null}
            {week ? <WeekSheet key={`${squad.id}${week.weekOn}`} teamId={squad.id} week={week} listed={listed} topics={topics} onClose={() => setPlanning(null)} /> : null}
            {marking ? <RegisterSheet eventId={marking.id} title={marking.title} day={marking.day} onClose={() => setMarking(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Training() {
  return <AcademyShell area="training">{(context) => <TrainingBody {...context} />}</AcademyShell>;
}
