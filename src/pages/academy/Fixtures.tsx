import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { CallUpSheet } from '@/components/academy/CallUp';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { eventName, fixturesExample, fixtureKinds, isGame, isPlaying, kindLabel, readFixtures, type FixtureKind } from '@/lib/academy/squads';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { Link, useSearchParams } from '@/lib/router-compat';
import { readText } from '@/lib/tracker-file';
import { addFixtures, changeFixture, loadCalendar, loadTeams, removeFixture, type FixtureEntry, type TeamRow } from '@/services/academySquadsService';

const kinds = fixtureKinds.map((value) => ({ value, label: kindLabel[value]! }));

function FixtureSheet({ academyId, teams, squad, fixture, onClose }: { academyId: string; teams: TeamRow[]; squad: string; fixture: FixtureEntry | null; onClose: () => void }) {
  const { save, saving } = useSave();
  const [teamId, setTeamId] = useState(fixture?.teamId ?? (teams.length === 1 ? teams[0]!.id : squad));
  const [kind, setKind] = useState((fixture ? (fixture.type === 'match' ? 'fixture' : fixture.type) : 'fixture') as FixtureKind);
  const [name, setName] = useState(fixture ? (isGame(fixture.type) ? fixture.opponent : fixture.title) ?? '' : '');
  const [date, setDate] = useState(fixture?.date ?? '');
  const [start, setStart] = useState(fixture?.startTime ?? '');
  const [meet, setMeet] = useState(fixture?.meetTime ?? '');
  const [place, setPlace] = useState(fixture?.place ?? '');
  const [side, setSide] = useState(fixture?.home === false ? 'away' : 'home');
  const [notes, setNotes] = useState(fixture?.notes ?? '');
  const [removing, setRemoving] = useState(false);
  const game = isGame(kind);
  const row = { kind, opponent: game ? name.trim() || null : null, title: game ? null : name.trim() || null, date, startTime: start || null, meetTime: meet || null, place: place.trim() || null, home: game ? side === 'home' : null, notes: notes.trim() || null };
  const keep = async () => {
    const ok = await save(async () => {
      if (fixture) return changeFixture(fixture.id, row);
      const { added } = await addFixtures(academyId, [{ ...row, teamId }]);
      if (added === 0) throw new Error('said: That one is already in the calendar.');
    }, fixture ? 'Saved' : 'Added, and the squad has been asked');
    if (ok) onClose();
  };
  return (
    <Sheet title={fixture ? `Change ${eventName(fixture)}` : 'Add a fixture'} detail={fixture ? `${fixture.teamName}. Replies stay as they are.` : "Everyone in the squad is asked if they're going."} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        {fixture ? null : <Field id="f-team" label="Squad"><Choice id="f-team" value={teamId} placeholder="Choose" options={teams.map((team) => ({ value: team.id, label: team.name }))} onChange={setTeamId} /></Field>}
        <Field id="f-kind" label="What it is"><Choice id="f-kind" value={kind} options={kinds} onChange={(value) => setKind(value as FixtureKind)} /></Field>
      </div>
      <Field id="f-name" label={game ? 'Opponent' : 'Name'}><Input id="f-name" className="h-11 text-base" maxLength={120} value={name} placeholder={game ? undefined : kindLabel[kind]} onChange={(event) => setName(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="f-date" label="Day"><Input id="f-date" type="date" className="h-11 text-base" value={date} onChange={(event) => setDate(event.target.value)} /></Field>
        <Field id="f-start" label={game ? 'Kick-off' : 'Starts'}><Input id="f-start" type="time" className="h-11 text-base" value={start} onChange={(event) => setStart(event.target.value)} /></Field>
        <Field id="f-meet" label="Meet at"><Input id="f-meet" type="time" className="h-11 text-base" value={meet} onChange={(event) => setMeet(event.target.value)} /></Field>
        {game ? <Field id="f-side" label="Home or away"><Choice id="f-side" value={side} options={[{ value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }]} onChange={setSide} /></Field> : null}
      </div>
      <Field id="f-place" label="Where"><Input id="f-place" className="h-11 text-base" maxLength={300} value={place} onChange={(event) => setPlace(event.target.value)} /></Field>
      <Field id="f-notes" label="Anything families should know"><Textarea id="f-notes" rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !teamId || !date || (game && !name.trim())} onClick={() => void keep()}>{saving ? 'Saving…' : fixture ? 'Save' : 'Add the fixture'}</Button>
      {fixture ? (
        <div className="border-t border-border pt-4">
          {removing ? <p className="mb-3 text-sm">This takes it out of every calendar, with its replies, line-up and minutes. It can't be brought back, and nobody is told, so let the squad know.</p> : null}
          <Button variant={removing ? 'destructive' : 'outline'} className="min-h-11 w-full" disabled={saving} onClick={() => (removing ? void save(() => removeFixture(fixture.id), 'Removed').then((ok) => { if (ok) onClose(); }) : setRemoving(true))}>{removing ? 'Yes, remove it' : 'Remove this fixture'}</Button>
        </div>
      ) : null}
    </Sheet>
  );
}

function ListSheet({ academyId, teams, onClose }: { academyId: string; teams: TeamRow[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const today = localDay();
  const [text, setText] = useState('');
  const [only, setOnly] = useState(teams.length === 1 ? teams[0]!.id : '');
  const [badFile, setBadFile] = useState(false);
  const read = useMemo(() => (text.trim() ? readFixtures(text, teams, only, today) : null), [text, teams, only, today]);
  const good = (read?.rows ?? []).filter((row) => row.problems.length === 0);
  const bad = (read?.rows.length ?? 0) - good.length;
  const open = async (file: File | undefined) => {
    if (!file) return;
    // A spreadsheet's own file isn't words.
    const wrong = /\.(xlsx?|numbers|pdf|docx?)$/i.test(file.name) || file.size > 1_000_000;
    setBadFile(wrong);
    if (!wrong) setText(readText(await file.arrayBuffer()));
  };
  const add = async () => {
    let known = 0;
    const ok = await save(async () => {
      known = (await addFixtures(academyId, good.map((row) => ({ teamId: row.teamId!, kind: row.kind, opponent: row.opponent, title: row.title, date: row.date!, startTime: row.startTime, meetTime: row.meetTime, place: row.place, home: row.home })))).known;
    }, `${good.length} ${good.length === 1 ? 'fixture is' : 'fixtures are'} in the calendar`);
    if (ok) onClose();
    return known;
  };
  return (
    <Sheet title="Add a season's list" detail="Copy the rows from a spreadsheet, headings included, and paste them here. Any order of columns works." onClose={onClose}>
      {teams.length > 1 ? <Field id="l-team" label="Squad"><Choice id="l-team" value={only} placeholder="The list says which" options={teams.map((team) => ({ value: team.id, label: `All for ${team.name}` }))} onChange={setOnly} /></Field> : null}
      <Field id="l-text" label="Fixtures" hint="Headings can be Squad, Date, Time, Meet, Opponent, Home or away, Venue and Type."><Textarea id="l-text" rows={6} className="font-mono text-sm" value={text} placeholder={fixturesExample} onChange={(event) => setText(event.target.value)} /></Field>
      <div><label htmlFor="l-file" className="mb-2 block text-sm font-medium">Or choose a file saved as CSV</label><input id="l-file" type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-secondary file:px-4 file:text-secondary-foreground" onChange={(event) => void open(event.target.files?.[0])} /></div>
      {badFile ? <p role="alert" className="text-sm text-amber-300">That file can't be read here. In your spreadsheet choose Save as, then CSV, or copy and paste the rows.</p> : null}
      {read?.problem ? <p role="alert" className="text-sm text-amber-300">{read.problem}</p> : null}
      {read && read.rows.length > 0 ? (
        <>
          <p className="text-sm font-medium" aria-live="polite">{good.length} ready{bad ? `, ${bad} left out until ${bad === 1 ? 'it is' : 'they are'} put right` : ''}</p>
          <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border px-3">
            {read.rows.map((row) => (
              <li key={row.line} className="py-2 text-sm">
                <span className="font-medium">{row.date ? dayText(row.date, true) : `Line ${row.line}`}{row.startTime ? `, ${row.startTime}` : ''}</span>{' '}
                {[teams.find((team) => team.id === row.teamId)?.name, row.opponent ? `v ${row.opponent}` : row.title ?? kindLabel[row.kind], row.home === null ? null : row.home ? 'home' : 'away', row.place].filter(Boolean).join(', ')}
                {row.problems.length ? <span className="block text-amber-300">{row.problems.join('. ')}</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="text-sm text-muted-foreground">They appear in each squad's calendar for families to answer. No alert is sent for a list. Any already there are left as they are.</p>
      <Button className="min-h-11 w-full" disabled={saving || good.length === 0} onClick={() => void add()}>{saving ? 'Adding…' : `Add ${good.length || ''} ${good.length === 1 ? 'fixture' : 'fixtures'}`}</Button>
    </Sheet>
  );
}

function FixturesBody({ academy }: AcademyContext) {
  const today = localDay();
  const [params, setParams] = useSearchParams();
  const squad = params.get('squad') ?? '';
  const [show, setShow] = useState<'playing' | 'all'>('playing');
  const [past, setPast] = useState(false);
  const [open, setOpen] = useState<{ what: 'add' | 'list' } | { what: 'change' | 'call'; id: string } | null>(null);
  const [from, to] = past ? [addDays(today, -365), addDays(today, -1)] : [today, addDays(today, 395)];
  const read = useQuery({
    queryKey: ['academy', academy.id, 'fixtures', from, to],
    queryFn: async () => {
      const [teams, events] = await Promise.all([loadTeams(academy.id), loadCalendar(academy.id, from, to)]);
      return { teams, events };
    },
  });
  return (
    <Loaded read={read}>
      {({ teams, events }) => {
        const runs = teams.filter((team) => team.runs);
        const shown = events.filter((event) => (!squad || event.teamId === squad) && (show === 'all' || isPlaying(event.type)));
        if (past) shown.reverse();
        const months = [...new Set(shown.map((event) => event.date.slice(0, 7)))];
        const chosen = open && 'id' in open ? events.find((event) => event.id === open.id) : undefined;
        return (
          <>
            <PageTitle title="Fixtures" action={runs.length ? <><Button variant="outline" className="min-h-11" onClick={() => setOpen({ what: 'list' })}>Add a season's list</Button><Button className="min-h-11" onClick={() => setOpen({ what: 'add' })}>Add a fixture</Button></> : null} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field id="x-squad" label="Squad"><Choice id="x-squad" value={squad} placeholder="Every squad" options={teams.map((team) => ({ value: team.id, label: team.name }))} onChange={(value) => setParams(value ? { squad: value } : {}, { replace: true })} /></Field>
              <Field id="x-show" label="Show"><Choice id="x-show" value={show} options={[{ value: 'playing', label: 'Matches' }, { value: 'all', label: 'Everything' }]} onChange={(value) => setShow(value as typeof show)} /></Field>
              <Field id="x-when" label="When"><Choice id="x-when" value={past ? 'past' : 'next'} options={[{ value: 'next', label: 'Coming up' }, { value: 'past', label: 'The last year' }]} onChange={(value) => setPast(value === 'past')} /></Field>
            </div>
            {shown.length === 0 ? <Panel><Empty>{teams.length === 0 ? 'No squads yet.' : past ? 'Nothing in the last year.' : 'Nothing is in the calendar yet.'}</Empty></Panel> : null}
            {months.map((month) => (
              <Panel key={month} title={new Date(`${month}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}>
                <ul className="divide-y divide-border">
                  {shown.filter((event) => event.date.startsWith(month)).map((event) => (
                    <li key={event.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                      <span className="w-20 shrink-0"><span className="block font-semibold">{new Date(`${event.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</span><span className="block tabular-nums text-muted-foreground">{event.startTime ?? 'No time'}</span></span>
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="block font-medium">{event.teamName}: {eventName(event)}</span>
                        <span className="block text-muted-foreground">{[event.type === 'fixture' || event.type === 'match' ? null : kindLabel[event.type] === eventName(event) ? null : kindLabel[event.type], event.home === null ? null : event.home ? 'Home' : 'Away', event.place].filter(Boolean).join(', ')}</span>
                      </span>
                      {event.going !== null ? <Tag tone={event.waiting ? 'plain' : 'good'}>{event.going} going{event.waiting ? `, ${event.waiting} to answer` : ''}</Tag> : null}
                      {event.runs ? (
                        <span className="flex flex-wrap gap-2">
                          {event.date >= today ? <Button variant="outline" size="sm" className="min-h-11" aria-label={`Call up a player for ${event.teamName} ${eventName(event)}`} onClick={() => setOpen({ what: 'call', id: event.id })}>Call up</Button> : null}
                          <Button variant="outline" size="sm" className="min-h-11" asChild><Link to={`/calendar?eventId=${event.id}`} aria-label={`Pick the team for ${event.teamName} ${eventName(event)}`}>Pick team</Link></Button>
                          <Button variant="outline" size="sm" className="min-h-11" aria-label={`Change ${event.teamName} ${eventName(event)}`} onClick={() => setOpen({ what: 'change', id: event.id })}>Change</Button>
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Panel>
            ))}
            {open?.what === 'add' ? <FixtureSheet academyId={academy.id} teams={runs} squad={runs.some((team) => team.id === squad) ? squad : ''} fixture={null} onClose={() => setOpen(null)} /> : null}
            {open?.what === 'list' ? <ListSheet academyId={academy.id} teams={runs} onClose={() => setOpen(null)} /> : null}
            {chosen && open?.what === 'change' ? <FixtureSheet key={chosen.id} academyId={academy.id} teams={runs} squad="" fixture={chosen} onClose={() => setOpen(null)} /> : null}
            {chosen && open?.what === 'call' ? <CallUpSheet event={{ occasion: { eventId: chosen.id }, title: `${chosen.teamName} ${eventName(chosen)}`, teamId: chosen.teamId, date: chosen.date, type: chosen.type, startTime: chosen.startTime, endTime: chosen.endTime }} onClose={() => setOpen(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Fixtures() {
  return <AcademyShell area="fixtures">{(context) => <FixturesBody {...context} />}</AcademyShell>;
}
