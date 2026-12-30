import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { coverageOf, listFor, newTitles, type TrainingSession } from '@/lib/academy/curriculum';
import { addDays, cornerLabel, CORNERS, dayText, localDay, seasonOf, type Corner } from '@/lib/academy/rules';
import { underText } from '@/lib/academy/scouting';
import { AGE_GROUPS } from '@/lib/academy/squads';
import { addTopics, changeTopic, loadCoachedSquads, loadCurriculum, loadTraining, setSessionTopics, type CoachedSquad, type CurriculumTopic } from '@/services/academyCurriculumService';

const corners = CORNERS.map((value) => ({ value, label: cornerLabel[value] }));
const ages = AGE_GROUPS.map((value) => ({ value, label: underText(value) }));
const times = (count: number) => `${count} ${count === 1 ? 'session' : 'sessions'}`;

function AddSheet({ academyId, age, topics, onClose }: { academyId: string; age: string; topics: CurriculumTopic[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const listed = listFor(topics, age);
  const [corner, setCorner] = useState<Corner>('technical');
  const [written, setWritten] = useState('');
  const titles = newTitles(written, listed);
  const tooLong = titles.some((title) => title.length > 160);
  return (
    <Sheet title={`Add to ${underText(age)}s`} detail="What you want this age group to be learning. Write it the way a coach would say it." onClose={onClose}>
      <Field id="c-corner" label="Part of the game"><Choice id="c-corner" value={corner} onChange={(value) => setCorner(value as Corner)} options={corners} /></Field>
      <Field id="c-lines" label="One on each line" hint={tooLong ? 'One of these is too long. Keep each to 160 characters.' : 'For example: turning away from pressure'}><Textarea id="c-lines" rows={7} value={written} onChange={(event) => setWritten(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || titles.length === 0 || tooLong || titles.length > 100} onClick={() => void save(() => addTopics(academyId, age, titles.map((title) => ({ corner, title, detail: null }))), titles.length === 1 ? 'Added' : `${titles.length} added`).then((ok) => ok && onClose())}>
        {saving ? 'Saving…' : titles.length > 1 ? `Add ${titles.length}` : 'Add'}
      </Button>
    </Sheet>
  );
}

function CopySheet({ academyId, age, topics, onClose }: { academyId: string; age: string; topics: CurriculumTopic[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [source, setSource] = useState('');
  const known = new Set(listFor(topics, age).map((topic) => topic.title.trim().toLowerCase()));
  const others = AGE_GROUPS.filter((value) => value !== age && listFor(topics, value).length > 0);
  const found = listFor(topics, source || null).filter((topic) => !known.has(topic.title.trim().toLowerCase()));
  return (
    <Sheet title={`Copy to ${underText(age)}s`} detail="Then change what is different for this age." onClose={onClose}>
      <Field id="c-source" label="Copy from"><Choice id="c-source" value={source} onChange={setSource} placeholder="Choose an age group" options={others.map((value) => ({ value, label: underText(value) }))} /></Field>
      {source && !found.length ? <p className="text-sm text-muted-foreground">Everything on that list is here already.</p> : null}
      <Button className="min-h-11 w-full" disabled={saving || !found.length} onClick={() => void save(() => addTopics(academyId, age, found.map(({ corner, title, detail }) => ({ corner, title, detail }))), `${found.length} copied`).then((ok) => ok && onClose())}>{saving ? 'Saving…' : found.length ? `Copy ${found.length}` : 'Copy'}</Button>
    </Sheet>
  );
}

function TopicSheet({ topic, onClose }: { topic: CurriculumTopic; onClose: () => void }) {
  const { save, saving } = useSave();
  const [title, setTitle] = useState(topic.title);
  const [detail, setDetail] = useState(topic.detail ?? '');
  const [corner, setCorner] = useState(topic.corner as Corner);
  return (
    <Sheet title="Change this" onClose={onClose}>
      <Field id="t-title" label="What they are learning"><Input id="t-title" className="h-11 text-base" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <Field id="t-corner" label="Part of the game"><Choice id="t-corner" value={corner} onChange={(value) => setCorner(value as Corner)} options={corners} /></Field>
      <Field id="t-detail" label="What good looks like"><Textarea id="t-detail" rows={3} maxLength={600} value={detail} onChange={(event) => setDetail(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !title.trim()} onClick={() => void save(() => changeTopic(topic.id, { title: title.trim(), corner, detail: detail.trim() || null }), 'Saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
      <Button variant="outline" className="min-h-11 w-full" disabled={saving} onClick={() => void save(() => changeTopic(topic.id, { archived_at: new Date().toISOString() }), 'Taken off the list').then((ok) => ok && onClose())}>Take it off the list</Button>
      <p className="text-xs text-muted-foreground">Sessions and goals that already use it keep it.</p>
    </Sheet>
  );
}

function SessionSheet({ session, topics, listed, onClose }: { session: TrainingSession; topics: CurriculumTopic[]; listed: CurriculumTopic[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [chosen, setChosen] = useState(session.topics);
  // Something taken off the list since, or from another age, stays on a session that had it.
  const extra = topics.filter((topic) => session.topics.includes(topic.id) && !listed.includes(topic));
  const shown = [...listed, ...extra];
  const future = session.day > localDay();
  return (
    <Sheet title={future ? 'What will it cover?' : 'What did it cover?'} detail={`${session.title}, ${dayText(session.day)}. Tick what players really worked on. Two or three is plenty.`} onClose={onClose}>
      {CORNERS.filter((corner) => shown.some((topic) => topic.corner === corner)).map((corner) => (
        <fieldset key={corner}>
          <legend className="mb-1 text-sm font-semibold">{cornerLabel[corner]}</legend>
          {shown.filter((topic) => topic.corner === corner).map((topic) => (
            <label key={topic.id} className="flex min-h-11 items-center gap-3 py-1 text-sm">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={chosen.includes(topic.id)} onChange={(event) => setChosen((now) => (event.target.checked ? [...now, topic.id] : now.filter((id) => id !== topic.id)))} />
              <span>{topic.title}{topic.detail ? <span className="block text-xs text-muted-foreground">{topic.detail}</span> : null}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <Button className="min-h-11 w-full" disabled={saving} onClick={() => void save(() => setSessionTopics(session.id, chosen), 'Session saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

function SquadPart({ squad, topics, sessions, head, onAdd }: { squad: CoachedSquad; topics: CurriculumTopic[]; sessions: TrainingSession[]; head: boolean; onAdd: () => void }) {
  const [open, setOpen] = useState<TrainingSession | null>(null);
  const today = localDay();
  const listed = listFor(topics, squad.age);
  const covered = coverageOf(listed, sessions, today);
  const never = covered.filter((row) => row.state === 'never').length;
  const recent = sessions.filter((session) => session.day >= addDays(today, -28)).sort((one, two) => two.day.localeCompare(one.day));
  const titleOf = (id: string) => topics.find((topic) => topic.id === id)?.title;
  const who = squad.age ? `${underText(squad.age)}s` : squad.name;
  return (
    <>
      <Panel title={`${squad.name} this season`}>
        {listed.length === 0 ? (
          <>
            <Empty>{squad.age ? `Nothing is listed for ${who} yet.${head ? '' : ' The head of academy writes the list.'}` : 'This squad has no age group, so we can’t tell which list it uses. Add one in Teams.'}</Empty>
            {head && squad.age ? <Button variant="outline" className="min-h-11" onClick={onAdd}>Write the list for {who}</Button> : null}
          </>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted-foreground">{never === 0 ? 'Everything has been worked on at least once.' : `${never} of ${listed.length} not worked on yet.`}</p>
            {CORNERS.filter((corner) => covered.some((row) => row.topic.corner === corner)).map((corner) => (
              <div key={corner} className="mt-4 first:mt-0">
                <h3 className="text-sm font-semibold">{cornerLabel[corner]}</h3>
                <ul className="divide-y divide-border">
                  {covered.filter((row) => row.topic.corner === corner).map(({ topic, sessions: count, last, state }) => (
                    <li key={topic.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
                      <span className="min-w-0 flex-1 basis-52"><span className="text-base">{topic.title}</span>{last ? <span className="block text-muted-foreground">{times(count)}, last on {dayText(last)}</span> : null}</span>
                      {state === 'never' ? <Tag tone="warn">Not yet</Tag> : state === 'a_while' ? <Tag>Over six weeks ago</Tag> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </Panel>
      <Panel title="Training sessions">
        {recent.length === 0 ? <Empty>No training in the calendar for the last four weeks or the next two.</Empty> : (
          <ul className="divide-y divide-border">
            {recent.map((session) => {
              const names = session.topics.map(titleOf).filter(Boolean);
              return (
                <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0 flex-1 basis-52"><span className="text-base font-medium">{dayText(session.day)}{session.startTime ? `, ${session.startTime}` : ''}</span><span className="block text-muted-foreground">{names.length ? names.join(', ') : session.day > today ? 'Nothing planned yet' : 'Not filled in'}</span></span>
                  {listed.length || session.topics.length ? <Button variant="outline" size="sm" className="min-h-11" aria-label={`Say what training on ${dayText(session.day)} covers`} onClick={() => setOpen(session)}>{names.length ? 'Change' : session.day > today ? 'Plan it' : 'Fill it in'}</Button> : null}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {open ? <SessionSheet session={open} topics={topics} listed={listed} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function ListPart({ academyId, topics, age, setAge, onAdd }: { academyId: string; topics: CurriculumTopic[]; age: string; setAge: (age: string) => void; onAdd: () => void }) {
  const [open, setOpen] = useState<CurriculumTopic | 'copy' | null>(null);
  const listed = listFor(topics, age);
  const others = AGE_GROUPS.some((value) => value !== age && listFor(topics, value).length > 0);
  return (
    <Panel title="Each age group's list" action={<div className="flex flex-wrap gap-2">{others ? <Button variant="outline" className="min-h-11" onClick={() => setOpen('copy')}>Copy from another age</Button> : null}<Button variant="outline" className="min-h-11" onClick={onAdd}>Add to it</Button></div>}>
      <div className="mb-3 max-w-xs"><label htmlFor="c-age" className="sr-only">Age group</label><Choice id="c-age" value={age} onChange={setAge} options={ages.map((entry) => ({ ...entry, label: `${entry.label}${listFor(topics, entry.value).length ? `, ${listFor(topics, entry.value).length}` : ''}` }))} /></div>
      {listed.length === 0 ? <Empty>Nothing yet. A dozen things for a season is plenty.</Empty> : (
        <ul className="divide-y divide-border">
          {listed.map((topic) => (
            <li key={topic.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0"><span className="text-base">{topic.title}</span><span className="block text-muted-foreground">{[cornerLabel[topic.corner as Corner], topic.detail].filter(Boolean).join('. ')}</span></span>
              <Button variant="ghost" size="sm" className="min-h-11 shrink-0" aria-label={`Change ${topic.title}`} onClick={() => setOpen(topic)}>Change</Button>
            </li>
          ))}
        </ul>
      )}
      {open === 'copy' ? <CopySheet academyId={academyId} age={age} topics={topics} onClose={() => setOpen(null)} /> : open ? <TopicSheet topic={open} onClose={() => setOpen(null)} /> : null}
    </Panel>
  );
}

function CurriculumBody({ academy, access }: AcademyContext) {
  const today = localDay();
  const [chosen, setChosen] = useState('');
  const [listAge, setListAge] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'curriculum', today],
    queryFn: async () => {
      const [topics, squads, sessions] = await Promise.all([loadCurriculum(academy.id), loadCoachedSquads(academy.id), loadTraining(academy.id, seasonOf(today).from < addDays(today, -28) ? seasonOf(today).from : addDays(today, -28), addDays(today, 14))]);
      return { topics, squads, sessions };
    },
  });
  return (
    <Loaded read={read}>
      {({ topics, squads, sessions }) => {
        const squad = squads.find((entry) => entry.id === chosen) ?? squads[0];
        const age = listAge || (squad?.age && AGE_GROUPS.includes(squad.age) ? squad.age : 'U11');
        return (
          <>
            <PageTitle title="Curriculum" detail="What each age group is learning, and what your sessions have covered." />
            {squads.length > 1 ? <div className="max-w-xs"><label htmlFor="c-squad" className="sr-only">Squad</label><Choice id="c-squad" value={squad!.id} onChange={(value) => { setChosen(value); setListAge(''); }} options={squads.map((entry) => ({ value: entry.id, label: entry.name }))} /></div> : null}
            {squad ? <SquadPart key={squad.id} squad={squad} topics={topics} sessions={sessions.filter((session) => session.teamId === squad.id)} head={access.head} onAdd={() => setAdding(squad.age)} /> : <Panel><Empty>No squads yet.</Empty></Panel>}
            {access.head ? <ListPart academyId={academy.id} topics={topics} age={age} setAge={setListAge} onAdd={() => setAdding(age)} /> : null}
            {adding ? <AddSheet academyId={academy.id} age={adding} topics={topics} onClose={() => setAdding(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Curriculum() {
  return <AcademyShell area="curriculum">{(context) => <CurriculumBody {...context} />}</AcademyShell>;
}
