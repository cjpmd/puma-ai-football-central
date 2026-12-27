import { useState } from 'react';
import { Choice, Empty, Field, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { dayText, localDay } from '@/lib/academy/rules';
import {
  agesFor, balanceOf, BALANCE_NEEDS, hostLetter, isEarly, earlyText, lateHalf, letterLabel, momentText, noticeRule, quarterLabels, scoutChecks, scoutMissing, sessionLabel, talentChoices, talentText, ukMoment, underText, visitLabel, visitManners, visitState,
  type Rulebook, type ScoutCheck, type SessionKind, type VisitKind,
} from '@/lib/academy/scouting';
import type { Academy, Prospect, TrialMatch } from '@/services/academyService';
import { addNeed, addOpenSession, changeVisit, countOpenSession, finishVisit, meetNeed, planVisit, removeNeed, removeOpenSession, removeVisit, saveScout, type Need, type OpenSession, type Scout, type Visit } from '@/services/academyScoutingService';
import { input, Letter, optionsOf } from './RecruitPlayer';

const outline = { variant: 'outline', size: 'sm', className: 'min-h-11' } as const;
function useRow<T extends Record<string, string>>(start: T) {
  const [row, setRow] = useState(start);
  return { row, set: (key: keyof T) => (value: string) => setRow((now) => ({ ...now, [key]: value })) };
}
function Typed({ id, label, hint, value, onChange, ...rest }: { id: string; label: string; hint?: string; value: string; onChange: (value: string) => void; type?: string; max?: string | number; min?: string | number; maxLength?: number }) {
  return <Field id={id} label={label} {...(hint ? { hint } : {})}><Input id={id} className={input} value={value} onChange={(event) => onChange(event.target.value)} {...rest} /></Field>;
}
const whole = (value: string, least: number, most: number): boolean => value !== '' && Number.isInteger(Number(value)) && Number(value) >= least && Number(value) <= most;

/** Asks once more before something goes for good. */
function Remove({ what, work }: { what: string; work: () => Promise<void> }) {
  const { save, saving } = useSave();
  const [sure, setSure] = useState(false);
  return <Button {...outline} aria-label={`${sure ? 'Remove for good:' : 'Remove'} ${what}`} disabled={saving} onClick={() => (sure ? void save(work, 'Removed') : setSure(true))}>{sure ? 'Remove for good' : 'Remove'}</Button>;
}

// Visits ----------------------------------------------------------------------
function PlanVisit({ academy, goers, me, prospects, onClose }: { academy: Academy; goers: { value: string; label: string }[] | null; me: string; prospects: Prospect[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const { row, set } = useRow({ scout: goers ? '' : me, kind: 'club_match', day: localDay(), time: '', host: '', opponent: '', place: '', age: '' });
  const [watch, setWatch] = useState<string[]>([]);
  const can = prospects.filter((entry) => !isEarly(entry.age_group, academy.book) && entry.stage !== 'signed' && (!row.age || entry.age_group === row.age));
  return (
    <Sheet title="Plan a visit" onClose={onClose}>
      {goers ? <Field id="v-scout" label="Who is going"><Choice id="v-scout" value={row.scout} onChange={set('scout')} placeholder="Choose" options={goers} /></Field> : null}
      <Field id="v-kind" label="What is it?" hint={row.kind === 'academy_match' ? noticeRule(academy.book) : row.kind === 'club_match' ? 'No notice needed. Introduce yourself when you arrive.' : 'The host has to agree first.'}><Choice id="v-kind" value={row.kind} onChange={set('kind')} options={optionsOf(visitLabel)} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Typed id="v-day" label="Day" type="date" value={row.day} onChange={set('day')} />
        <Typed id="v-time" label="Kick-off or start" type="time" value={row.time} onChange={set('time')} />
        <Typed id="v-host" label="Host club or school" maxLength={160} value={row.host} onChange={set('host')} />
        <Typed id="v-opponent" label="Opponent" maxLength={160} value={row.opponent} onChange={set('opponent')} />
        <Typed id="v-place" label="Where" maxLength={200} value={row.place} onChange={set('place')} />
        <Field id="v-age" label="Age group"><Choice id="v-age" value={row.age} onChange={set('age')} placeholder="Any" options={agesFor(academy.book, false).map((value) => ({ value, label: underText(value) }))} /></Field>
      </div>
      {can.length > 0 ? (
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Players to watch</legend>
          {goers ? <p className="text-xs text-muted-foreground">The scout can open these players, but not other people's reports.</p> : null}
          <ul className="max-h-48 overflow-y-auto">{can.map((entry) => <li key={entry.id}><label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={watch.includes(entry.id)} onChange={(event) => setWatch((now) => (event.target.checked ? [...now, entry.id] : now.filter((id) => id !== entry.id)))} />{entry.name}, {underText(entry.age_group)}</label></li>)}</ul>
        </fieldset>
      ) : null}
      <Button className="min-h-11 w-full" disabled={saving || !row.scout || !row.day || !row.time || !row.host.trim()} onClick={() => void save(() => planVisit(academy.id, { scoutId: row.scout, kind: row.kind, startsAt: ukMoment(row.day, row.time), host: row.host.trim(), opponent: row.opponent, place: row.place, age: row.age, prospectIds: watch.filter((id) => can.some((entry) => entry.id === id)) }), 'Visit planned').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Plan it'}</Button>
    </Sheet>
  );
}
function WriteUp({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const { save, saving } = useSave();
  const [summary, setSummary] = useState('');
  return (
    <Sheet title="How was the visit?" detail="Write about players in their own reports." onClose={onClose}>
      <Field id="w-summary" label="Anything to tell the head of academy?"><Textarea id="w-summary" rows={4} maxLength={1000} value={summary} onChange={(event) => setSummary(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving} onClick={() => void save(() => finishVisit(visit.id, summary), 'Visit written up').then((ok) => ok && onClose())}>Done</Button>
    </Sheet>
  );
}
export function Visits({ academy, visits, scouts, prospects, head, leads, me, myName, cleared }: { academy: Academy; visits: Visit[]; scouts: Scout[]; prospects: Prospect[]; head: boolean; leads: boolean; me: string; myName: string; cleared: boolean }) {
  const { save, saving } = useSave();
  const [planning, setPlanning] = useState(false);
  const [letter, setLetter] = useState<Visit | null>(null);
  const [writing, setWriting] = useState<Visit | null>(null);
  const now = new Date();
  const goers = head ? [...scouts.filter((entry) => entry.cleared && entry.user_id !== me).map((entry) => ({ value: entry.user_id, label: entry.person_name })), ...(leads || cleared ? [{ value: me, label: `${myName} (you)` }] : [])] : null;
  const nameOf = new Map(prospects.map((entry) => [entry.id, entry.name]));
  const list = (rows: Visit[]) => (
    <ul className="divide-y divide-border">
      {rows.map((visit) => {
        const state = visitState(visit, now, academy.book);
        const open = !visit.done_at;
        return (
          <li key={visit.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-base font-medium">{visit.host}{visit.opponent ? ` v ${visit.opponent}` : ''}</p><Tag tone={state.tone}>{state.text}</Tag></div>
            <p className="text-muted-foreground">{[momentText(visit.starts_at), visitLabel[visit.kind as VisitKind], visit.age_group ? underText(visit.age_group) : null, visit.place].filter(Boolean).join(', ')}</p>
            <p>{visit.scout_name}{visit.prospectIds.length ? `, watching ${visit.prospectIds.map((id) => nameOf.get(id) ?? 'a player').join(', ')}` : ''}</p>
            {visit.summary ? <p className="mt-1 whitespace-pre-line">{visit.summary}</p> : null}
            <div className="mt-2 flex flex-wrap gap-2">
              {head && open && visit.kind !== 'club_match' && (visit.kind !== 'academy_match' || academy.book.visit_notice === 'hours') ? <Button {...outline} onClick={() => setLetter(visit)}>{letterLabel.host}</Button> : null}
              {head && open && visit.kind === 'academy_match' && !visit.host_told_at ? <Button {...outline} disabled={saving} onClick={() => void save(() => changeVisit(visit.id, { host_told_at: new Date().toISOString() }), 'Saved')}>Host told now</Button> : null}
              {head && open && visit.kind !== 'club_match' && !visit.host_agreed_on ? <Button {...outline} disabled={saving} onClick={() => void save(() => changeVisit(visit.id, { host_agreed_on: localDay() }), 'Saved')}>Host agreed</Button> : null}
              {open && new Date(visit.starts_at) <= now ? <Button size="sm" className="min-h-11" onClick={() => setWriting(visit)}>Write it up</Button> : null}
              {head ? <Remove what={visit.host} work={() => removeVisit(visit.id)} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
  const coming = visits.filter((visit) => !visit.done_at).reverse();
  const past = visits.filter((visit) => visit.done_at).slice(0, 50);
  return (
    <>
      <Panel title="Visits to come" action={head || cleared ? <Button className="min-h-11" disabled={!!goers && goers.length === 0} onClick={() => setPlanning(true)}>Plan a visit</Button> : undefined}>
        {goers?.length === 0 ? <p className="mb-2 text-sm text-amber-300">Nobody can be sent yet. Finish a scout's checks in Scouts first.</p> : null}
        {coming.length === 0 ? <Empty>No visits planned.</Empty> : list(coming)}
      </Panel>
      <Panel title="On the day"><p className="mb-2 text-sm">{noticeRule(academy.book)}</p><ul className="list-disc space-y-1 pl-5 text-sm">{visitManners.map((line) => <li key={line}>{line}</li>)}</ul></Panel>
      {past.length ? <Panel title="Done">{list(past)}</Panel> : null}
      {planning ? <PlanVisit academy={academy} goers={goers} me={me} prospects={prospects} onClose={() => setPlanning(false)} /> : null}
      {letter ? <Letter title={letterLabel.host} body={hostLetter(academy.name, letter)} onClose={() => setLetter(null)} /> : null}
      {writing ? <WriteUp visit={writing} onClose={() => setWriting(null)} /> : null}
    </>
  );
}

// Early years -------------------------------------------------------------------
function AddSession({ academy, onClose }: { academy: Academy; onClose: () => void }) {
  const { save, saving } = useSave();
  const { row, set } = useRow({ kind: 'open', day: localDay(), time: '', place: '', partner: '', youngest: '5', oldest: '9' });
  const fits = whole(row.youngest, 4, 18) && whole(row.oldest, 4, 18) && Number(row.oldest) >= Number(row.youngest);
  return (
    <Sheet title="Add a session" onClose={onClose}>
      <Field id="s-kind" label="What is it?"><Choice id="s-kind" value={row.kind} onChange={set('kind')} options={optionsOf(sessionLabel)} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Typed id="s-day" label="Day" type="date" value={row.day} onChange={set('day')} />
        <Typed id="s-time" label="Start" type="time" value={row.time} onChange={set('time')} />
        <Typed id="s-place" label="Where" maxLength={200} value={row.place} onChange={set('place')} />
        <Typed id="s-partner" label="Partner club or school" maxLength={200} value={row.partner} onChange={set('partner')} />
        <Typed id="s-youngest" label="Youngest age" type="number" min={4} max={18} value={row.youngest} onChange={set('youngest')} />
        <Typed id="s-oldest" label="Oldest age" type="number" min={4} max={18} value={row.oldest} onChange={set('oldest')} />
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !row.day || !row.place.trim() || !fits} onClick={() => void save(() => addOpenSession({ academy_id: academy.id, kind: row.kind, on_date: row.day, at_time: row.time || null, place: row.place.trim(), partner: row.partner.trim() || null, youngest: Number(row.youngest), oldest: Number(row.oldest) }), 'Session added').then((ok) => ok && onClose())}>Add it</Button>
    </Sheet>
  );
}
function CountSession({ academy, session, onClose }: { academy: Academy; session: OpenSession; onClose: () => void }) {
  const { save, saving } = useSave();
  const { row, set } = useRow({ came: session.came === null ? '' : String(session.came), late: session.born_late === null ? '' : String(session.born_late), note: session.note ?? '' });
  const fits = whole(row.came, 0, 2000) && (row.late === '' || whole(row.late, 0, Number(row.came)));
  return (
    <Sheet title="How many came?" detail="Count them. Don't name them." onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Typed id="n-came" label="Children who came" type="number" min={0} value={row.came} onChange={set('came')} />
        <Typed id="n-late" label={`Born ${lateHalf(academy.book)}`} type="number" min={0} value={row.late} onChange={set('late')} />
      </div>
      <Field id="n-note" label="What to do differently next time"><Textarea id="n-note" rows={3} maxLength={1000} value={row.note} onChange={(event) => set('note')(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !fits} onClick={() => void save(() => countOpenSession(session.id, Number(row.came), row.late === '' ? null : Number(row.late), row.note.trim() || null), 'Saved').then((ok) => ok && onClose())}>Save</Button>
    </Sheet>
  );
}
export function EarlyYears({ academy, sessions, prospects, onOpen }: { academy: Academy; sessions: OpenSession[]; prospects: Prospect[]; onOpen: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [counting, setCounting] = useState<OpenSession | null>(null);
  const young = prospects.filter((entry) => isEarly(entry.age_group, academy.book));
  return (
    <>
      <Panel title="Open sessions" action={<Button className="min-h-11" onClick={() => setAdding(true)}>Add a session</Button>}>
        <p className="mb-2 text-sm text-muted-foreground">Bring in as many children as you can, as often as you can. Decide about nobody.</p>
        {sessions.length === 0 ? <Empty>No sessions yet.</Empty> : (
          <ul className="divide-y divide-border">
            {sessions.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0"><p className="text-base font-medium">{sessionLabel[entry.kind as SessionKind]}, {dayText(entry.on_date, true)}</p><p className="text-muted-foreground">{[entry.at_time?.slice(0, 5), entry.place, entry.partner, `ages ${entry.youngest} to ${entry.oldest}`].filter(Boolean).join(', ')}</p>{entry.came === null ? null : <p>{entry.came} came{entry.born_late === null ? '' : `, ${entry.born_late} born ${lateHalf(academy.book)}`}</p>}{entry.note ? <p className="mt-1 whitespace-pre-line">{entry.note}</p> : null}</div>
                <div className="flex gap-2">{entry.on_date <= localDay() ? <Button {...outline} onClick={() => setCounting(entry)}>{entry.came === null ? 'Say who came' : 'Change the count'}</Button> : null}<Remove what={`the session on ${dayText(entry.on_date)}`} work={() => removeOpenSession(entry.id)} /></div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Invited back">
        <p className="mb-2 text-sm text-muted-foreground">{earlyText(academy.book)}. A name is kept only once a parent has agreed. No trials, marks or signings.</p>
        {young.length === 0 ? <Empty>{academy.early_years_enabled ? 'Nobody yet.' : "Names aren't kept until this is switched on in Settings, once the signed data protection assessment covers it."}</Empty> : <ul className="divide-y divide-border">{young.map((entry) => <li key={entry.id}><button type="button" onClick={() => onOpen(entry.id)} className="min-h-14 w-full py-2.5 text-left hover:bg-accent"><span className="block font-medium">{entry.name}</span><span className="block text-xs text-muted-foreground">{[underText(entry.age_group), entry.current_club, `a parent agreed on ${dayText(entry.parents_agreed_on)}`].filter(Boolean).join(', ')}</span></button></li>)}</ul>}
      </Panel>
      {adding ? <AddSession academy={academy} onClose={() => setAdding(false)} /> : null}
      {counting ? <CountSession academy={academy} session={counting} onClose={() => setCounting(null)} /> : null}
    </>
  );
}

// Squad needs ---------------------------------------------------------------------
function AddNeed({ academy, onClose }: { academy: Academy; onClose: () => void }) {
  const { save, saving } = useSave();
  const { row, set } = useRow({ age: '', position: '', places: '1', why: '', by: '' });
  return (
    <Sheet title="What is needed?" detail="Check the players you have first, including those on Futures." onClose={onClose}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="q-age" label="Age group"><Choice id="q-age" value={row.age} onChange={set('age')} placeholder="Choose" options={agesFor(academy.book, false).map((value) => ({ value, label: underText(value) }))} /></Field>
        <Typed id="q-places" label="Places" type="number" min={1} max={20} value={row.places} onChange={set('places')} />
        <Typed id="q-position" label="Position or kind of player" maxLength={80} value={row.position} onChange={set('position')} />
        <Typed id="q-by" label="By" type="date" value={row.by} onChange={set('by')} />
      </div>
      <Field id="q-why" label="Why"><Textarea id="q-why" rows={2} maxLength={500} value={row.why} onChange={(event) => set('why')(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !row.age || !row.position.trim() || !whole(row.places, 1, 20)} onClick={() => void save(() => addNeed({ academy_id: academy.id, age_group: row.age, position: row.position.trim(), places: Number(row.places), why: row.why.trim() || null, by_date: row.by || null }), 'Added').then((ok) => ok && onClose())}>Add it</Button>
    </Sheet>
  );
}
export function Needs({ academy, needs, prospects, head }: { academy: Academy; needs: Need[]; prospects: Prospect[]; head: boolean }) {
  const { save, saving } = useSave();
  const [adding, setAdding] = useState(false);
  const sorted = [...needs].sort((a, b) => Number(!!a.met_on) - Number(!!b.met_on) || a.age_group.localeCompare(b.age_group));
  return (
    <Panel title="What the squads need" action={head ? <Button className="min-h-11" onClick={() => setAdding(true)}>Add a need</Button> : undefined}>
      {sorted.length === 0 ? <Empty>Nothing needed at the moment.</Empty> : (
        <ul className="divide-y divide-border">
          {sorted.map((need) => {
            const followed = prospects.filter((entry) => entry.age_group === need.age_group && entry.stage !== 'not_now' && entry.stage !== 'signed').length;
            return (
              <li key={need.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0"><p className="text-base font-medium">{underText(need.age_group)}: {need.position} {need.met_on ? <Tag tone="good">Filled</Tag> : null}</p><p className="text-muted-foreground">{[`${need.places} ${need.places === 1 ? 'place' : 'places'}`, need.by_date ? `by ${dayText(need.by_date, true)}` : null, head ? `${followed} followed at this age` : null].filter(Boolean).join(', ')}</p>{need.why ? <p>{need.why}</p> : null}</div>
                {head ? <div className="flex gap-2"><Button {...outline} disabled={saving} onClick={() => void save(() => meetNeed(need.id, need.met_on ? null : localDay()), 'Saved')}>{need.met_on ? 'Open again' : 'Filled'}</Button><Remove what={need.position} work={() => removeNeed(need.id)} /></div> : null}
              </li>
            );
          })}
        </ul>
      )}
      {adding ? <AddNeed academy={academy} onClose={() => setAdding(false)} /> : null}
    </Panel>
  );
}

// Scouts ---------------------------------------------------------------------------
function ScoutChecks({ academy, scout, onClose }: { academy: Academy; scout: Scout; onClose: () => void }) {
  const { save, saving } = useSave();
  const today = localDay();
  const { row, set } = useRow({ area: scout.area ?? '', talent: scout.talent_id, background_on: scout.background_on ?? '', references_on: scout.references_on ?? '', wellbeing_on: scout.wellbeing_on ?? '', code_on: scout.code_on ?? '', league_on: scout.league_on ?? '', card: scout.card_ends_on ?? '', appraisal: scout.appraisal_on ?? '' });
  const day = (key: ScoutCheck) => row[key] || null;
  return (
    <Sheet title={scout.person_name} detail="Put the day each check was done. Leave it empty if it hasn't been." onClose={onClose}>
      <Typed id="k-area" label="Area they cover" maxLength={200} value={row.area} onChange={set('area')} />
      <Field id="k-talent" label="Talent ID course"><Choice id="k-talent" value={row.talent} onChange={set('talent')} options={optionsOf(talentChoices(academy.book))} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {scoutChecks(academy.book).map((check) => <Typed key={check.key} id={`k-${check.key}`} label={check.label} {...(check.key === 'background_on' ? { hint: 'The day you confirmed it. Never what it said.' } : {})} type="date" max={today} value={row[check.key]} onChange={set(check.key)} />)}
        <Typed id="k-card" label="ID card runs out" hint="A card lasts one season." type="date" value={row.card} onChange={set('card')} />
        <Typed id="k-appraisal" label="Next appraisal" type="date" value={row.appraisal} onChange={set('appraisal')} />
      </div>
      <Button className="min-h-11 w-full" disabled={saving} onClick={() => void save(() => saveScout(academy.id, scout.user_id, { area: row.area, talent_id: row.talent, background_on: day('background_on'), references_on: day('references_on'), wellbeing_on: day('wellbeing_on'), code_on: day('code_on'), league_on: day('league_on'), card_ends_on: row.card || null, appraisal_on: row.appraisal || null }), 'Checks saved').then((ok) => ok && onClose())}>Save</Button>
    </Sheet>
  );
}
export function Scouts({ academy, scouts, me }: { academy: Academy; scouts: Scout[]; me: string }) {
  const [open, setOpen] = useState<Scout | null>(null);
  const today = localDay();
  return (
    <Panel title="Scouts">
      <p className="mb-2 text-sm text-muted-foreground">Someone with a check missing or out of date can't add players, write reports or be sent to a match.</p>
      {scouts.length === 0 ? <Empty>Nobody has the scout role yet. Add them in Settings.</Empty> : (
        <ul className="divide-y divide-border">
          {scouts.map((scout) => {
            const missing = scoutMissing(scout, today, academy.book);
            return (
              <li key={scout.user_id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0"><p className="text-base font-medium">{scout.person_name} <Tag tone={scout.cleared ? 'good' : 'bad'}>{scout.cleared ? 'Can scout' : "Can't scout yet"}</Tag></p><p className="text-muted-foreground">{[scout.area, talentText(scout.talent_id), scout.card_ends_on ? `ID card until ${dayText(scout.card_ends_on, true)}` : null, scout.appraisal_on ? `next appraisal ${dayText(scout.appraisal_on, true)}` : null].filter(Boolean).join(', ')}</p>{missing.length ? <p className="text-amber-300">Missing: {missing.join(', ')}</p> : null}</div>
                {scout.user_id === me ? <p className="text-muted-foreground">Someone else records your checks.</p> : <Button {...outline} onClick={() => setOpen(scout)}>Record checks</Button>}
              </li>
            );
          })}
        </ul>
      )}
      {open ? <ScoutChecks academy={academy} scout={open} onClose={() => setOpen(null)} /> : null}
    </Panel>
  );
}

// Balance ----------------------------------------------------------------------------
export function Balance({ book, prospects, matches }: { book: Rulebook; prospects: Prospect[]; matches: TrialMatch[] }) {
  const { known, quarters, early, ways } = balanceOf(prospects, new Set(matches.map((match) => match.prospect_id)), book);
  const most = Math.max(1, ...quarters.map((entry) => entry.found));
  return (
    <>
      <Panel title="Are we missing late birthdays?">
        <p className="mb-4 text-sm text-muted-foreground">{quarterLabels(book)[0]!.split(' ')[0]} starts the age group's year here. Children born early in it are often picked because they are older, not because they are better.</p>
        {known < BALANCE_NEEDS ? <Empty>This needs dates of birth for at least {BALANCE_NEEDS} players. You have {known}.</Empty> : (
          <>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground"><tr><th className="pb-2 font-medium">Born</th><th className="pb-2 font-medium">Followed</th><th className="pb-2 text-right font-medium">Given a trial</th></tr></thead>
              <tbody>{quarters.map((entry) => <tr key={entry.label}><th scope="row" className="w-32 py-1.5 pr-3 text-left font-normal">{entry.label}</th><td className="py-1.5"><span className="flex items-center gap-2"><span aria-hidden="true" className="h-4 rounded bg-primary" style={{ width: `${(entry.found / most) * 70}%` }} /><span className="font-semibold tabular-nums">{entry.found}</span></span></td><td className="py-1.5 text-right font-semibold tabular-nums">{entry.trialled}</td></tr>)}</tbody>
            </table>
            <p className="mt-3 text-sm">{early} of the {known} were born in the first half of that year. About half would be even.</p>
          </>
        )}
      </Panel>
      <Panel title="How you find players">{ways.length === 0 ? <Empty>Nothing recorded yet.</Empty> : <ul className="divide-y divide-border text-sm">{ways.map((entry) => <li key={entry.label} className="flex justify-between py-2"><span>{entry.label}</span><span className="font-semibold tabular-nums">{entry.count}</span></li>)}</ul>}</Panel>
    </>
  );
}
