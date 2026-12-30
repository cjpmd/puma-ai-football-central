import { useState } from 'react';
import { Choice, Empty, Field, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { addDays, adviceLabel, dayText, localDay, stageLabel, type Advice, type Stage } from '@/lib/academy/rules';
import {
  agesFor, behaviours, behaviourText, checksFor, clubLetter, compareReports, feedbackLetter, foundLabel, isEarly, letterLabel, matchLimit, mayContact, needsAgreement, needsSchool, nextFor, parentsLetter, registeredLabel, seenHowLabel, seenLabel, schoolLetter, sizeLabel, tellFamilyBy, trialBlocks, trialEnd, trialLastDay, underText,
  type Behaviour, type RegisteredWith, type SeenHow,
} from '@/lib/academy/scouting';
import { addProspect, addReport, addTrialMatch, changeProspect, removeProspect, type Academy, type Prospect, type ScoutReport, type TrialMatch } from '@/services/academyService';

export const optionsOf = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
export const input = 'h-11 text-base';
export const heading = 'mb-2 font-semibold';

/** A letter to copy and put into someone's own words. Nothing is sent from here. */
export function Letter({ title, body, onClose }: { title: string; body: string; onClose: () => void }) {
  const [words, setWords] = useState(body);
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <Sheet title={title} detail="A draft to put in your own words. Send it from a club email address." onClose={onClose}>
      <Field id="letter" label="Letter"><Textarea id="letter" rows={16} value={words} onChange={(event) => { setWords(event.target.value); setCopied(null); }} /></Field>
      <Button className="min-h-11 w-full" onClick={() => void navigator.clipboard.writeText(words).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy the letter'}</Button>
      {copied === false ? <p role="alert" className="text-sm text-warning">It couldn't be copied. Select the words and copy them yourself.</p> : null}
    </Sheet>
  );
}

export function AddPlayer({ academy, onClose }: { academy: Academy; onClose: () => void }) {
  const { save, saving } = useSave();
  const [row, setRow] = useState({ name: '', age: '', birth: '', position: '', club: '', registered: '', found: 'match', parents: '', agreedOn: '', agreedBy: '' });
  const set = (key: keyof typeof row) => (value: string) => setRow((now) => ({ ...now, [key]: value }));
  const typed = (key: keyof typeof row) => ({ id: `p-${key}`, className: input, value: row[key], onChange: (event: { target: { value: string } }) => set(key)(event.target.value) });
  const { book } = academy;
  const early = !!row.age && isEarly(row.age, book);
  const clubFirst = early && needsAgreement(row.registered, book);
  const ready = row.name.trim() && row.age && (!early || (row.registered && mayContact(row.registered, book) && row.parents && (!clubFirst || (row.agreedOn && row.agreedBy.trim()))));
  return (
    <Sheet title="Add a player to follow" detail="Kept for 12 months, then deleted unless they sign or you keep them longer. The family must be told within a month." onClose={onClose}>
      <Field id="p-name" label="Name"><Input {...typed('name')} maxLength={120} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="p-age" label="Age group"><Choice id="p-age" value={row.age} onChange={set('age')} placeholder="Choose" options={agesFor(book, academy.early_years_enabled).map((value) => ({ value, label: underText(value) }))} /></Field>
        <Field id="p-birth" label="Date of birth, if you already know it" hint="Never ask a child or parent for it."><Input {...typed('birth')} type="date" max={localDay()} /></Field>
        <Field id="p-position" label="Position"><Input {...typed('position')} maxLength={80} /></Field>
        <Field id="p-club" label="Current club"><Input {...typed('club')} maxLength={120} /></Field>
        <Field id="p-registered" label="Registered with"><Choice id="p-registered" value={row.registered} onChange={set('registered')} placeholder="Not known yet" options={optionsOf(registeredLabel)} /></Field>
        <Field id="p-found" label="How you found them"><Choice id="p-found" value={row.found} onChange={set('found')} options={optionsOf(foundLabel)} /></Field>
      </div>
      {early ? (
        <section className="space-y-3 rounded-lg bg-secondary p-4 text-sm">
          <p>At this age a parent agrees before a name is kept. There are no trials, marks or signings.</p>
          {clubFirst ? <div className="grid gap-3 sm:grid-cols-2"><Field id="p-agreedOn" label={row.registered === 'academy' ? 'Day their academy agreed' : 'Day their club agreed'}><Input {...typed('agreedOn')} type="date" max={localDay()} /></Field><Field id="p-agreedBy" label="Who agreed there"><Input {...typed('agreedBy')} maxLength={120} /></Field></div> : null}
          <Field id="p-parents" label="Day a parent agreed"><Input {...typed('parents')} type="date" max={localDay()} /></Field>
        </section>
      ) : null}
      <Button className="min-h-11 w-full" disabled={saving || !ready} onClick={() => void save(() => addProspect({
        academy_id: academy.id, name: row.name.trim(), age_group: row.age, birth_date: row.birth || null, position: row.position.trim() || null, current_club: row.club.trim() || null, registered_with: row.registered || null, found_through: row.found || null,
        parents_agreed_on: early ? row.parents : null, club_agreed_on: clubFirst ? row.agreedOn : null, club_agreed_by: clubFirst ? row.agreedBy.trim() : null,
      }), 'Player added').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Add player'}</Button>
    </Sheet>
  );
}

function ReportForm({ academy, prospect }: { academy: Academy; prospect: Prospect }) {
  const { save, saving } = useSave();
  const today = localDay();
  const early = isEarly(prospect.age_group, academy.book);
  const does = behaviourText(prospect.age_group);
  const blank = { body: '', seen: today, how: 'match', minutes: '', played: prospect.position ?? '', size: '', advice: 'watch_again' };
  const [row, setRow] = useState(blank);
  const [marks, setMarks] = useState<Partial<Record<Behaviour, string>>>({});
  const set = (key: keyof typeof blank) => (value: string) => setRow((now) => ({ ...now, [key]: value }));
  const minutes = row.minutes ? Number(row.minutes) : null;
  const mark = (key: Behaviour) => (early ? null : marks[key] || null);
  return (
    <div className="mt-4 space-y-4 rounded-lg bg-secondary p-4">
      <h4 className="font-semibold">Add a report</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="r-seen" label="Seen on"><Input id="r-seen" type="date" className={input} max={today} value={row.seen} onChange={(event) => set('seen')(event.target.value)} /></Field>
        <Field id="r-how" label="How you saw them"><Choice id="r-how" value={row.how} onChange={set('how')} options={optionsOf(seenHowLabel)} /></Field>
        {early ? null : (
          <>
            <Field id="r-minutes" label="Minutes watched"><Input id="r-minutes" type="number" inputMode="numeric" min={1} max={200} className={input} value={row.minutes} onChange={(event) => set('minutes')(event.target.value)} /></Field>
            <Field id="r-played" label="Position they played"><Input id="r-played" maxLength={80} className={input} value={row.played} onChange={(event) => set('played')(event.target.value)} /></Field>
          </>
        )}
      </div>
      {early ? null : (
        <>
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-medium">How often did you see this?</legend>
            {behaviours.map((key) => (
              <div key={key} className="grid items-center gap-1 sm:grid-cols-[1fr_11rem] sm:gap-3">
                <label htmlFor={`r-${key}`} className="text-sm">{does[key]}</label>
                <Choice id={`r-${key}`} value={marks[key] ?? ''} onChange={(value) => setMarks((now) => ({ ...now, [key]: value }))} placeholder="Didn't see" options={optionsOf(seenLabel)} />
              </div>
            ))}
          </fieldset>
          <Field id="r-size" label="Size beside the others" hint="Bigger players often look better for a while. Smaller ones often catch up."><Choice id="r-size" value={row.size} onChange={set('size')} placeholder="Can't say" options={optionsOf(sizeLabel)} /></Field>
        </>
      )}
      <Field id="r-body" label={early ? 'What did they enjoy? What did they try?' : 'What did you see?'} hint="What happened, not what they might become."><Textarea id="r-body" rows={4} maxLength={4000} value={row.body} onChange={(event) => set('body')(event.target.value)} /></Field>
      <Field id="r-advice" label="What next?"><Choice id="r-advice" value={row.advice} onChange={set('advice')} options={optionsOf(adviceLabel).filter((entry) => !early || entry.value !== 'trial')} /></Field>
      <Button className="min-h-11" disabled={saving || !row.body.trim() || !row.seen || (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 200))} onClick={() => void save(() => addReport({
        prospect_id: prospect.id, seen_on: row.seen, seen_how: row.how, body: row.body.trim(), advice: row.advice, minutes_watched: early ? null : minutes, played_as: early ? null : row.played.trim() || null, size_beside: early ? null : row.size || null,
        on_ball: mark('on_ball'), decisions: mark('decisions'), movement: mark('movement'), response: mark('response'), with_others: mark('with_others'),
      }), 'Report saved').then((ok) => { if (ok) { setRow(blank); setMarks({}); } })}>Save report</Button>
    </div>
  );
}

function ClubAndFamily({ academy, prospect }: { academy: Academy; prospect: Prospect }) {
  const { save, saving } = useSave();
  const today = localDay();
  const saved = { registered: prospect.registered_with ?? '', asked: prospect.club_asked_on ?? '', agreedOn: prospect.club_agreed_on ?? '', agreedBy: prospect.club_agreed_by ?? '', school: prospect.school_told_on ?? '', told: prospect.family_told_on ?? '' };
  const [row, setRow] = useState(saved);
  const [letter, setLetter] = useState<'club' | 'school' | 'parents' | null>(null);
  const { book } = academy;
  const early = isEarly(prospect.age_group, book);
  const set = (key: keyof typeof saved) => (value: string) => setRow((now) => ({ ...now, [key]: value }));
  const agrees = needsAgreement(row.registered, book);
  const club = agrees || row.registered === 'grassroots';
  const theirs = row.registered === 'academy' ? 'academy' : 'club';
  const school = !early && needsSchool(prospect.age_group, book);
  const open = mayContact(row.registered, book);
  const changed = (Object.keys(saved) as (keyof typeof saved)[]).some((key) => saved[key] !== row[key]);
  const by = tellFamilyBy(prospect);
  const day = (key: 'asked' | 'agreedOn' | 'school' | 'told', label: string) => <Field id={`c-${key}`} label={label}><Input id={`c-${key}`} type="date" max={today} className={input} value={row[key]} onChange={(event) => set(key)(event.target.value)} /></Field>;
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Their club and family</h3>
      <Field id="c-registered" label="Registered with"><Choice id="c-registered" value={row.registered} onChange={set('registered')} placeholder="Not known yet" options={optionsOf(registeredLabel)} /></Field>
      {!open ? <p className="text-sm text-destructive">Nobody may contact this player or their family while they are registered there.</p> : null}
      {club ? (
        <>
          <p className="text-sm text-muted-foreground">{agrees ? `Their ${theirs} agrees first, in writing. Only then the parents. Never the child.` : `Speak to the parents, never the child. Their club needs ${book.notice_days} days' written notice before a trial.`}</p>
          <div className="grid gap-3 sm:grid-cols-2">{day('asked', agrees ? `Day you asked their ${theirs}` : 'Day you gave their club notice')}{agrees ? day('agreedOn', `Day their ${theirs} agreed`) : null}</div>
          {agrees ? <Field id="c-by" label="Who agreed there"><Input id="c-by" maxLength={120} className={input} value={row.agreedBy} onChange={(event) => set('agreedBy')(event.target.value)} /></Field> : null}
        </>
      ) : null}
      {school && open ? day('school', `Day you gave their school ${book.notice_days} days' notice`) : null}
      {day('told', 'Day the family was told what you keep about their child')}
      {by ? <p className={`text-sm ${by < today ? 'text-red-300' : 'text-amber-300'}`}>{by < today ? `This was due by ${dayText(by, true)}. Tell them, or delete the record.` : `Tell them by ${dayText(by, true)}.`}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={saving || !changed} onClick={() => void save(() => changeProspect(prospect.id, { registered_with: row.registered || null, club_asked_on: club ? row.asked || null : null, club_agreed_on: agrees ? row.agreedOn || null : null, club_agreed_by: agrees ? row.agreedBy.trim() || null : null, school_told_on: row.school || null, family_told_on: row.told || null }), 'Saved')}>Save</Button>
        {club && open ? <Button variant="outline" className="min-h-11" onClick={() => setLetter('club')}>{row.registered === 'academy' ? 'Letter to their academy' : letterLabel.club}</Button> : null}
        {school && open ? <Button variant="outline" className="min-h-11" onClick={() => setLetter('school')}>{letterLabel.school}</Button> : null}
        {!open || early ? null : <Button variant="outline" className="min-h-11" onClick={() => setLetter('parents')}>{letterLabel.parents}</Button>}
      </div>
      {letter ? <Letter title={letterLabel[letter]} body={letter === 'club' ? clubLetter(academy.name, { ...prospect, registered_with: row.registered || null }, book) : letter === 'school' ? schoolLetter(academy.name, prospect, book) : parentsLetter(academy.name, prospect, matchLimit(academy, book, prospect.age_group), book)} onClose={() => setLetter(null)} /> : null}
    </section>
  );
}

function StageForm({ academy, prospect }: { academy: Academy; prospect: Prospect }) {
  const { save, saving } = useSave();
  const today = localDay();
  const { book } = academy;
  const early = isEarly(prospect.age_group, book);
  const blocks = trialBlocks(prospect, book, today);
  const ready = blocks.length === 0;
  const saved = { stage: prospect.stage, step: prospect.next_step ?? '', decision: prospect.decision_on ?? '', ends: prospect.stage === 'trial' ? (prospect.trial_ends_on ?? '') : trialEnd(today), extended: prospect.trial_extended_on ?? '', contact: prospect.trial_contact ?? '', feedback: prospect.feedback ?? '', given: prospect.feedback_given_on ?? '', again: prospect.look_again_on ?? '' };
  const [row, setRow] = useState(saved);
  const [letter, setLetter] = useState(false);
  const set = (key: keyof typeof saved) => (value: string) => setRow((now) => ({ ...now, [key]: value }));
  const ending = prospect.stage === 'trial' && row.stage !== 'trial' && row.stage !== 'signed';
  const onTrial = prospect.stage === 'trial';
  const lastDay = trialLastDay({ ...prospect, trial_started_on: onTrial ? prospect.trial_started_on : null }, book, today, onTrial && !!row.extended);
  const missing = (row.stage === 'trial' && !(row.ends && row.contact.trim() && (!lastDay || row.ends <= lastDay))) || (ending && !(row.feedback.trim() && row.given));
  const changed = (Object.keys(saved) as (keyof typeof saved)[]).some((key) => saved[key] !== row[key]);
  const stages = (Object.keys(stageLabel) as Stage[]).filter((value) => value === prospect.stage || (early ? value !== 'trial' && value !== 'signed' : value !== 'trial' || ready));
  return (
    <section className="space-y-3">
      <Field id="d-stage" label="Stage" {...(early ? { hint: 'No trials or signings at this age.' } : ready || onTrial ? {} : { hint: `Before a trial: ${blocks.join(' ')}` })}><Choice id="d-stage" value={row.stage} onChange={set('stage')} options={stages.map((value) => ({ value, label: stageLabel[value] }))} /></Field>
      {row.stage === 'trial' ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="d-ends" label="Trial's last day" {...(lastDay ? { hint: `No later than ${dayText(lastDay, true)}.` } : {})}><Input id="d-ends" type="date" {...(lastDay ? { max: lastDay } : {})} className={input} value={row.ends} onChange={(event) => set('ends')(event.target.value)} /></Field>
          <Field id="d-contact" label="Who looks after the family"><Input id="d-contact" maxLength={120} className={input} value={row.contact} onChange={(event) => set('contact')(event.target.value)} /></Field>
          {onTrial && book.trial_extra_weeks && Number(prospect.age_group.slice(1)) <= 16 ? <Field id="d-extended" label={`Day the league allowed ${book.trial_extra_weeks} more weeks`} hint="Ask at least a week before the trial ends."><Input id="d-extended" type="date" max={today} className={input} value={row.extended} onChange={(event) => set('extended')(event.target.value)} /></Field> : null}
        </div>
      ) : null}
      {ending ? (
        <>
          <Field id="d-feedback" label="Feedback for the family" hint="What went well, and one or two things to work on. Tell them in person first."><Textarea id="d-feedback" rows={4} maxLength={2000} value={row.feedback} onChange={(event) => set('feedback')(event.target.value)} /></Field>
          <Field id="d-given" label="Day you told them"><Input id="d-given" type="date" max={today} className={input} value={row.given} onChange={(event) => set('given')(event.target.value)} /></Field>
          <Button variant="outline" className="min-h-11" onClick={() => setLetter(true)}>{letterLabel.feedback}</Button>
        </>
      ) : null}
      {row.stage === 'not_now' ? <Field id="d-again" label="Look again on" hint={`Players grow at different times. This record is kept until ${dayText(prospect.delete_after, true)}.`}><Input id="d-again" type="date" min={today} max={prospect.delete_after} className={input} value={row.again} onChange={(event) => set('again')(event.target.value)} /></Field> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="d-step" label="Next step"><Input id="d-step" maxLength={300} className={input} value={row.step} onChange={(event) => set('step')(event.target.value)} /></Field>
        <Field id="d-decision" label="Decide by"><Input id="d-decision" type="date" className={input} value={row.decision} onChange={(event) => set('decision')(event.target.value)} /></Field>
      </div>
      <Button className="min-h-11" disabled={saving || missing || !changed} onClick={() => void save(() => changeProspect(prospect.id, {
        stage: row.stage as Stage, next_step: row.step.trim() || null, decision_on: row.decision || null,
        ...(row.stage === 'trial' ? { trial_ends_on: row.ends, trial_contact: row.contact.trim(), ...(onTrial ? { trial_extended_on: row.extended || null } : {}) } : {}), ...(ending ? { feedback: row.feedback.trim(), feedback_given_on: row.given } : {}), ...(row.stage === 'not_now' ? { look_again_on: row.again || null } : {}),
      }), 'Saved')}>{saving ? 'Saving…' : 'Save'}</Button>
      {letter ? <Letter title={letterLabel.feedback} body={feedbackLetter(academy.name, { ...prospect, feedback: row.feedback, look_again_on: row.stage === 'not_now' ? row.again || null : null })} onClose={() => setLetter(false)} /> : null}
    </section>
  );
}

function TrialDays({ academy, prospect, days }: { academy: Academy; prospect: Prospect; days: TrialMatch[] }) {
  const { save, saving } = useSave();
  const today = localDay();
  const played = days.filter((entry) => entry.kind === 'match').length;
  const limit = matchLimit(academy, academy.book, prospect.age_group);
  const left = limit === null || played < limit;
  const blank = { kind: left ? 'match' : 'training', day: today, opponent: '', note: '' };
  const [row, setRow] = useState(blank);
  const set = (key: keyof typeof blank) => (value: string) => setRow((now) => ({ ...now, [key]: value }));
  const kind = left ? row.kind : 'training';
  return (
    <section>
      <h3 className="font-semibold">Trial matches: {played}{limit === null ? '' : ` of ${limit}`}. Training: {days.length - played}</h3>
      <p className={`mt-1 text-sm ${left ? 'text-muted-foreground' : 'text-amber-300'}`}>{left ? academy.book.trialists_a_match : 'Every trial match is used. Decide before they play again.'}</p>
      <ul className="mt-2 divide-y divide-border text-sm">{days.map((entry) => <li key={entry.id} className="py-2">{entry.kind === 'match' ? 'Match' : 'Training'}, {dayText(entry.played_on)}{entry.opponent ? ` v ${entry.opponent}` : ''}{entry.note ? <span className="block text-muted-foreground">{entry.note}</span> : null}</li>)}</ul>
      <div className="mt-3 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="t-kind" label="What was it?"><Choice id="t-kind" value={kind} onChange={set('kind')} options={[...(left ? [{ value: 'match', label: 'Match' }] : []), { value: 'training', label: 'Training' }]} /></Field>
          <Field id="t-day" label="Day"><Input id="t-day" type="date" max={today} className={input} value={row.day} onChange={(event) => set('day')(event.target.value)} /></Field>
        </div>
        {kind === 'match' ? <Field id="t-opponent" label="Opponent"><Input id="t-opponent" maxLength={120} className={input} value={row.opponent} onChange={(event) => set('opponent')(event.target.value)} /></Field> : null}
        <Field id="t-note" label="How it went"><Textarea id="t-note" rows={2} maxLength={1000} value={row.note} onChange={(event) => set('note')(event.target.value)} /></Field>
        <Button variant="outline" className="min-h-11" disabled={saving || !row.day} onClick={() => void save(() => addTrialMatch({ prospect_id: prospect.id, kind, played_on: row.day, opponent: kind === 'match' ? row.opponent.trim() || null : null, note: row.note.trim() || null }), 'Added').then((ok) => ok && setRow(blank))}>Add this day</Button>
      </div>
    </section>
  );
}

function Details({ academy, prospect, onClose }: { academy: Academy; prospect: Prospect; onClose: () => void }) {
  const { save, saving } = useSave();
  const [row, setRow] = useState({ name: prospect.name, age: prospect.age_group, birth: prospect.birth_date ?? '', position: prospect.position ?? '', club: prospect.current_club ?? '', found: prospect.found_through ?? '' });
  const set = (key: keyof typeof row) => (value: string) => setRow((now) => ({ ...now, [key]: value }));
  return (
    <Sheet title="Change details" onClose={onClose}>
      <Field id="e-name" label="Name"><Input id="e-name" maxLength={120} className={input} value={row.name} onChange={(event) => set('name')(event.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="e-age" label="Age group"><Choice id="e-age" value={row.age} onChange={set('age')} options={agesFor(academy.book, academy.early_years_enabled || isEarly(prospect.age_group, academy.book)).map((value) => ({ value, label: underText(value) }))} /></Field>
        <Field id="e-birth" label="Date of birth"><Input id="e-birth" type="date" max={localDay()} className={input} value={row.birth} onChange={(event) => set('birth')(event.target.value)} /></Field>
        <Field id="e-position" label="Position"><Input id="e-position" maxLength={80} className={input} value={row.position} onChange={(event) => set('position')(event.target.value)} /></Field>
        <Field id="e-club" label="Current club"><Input id="e-club" maxLength={120} className={input} value={row.club} onChange={(event) => set('club')(event.target.value)} /></Field>
      </div>
      <Field id="e-found" label="How you found them"><Choice id="e-found" value={row.found} onChange={set('found')} placeholder="Not known" options={optionsOf(foundLabel)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !row.name.trim()} onClick={() => void save(() => changeProspect(prospect.id, { name: row.name.trim(), age_group: row.age, birth_date: row.birth || null, position: row.position.trim() || null, current_club: row.club.trim() || null, found_through: row.found || null }), 'Saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

export function PlayerSheet({ academy, prospect, reports, days, head, mayReport, onClose }: { academy: Academy; prospect: Prospect; reports: ScoutReport[]; days: TrialMatch[]; head: boolean; mayReport: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const today = localDay();
  const [removing, setRemoving] = useState(false);
  const [editing, setEditing] = useState(false);
  const { book } = academy;
  const early = isEarly(prospect.age_group, book);
  const does = behaviourText(prospect.age_group);
  const compared = compareReports(reports);
  const next = nextFor(prospect, reports, today, book);
  return (
    <Sheet title={prospect.name} detail={[underText(prospect.age_group), prospect.position, prospect.current_club, prospect.registered_with ? registeredLabel[prospect.registered_with as RegisteredWith] : null].filter(Boolean).join(', ')} onClose={onClose}>
      {head ? (
        <>
          <p className={`rounded-lg p-3 text-sm font-medium ${next.tone === 'bad' ? 'bg-red-500/20 text-red-200' : next.tone === 'warn' ? 'bg-amber-500/20 text-amber-200' : 'bg-secondary'}`}>{next.text}</p>
          <ClubAndFamily key={`club-${prospect.club_agreed_on}-${prospect.club_asked_on}-${prospect.school_told_on}-${prospect.registered_with}-${prospect.family_told_on}`} academy={academy} prospect={prospect} />
          {early ? null : (
            <section>
              <h3 className={heading}>Before a trial</h3>
              <ul>
                {checksFor(prospect.age_group, book).map((check) => (
                  <li key={check.key}>
                    <label className="flex min-h-11 items-center gap-3 text-sm">
                      <input type="checkbox" className="h-5 w-5 shrink-0" checked={!!prospect[check.key]} disabled={saving || prospect.stage === 'trial'} onChange={(event) => void save(() => changeProspect(prospect.id, { [check.key]: event.target.checked ? today : null }), 'Check saved')} />
                      <span className="flex-1">{check.label}</span>
                      {prospect[check.key] ? <span className="text-xs text-muted-foreground">{dayText(prospect[check.key])}</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <StageForm key={`stage-${prospect.stage}-${prospect.trial_extended_on}`} academy={academy} prospect={prospect} />
          {prospect.stage === 'trial' ? <TrialDays academy={academy} prospect={prospect} days={days} /> : null}
          {compared.length > 0 ? (
            <section>
              <h3 className="font-semibold">Side by side</h3>
              <p className="mb-2 text-sm text-muted-foreground">Not a score. Where people saw different things, it's worth another look.</p>
              <ul className="divide-y divide-border text-sm">
                {compared.map((entry) => <li key={entry.behaviour} className="py-2"><span className="flex items-start justify-between gap-3"><span>{does[entry.behaviour]}</span>{entry.differ ? <Tag tone="warn">Talk about this</Tag> : null}</span><span className="block text-muted-foreground">{entry.seen.map((seen) => `${seen.who}: ${seenLabel[seen.value].toLowerCase()}`).join(', ')}</span></li>)}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
      <section>
        <h3 className="font-semibold">{head ? 'Reports' : 'Your reports'}</h3>
        {reports.length === 0 ? <Empty>None yet.</Empty> : null}
        <ul className="divide-y divide-border">
          {reports.map((report) => (
            <li key={report.id} className="py-3 text-sm">
              <p className="whitespace-pre-line">{report.body}</p>
              {behaviours.some((key) => report[key]) ? <ul className="mt-1 text-muted-foreground">{behaviours.filter((key) => report[key]).map((key) => <li key={key}>{does[key]}: {seenLabel[report[key] as keyof typeof seenLabel].toLowerCase()}</li>)}</ul> : null}
              <p className="mt-1 text-xs text-muted-foreground">{[report.author_name, dayText(report.seen_on), seenHowLabel[report.seen_how as SeenHow].toLowerCase(), report.minutes_watched ? `${report.minutes_watched} minutes` : null, report.played_as, report.size_beside ? sizeLabel[report.size_beside as keyof typeof sizeLabel].toLowerCase() : null].filter(Boolean).join(', ')}. {adviceLabel[report.advice as Advice]}</p>
            </li>
          ))}
        </ul>
        {mayReport ? <ReportForm academy={academy} prospect={prospect} /> : null}
      </section>
      {head ? (
        <section className="border-t border-border pt-4 text-sm">
          <p className="text-muted-foreground">{prospect.stage === 'signed' ? 'Signed players are kept.' : `Deleted on ${dayText(prospect.delete_after, true)}.`}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="min-h-11" onClick={() => setEditing(true)}>Change details</Button>
            {prospect.stage === 'signed' ? null : <Button variant="outline" size="sm" className="min-h-11" disabled={saving} onClick={() => void save(() => changeProspect(prospect.id, { delete_after: addDays(today, 365) }), 'Kept for another year')}>Keep for a year from today</Button>}
            <Button variant="outline" size="sm" className="min-h-11 text-destructive" disabled={saving} onClick={() => (removing ? void save(() => removeProspect(prospect.id), 'Player deleted').then((ok) => ok && onClose()) : setRemoving(true))}>{removing ? 'Delete for good' : 'Delete this player'}</Button>
          </div>
        </section>
      ) : null}
      {editing ? <Details academy={academy} prospect={prospect} onClose={() => setEditing(false)} /> : null}
    </Sheet>
  );
}
