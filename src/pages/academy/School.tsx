import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { playerOptions, PlayerTicks, useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { goingLabel, hoursText, weekTo, type Going, type TimeRow } from '@/lib/academy/growing';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { addSchoolNote, loadBallTime, loadExams, loadSchoolNotes, loadWorkshops, removeExam, saveExam, saveWorkshop, type Exam, type SchoolNote } from '@/services/academyGrowingService';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';

type Open = { kind: 'note' | 'exam' | 'workshop'; player: string } | null;

function NoteSheet({ players, player: first, onClose }: { players: AcademyPlayer[]; player: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState(first);
  const [going, setGoing] = useState<Going>('well');
  const [attendance, setAttendance] = useState('');
  const [note, setNote] = useState('');
  const share = attendance === '' ? null : Number(attendance);
  const bad = share !== null && !(Number.isInteger(share) && share >= 0 && share <= 100);
  return (
    <Sheet title="School note" detail="Read by you, the head of academy and the wellbeing officers. Coaches and families don't see it. Deleted after a year." onClose={onClose}>
      <Field id="n-player" label="Player"><Choice id="n-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={playerOptions(players)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="n-going" label="How is school?"><Choice id="n-going" value={going} onChange={(value) => setGoing(value as Going)} options={(Object.keys(goingLabel) as Going[]).map((value) => ({ value, label: goingLabel[value] }))} /></Field>
        <Field id="n-att" label="Attendance, %" {...(bad ? { hint: 'A whole number up to 100' } : {})}><Input id="n-att" type="number" inputMode="numeric" min={0} max={100} className="h-11 text-base" value={attendance} onChange={(event) => setAttendance(event.target.value)} /></Field>
      </div>
      <Field id="n-note" label="Anything to add" hint="Anything about safety goes through Report a concern, not here."><Textarea id="n-note" rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !player || bad} onClick={() => void save(() => addSchoolNote({ player_id: player, noted_on: localDay(), going, attendance: share, note: note.trim() || null }), 'School note saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

function ExamSheet({ players, player: first, onClose }: { players: AcademyPlayer[]; player: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState(first);
  const [what, setWhat] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return (
    <Sheet title="Add exams" detail="Coaches see these dates, so they can ease training. Families can add their own." onClose={onClose}>
      <Field id="e-player" label="Player"><Choice id="e-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={playerOptions(players)} /></Field>
      <Field id="e-what" label="What"><Input id="e-what" className="h-11 text-base" maxLength={120} placeholder="National 5 prelims" value={what} onChange={(event) => setWhat(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="e-from" label="First day"><Input id="e-from" type="date" className="h-11 text-base" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
        <Field id="e-to" label="Last day"><Input id="e-to" type="date" min={from} className="h-11 text-base" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !player || !what.trim() || !from || !to || to < from} onClick={() => void save(() => saveExam(player, what, from, to), 'Exams added').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

function WorkshopSheet({ academyId, players, onClose }: { academyId: string; players: AcademyPlayer[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [title, setTitle] = useState('');
  const [ledBy, setLedBy] = useState('');
  const [day, setDay] = useState(localDay());
  const [there, setThere] = useState(players.map((player) => player.id));
  return (
    <Sheet title="Record a workshop" detail="Families see its name and the day." onClose={onClose}>
      <Field id="w-title" label="What was it about?"><Input id="w-title" className="h-11 text-base" maxLength={160} placeholder="Staying safe online" value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="w-by" label="Led by"><Input id="w-by" className="h-11 text-base" maxLength={120} value={ledBy} onChange={(event) => setLedBy(event.target.value)} /></Field>
        <Field id="w-day" label="Day"><Input id="w-day" type="date" className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
      </div>
      <PlayerTicks legend="Who was there" players={players} chosen={there} onChange={setThere} />
      <Button className="min-h-11 w-full" disabled={saving || !title.trim() || !day || there.length === 0} onClick={() => void save(() => saveWorkshop(academyId, day, title, ledBy, there), 'Workshop saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

interface Data {
  players: AcademyPlayer[];
  notes: SchoolNote[];
  exams: Exam[];
  workshops: Awaited<ReturnType<typeof loadWorkshops>>;
  time: Map<string, TimeRow[]>;
}
function SchoolView({ data, academy, access }: { data: Data } & AcademyContext) {
  const { save, saving } = useSave();
  const { squad, picker } = useSquad(data.players);
  const [open, setOpen] = useState<Open>(null);
  const today = localDay();
  const reads = academy.school_enabled && (access.leads || access.officer || access.education);
  const latest = new Map([...data.notes].reverse().map((note) => [note.player_id, note]));
  const exams = data.exams.filter((exam) => squad.some((player) => player.id === exam.player_id));
  const nameOf = (id: string) => shownName(data.players.find((player) => player.id === id));
  const order: Record<string, number> = { needs_help: 0, some_help: 1, well: 2 };
  const byNeed = [...squad].sort((a, b) => (order[latest.get(a.id)?.going ?? ''] ?? 3) - (order[latest.get(b.id)?.going ?? ''] ?? 3));
  const attended = (id: string) => data.workshops.filter((shop) => shop.academy_workshop_players.some((entry) => entry.player_id === id)).length;
  return (
    <>
      <PageTitle title="School and life" action={picker} />
      {academy.school_enabled ? (
        <Panel title="Exams coming up" action={reads ? <Button variant="outline" className="min-h-11" onClick={() => setOpen({ kind: 'exam', player: '' })}>Add exams</Button> : null}>
          {exams.length === 0 ? <Empty>None added. Families can add them in the app.</Empty> : (
            <ul className="divide-y divide-border">
              {exams.map((exam) => {
                const soon = exam.starts_on <= addDays(today, 14);
                const week = weekTo(data.time.get(exam.player_id) ?? [], today);
                return (
                  <li key={exam.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className="min-w-0 flex-1 basis-56"><span className="font-semibold">{nameOf(exam.player_id)}</span><span className="block">{exam.what}, {dayText(exam.starts_on)} to {dayText(exam.ends_on)}</span>{academy.practice_enabled && week.active ? <span className="block text-muted-foreground">{hoursText(week.football + week.otherSport)} of sport in the last seven days</span> : null}</span>
                    {exam.starts_on <= today ? <Tag tone="warn">On now</Tag> : soon ? <Tag tone="warn">Within two weeks</Tag> : null}
                    {reads ? <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${exam.what} for ${nameOf(exam.player_id)}`} onClick={() => void save(() => removeExam(exam.id), 'Removed')}>Remove</Button> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      ) : <Panel><Empty>{access.head ? 'Exams and school notes are switched off. Turn them on in Settings, once the data protection assessment covers them.' : "The academy hasn't switched on exams and school notes yet."}</Empty></Panel>}
      {reads ? (
        <Panel title="How school is going">
          <ul className="divide-y divide-border">
            {byNeed.map((player) => {
              const note = latest.get(player.id);
              return (
                <li key={player.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="min-w-0 flex-1 basis-56"><span className="font-semibold">{shownName(player)}</span>{note ? <span className="block text-muted-foreground">{[note.attendance === null ? null : `${note.attendance}% attendance`, dayText(note.noted_on), note.author_name].filter(Boolean).join(', ')}</span> : null}{note?.note ? <span className="block whitespace-pre-line">{note.note}</span> : null}</span>
                  {note ? <Tag tone={note.going === 'needs_help' ? 'bad' : note.going === 'some_help' ? 'warn' : 'good'}>{goingLabel[note.going as Going]}</Tag> : <Tag>No note yet</Tag>}
                  <Button variant="outline" size="sm" className="min-h-11" aria-label={`Add a school note for ${shownName(player)}`} onClick={() => setOpen({ kind: 'note', player: player.id })}>Add a note</Button>
                </li>
              );
            })}
          </ul>
        </Panel>
      ) : null}
      <Panel title="Workshops" action={<Button variant="outline" className="min-h-11" disabled={squad.length === 0} onClick={() => setOpen({ kind: 'workshop', player: '' })}>Record a workshop</Button>}>
        {data.workshops.length === 0 ? <Empty>None recorded. Think online safety, money, nutrition, or what happens after football.</Empty> : (
          <>
            <ul className="divide-y divide-border">{data.workshops.map((shop) => <li key={shop.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3 text-sm"><span><span className="font-semibold">{shop.title}</span>{shop.led_by ? <span className="text-muted-foreground">, {shop.led_by}</span> : null}</span><span className="text-muted-foreground">{dayText(shop.held_on, true)}, {shop.academy_workshop_players.length} of your players</span></li>)}</ul>
            {squad.some((player) => attended(player.id) === 0) ? <p className="mt-3 text-sm"><span className="text-muted-foreground">Not been to any yet: </span>{squad.filter((player) => attended(player.id) === 0).map((player) => shownName(player)).join(', ')}</p> : null}
          </>
        )}
      </Panel>
      {open?.kind === 'note' ? <NoteSheet players={squad} player={open.player} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'exam' ? <ExamSheet players={squad} player={open.player} onClose={() => setOpen(null)} /> : null}
      {open?.kind === 'workshop' ? <WorkshopSheet academyId={academy.id} players={squad} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function SchoolBody(context: AcademyContext) {
  const { academy, access } = context;
  const read = useQuery({
    queryKey: ['academy', academy.id, 'school', access],
    queryFn: async (): Promise<Data> => {
      const players = await loadPlayers(academy.id);
      const ids = players.map((player) => player.id);
      const [notes, exams, workshops, time] = await Promise.all([access.leads || access.officer || access.education ? loadSchoolNotes(ids) : [], loadExams(ids, localDay()), loadWorkshops(academy.id), loadBallTime(academy.id)]);
      return { players, notes, exams, workshops, time };
    },
  });
  return <Loaded read={read}>{(data) => <SchoolView data={data} {...context} />}</Loaded>;
}

export default function School() {
  return <AcademyShell area="school">{(context) => <SchoolBody {...context} />}</AcademyShell>;
}
