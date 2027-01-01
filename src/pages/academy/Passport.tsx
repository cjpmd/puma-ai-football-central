import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Choice, Field, Loaded, Panel, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { clipLink, clipTime, lowerIsBetter, milestoneLabel } from '@/lib/academy/growing';
import { byCorner, bySeason, byTest, feet, footLabel, partLabel, partsWith, plot, startsWith, type Foot, type Passport as PassportData, type PassportPart, type TestLine } from '@/lib/academy/passport';
import { cornerLabel, dayText, goalStatusLabel, localDay, type Corner, type GoalStatus } from '@/lib/academy/rules';
import { useNavigate, useParams } from '@/lib/router-compat';
import { loadPassport, savePassportSummary, savePassportWords } from '@/services/academyCareService';

/** The brand's violet, dark enough to read on paper. */
const INK = '#6636c4';
const month = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
const number = (value: number) => value.toLocaleString('en-GB');

const Part = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => (
  <section className="mt-8 break-inside-avoid-page">
    {/* Lines are set as styles: the match pack's print rules box anything whose class names a border. */}
    <h2 className="mb-3 pb-1 font-display text-[22px] font-bold uppercase leading-7" style={{ borderBottom: `2px solid ${INK}` }}>{title}</h2>
    {note ? <p className="-mt-1 mb-3 text-sm text-neutral-600">{note}</p> : null}
    {children}
  </section>
);
const Fact = ({ value, label }: { value: string; label: string }) => (
  <div className="rounded-lg bg-neutral-100 px-4 py-3">
    <dt className="text-sm text-neutral-600">{label}</dt>
    <dd className="text-2xl font-bold tabular-nums">{value}</dd>
  </div>
);
/** A bar that still prints when the browser leaves backgrounds out. */
const Bar = ({ share }: { share: number }) => (
  <svg aria-hidden className="h-2.5 w-full" preserveAspectRatio="none" viewBox="0 0 100 10"><rect width="100" height="10" rx="2" fill="#e5e5e5" /><rect width={Math.max(0, Math.min(1, share)) * 100} height="10" rx="2" fill={INK} /></svg>
);

/** One test over time, against the player's own earlier results and nobody else's. */
function TestChart({ line }: { line: TestLine }) {
  const first = line.points[0]!, last = line.points.at(-1)!;
  const lower = lowerIsBetter(line.test);
  const change = Math.round((last.value - first.value) * 100) / 100;
  const dots = plot(line.points, 260, 90, 10);
  return (
    <figure className="break-inside-avoid rounded-lg border border-neutral-300 p-4">
      <figcaption>
        <span className="font-semibold">{line.test}</span>
        <span className="block text-2xl font-bold tabular-nums">{last.value} {line.unit}</span>
        <span className="text-sm text-neutral-600">{line.points.length === 1 ? dayText(last.day, true) : change === 0 ? `The same as ${dayText(first.day, true)}` : `${Math.abs(change)} ${line.unit} ${change < 0 === lower ? 'better' : lower ? 'slower' : 'lower'} than ${dayText(first.day, true)}`}</span>
      </figcaption>
      {line.points.length > 1 ? (
        <>
          <svg role="img" aria-label={line.points.map((point) => `${dayText(point.day, true)}: ${point.value} ${line.unit}`).join('. ')} viewBox="0 0 260 90" className="mt-2 w-full">
            <polyline points={dots.map((dot) => `${dot.x},${dot.y}`).join(' ')} fill="none" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
            {dots.map((dot, at) => <circle key={at} cx={dot.x} cy={dot.y} r="4" fill={INK} />)}
          </svg>
          <p className="flex justify-between text-sm tabular-nums text-neutral-600"><span>{first.value}, {month(first.day)}</span><span>{last.value}, {month(last.day)}</span></p>
          {lower ? <p className="text-sm text-neutral-600">Lower is faster.</p> : null}
        </>
      ) : null}
    </figure>
  );
}

/** The page itself, on white, with only the parts that were chosen. */
function Sheet({ passport, parts }: { passport: PassportData; parts: PassportPart[] }) {
  const shows = (part: PassportPart) => parts.includes(part);
  const seasons = bySeason(passport), now = seasons[0];
  const most = Math.max(...seasons.map((season) => season.minutes), 1);
  const achieved = passport.goals.filter((goal) => goal.status === 'achieved').length;
  const facts = [
    ...(shows('played') && now ? [{ value: number(now.matches), label: `Matches, ${now.label}` }, { value: number(now.minutes), label: `Minutes, ${now.label}` }] : []),
    ...(shows('goals') ? [{ value: String(achieved), label: achieved === 1 ? 'Goal achieved' : 'Goals achieved' }] : []),
  ];
  const line = [passport.ageGroup, shows('played') && now?.positions.length ? now.positions.join(', ') : null, shows('about') && passport.foot ? footLabel[passport.foot] : null].filter(Boolean).join(' · ');
  return (
    <article className="mx-auto max-w-3xl bg-white p-6 text-black sm:rounded-xl sm:p-10 print:max-w-none print:rounded-none print:p-0">
      <header className="flex items-start gap-5">
        {shows('photo') && passport.photoUrl ? <img src={passport.photoUrl} alt="" className="h-28 w-28 shrink-0 rounded-xl object-cover" /> : null}
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: INK }}>Development passport</p>
          {/* The document is the family's own, so it carries the player's full name. */}
          <h1 className="break-words font-display text-4xl font-bold uppercase leading-tight">{passport.name}</h1>
          <p className="text-lg">{[passport.teamName, passport.clubName].filter(Boolean).join(', ')}</p>
          {line ? <p className="text-neutral-600">{line}</p> : null}
        </div>
      </header>
      {facts.length ? <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3">{facts.map((fact) => <Fact key={fact.label} {...fact} />)}</dl> : null}
      {shows('about') && (passport.about || passport.likesToPlay) ? <Part title="In their own words">{passport.about ? <p className="whitespace-pre-line text-lg">{passport.about}</p> : null}{passport.likesToPlay ? <p className="mt-2">Likes to play: {passport.likesToPlay}</p> : null}</Part> : null}
      {shows('summary') ? <Part title="From the academy"><p className="whitespace-pre-line">{passport.summary}</p><p className="mt-1 text-sm text-neutral-600">{[passport.summaryBy, passport.summaryAt && dayText(passport.summaryAt, true)].filter(Boolean).join(', ')}</p></Part> : null}
      {shows('goals') ? (
        <Part title="Development" note="Goals set with the coaches, and how many have been achieved in each area.">
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2 print:grid-cols-2">
            {byCorner(passport.goals).map((area) => <li key={area.corner}><p className="flex justify-between"><span className="font-semibold">{cornerLabel[area.corner]}</span><span className="tabular-nums text-neutral-600">{area.achieved} of {area.worked}</span></p><Bar share={area.achieved / area.worked} /></li>)}
          </ul>
          <ul className="mt-5 divide-y divide-neutral-200">
            {passport.goals.map((goal, at) => <li key={at} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2"><span><strong className="font-semibold">{goal.title}</strong><span className="text-neutral-600">, {cornerLabel[goal.corner as Corner]?.toLowerCase()}</span></span><span className="text-sm text-neutral-600">{goalStatusLabel[goal.status as GoalStatus]}, {goal.status === 'achieved' ? dayText(goal.changed, true) : `since ${dayText(goal.since, true)}`}</span></li>)}
          </ul>
        </Part>
      ) : null}
      {shows('played') ? (
        <Part title="Matches and minutes" note="Matches where playing time was recorded.">
          <table className="w-full text-left">
            <thead className="text-sm text-neutral-600"><tr><th scope="col" className="py-1 pr-3 font-medium">Season</th><th scope="col" className="py-1 pr-3 font-medium">Squad and positions</th><th scope="col" className="py-1 pr-3 text-right font-medium">Matches</th><th scope="col" className="w-1/3 py-1 text-right font-medium">Minutes</th></tr></thead>
            <tbody>
              {seasons.map((season) => (
                <tr key={season.season} className="align-top" style={{ borderTop: '1px solid #e5e5e5' }}>
                  <th scope="row" className="py-2 pr-3 font-semibold">{season.label}</th>
                  <td className="py-2 pr-3">{season.teams.join(', ')}{season.positions.length ? <span className="block text-sm text-neutral-600">{season.positions.join(', ')}</span> : null}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{number(season.matches)}</td>
                  <td className="py-2 text-right tabular-nums">{number(season.minutes)}<Bar share={season.minutes / most} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Part>
      ) : null}
      {shows('tests') ? <Part title="Fitness tests" note="Compared only with their own earlier results."><div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">{byTest(passport.tests).map((test) => <TestChart key={test.test} line={test} />)}</div></Part> : null}
      {shows('steps') ? <Part title="Steps towards the first team"><ul className="space-y-1">{passport.milestones.map((step, at) => <li key={at}><strong className="font-semibold">{milestoneLabel[step.kind]}</strong>{step.detail ? `, ${step.detail}` : ''}. {dayText(step.day, true)}{step.until ? ` to ${dayText(step.until, true)}` : ''}</li>)}</ul></Part> : null}
      {shows('clips') ? <Part title="Video clips"><ul className="space-y-2">{passport.clips.map((clip) => { const link = clipLink(clip.url, clip.startsAt); return <li key={clip.id} className="break-inside-avoid"><a href={link} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">{clip.title}</a><span className="text-neutral-600">, {clip.goal}{clip.startsAt ? `, from ${clipTime(clip.startsAt)}` : ''}</span><span className="hidden break-all text-sm text-neutral-600 print:block">{link}</span></li>; })}</ul></Part> : null}
      {shows('reviews') ? <Part title="Reviews">{passport.reviews.map((review, at) => <div key={at} className="mb-3 break-inside-avoid"><p className="font-semibold">{[dayText(review.on, true), review.coach && `with ${review.coach}`].filter(Boolean).join(', ')}</p><p className="whitespace-pre-line">{review.agreed}</p></div>)}</Part> : null}
      {shows('notes') ? <Part title="From the coaches">{passport.notes.map((note, at) => <p key={at} className="mb-2 whitespace-pre-line break-inside-avoid">{note.body} <span className="text-neutral-600">{note.author}, {dayText(note.at, true)}</span></p>)}</Part> : null}
      <p className="mt-8 text-sm text-neutral-600">Printed {dayText(localDay(), true)}. This is a record of development, not a registration document. Injuries, growth and staff-only notes are never included.</p>
    </article>
  );
}

function Words({ playerId, passport }: { playerId: string; passport: PassportData }) {
  const { save, saving } = useSave();
  const [about, setAbout] = useState(passport.about ?? '');
  const [foot, setFoot] = useState<Foot | ''>(passport.foot ?? '');
  const [likes, setLikes] = useState(passport.likesToPlay ?? '');
  const same = about === (passport.about ?? '') && foot === (passport.foot ?? '') && likes === (passport.likesToPlay ?? '');
  return (
    <Panel title="Your words">
      <div className="space-y-4">
        <Field id="pp-about" label="About me as a player" hint="What you enjoy, what you're good at and what you're working on. Leave out your address, school and phone number. Your coaches can read it."><Textarea id="pp-about" rows={4} maxLength={1000} value={about} onChange={(event) => setAbout(event.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="pp-foot" label="Strongest foot"><Choice id="pp-foot" value={foot} onChange={(value) => setFoot(value as Foot | '')} placeholder="Not said" options={feet.map((value) => ({ value, label: footLabel[value] }))} /></Field>
          <Field id="pp-likes" label="Where I like to play"><Input id="pp-likes" className="h-11 text-base" maxLength={120} value={likes} onChange={(event) => setLikes(event.target.value)} /></Field>
        </div>
        <Button variant="outline" className="min-h-11" disabled={saving || same} onClick={() => void save(() => savePassportWords(playerId, { about, foot, likes }), 'Saved', ['family-care', 'passport', playerId])}>Save my words</Button>
      </div>
    </Panel>
  );
}

function Closing({ playerId, passport }: { playerId: string; passport: PassportData }) {
  const { save, saving } = useSave();
  const [summary, setSummary] = useState(passport.summary ?? '');
  return (
    <Panel title="Closing summary">
      <div className="space-y-4">
        <Field id="pp-summary" label="What should the next club know?" hint="Write it before they leave the squad. The family sees it as soon as you save. Leave out injuries, growth and anything private."><Textarea id="pp-summary" rows={4} maxLength={2000} value={summary} onChange={(event) => setSummary(event.target.value)} /></Field>
        <Button variant="outline" className="min-h-11" disabled={saving || summary === (passport.summary ?? '')} onClick={() => void save(() => savePassportSummary(playerId, summary), summary.trim() ? 'Saved. The family can see it' : 'Taken away', ['family-care', 'passport', playerId])}>Save the summary</Button>
      </div>
    </Panel>
  );
}

function Whole({ playerId, passport }: { playerId: string; passport: PassportData }) {
  // What was unticked, so that a part filled in on this page shows at once.
  const [left, setLeft] = useState<PassportPart[]>(() => partsWith(passport).filter((part) => !startsWith(passport).includes(part)));
  const has = partsWith(passport), parts = has.filter((part) => !left.includes(part));
  return (
    <>
      <div className="mx-auto mb-6 max-w-3xl space-y-4 px-4 sm:px-0 print:hidden">
        <Panel title="What to include" action={<Button className="min-h-11" onClick={() => window.print()}>Print or save as PDF</Button>}>
          <p className="mb-3 text-sm text-muted-foreground">Choose for each person you give it to. Nothing is sent from here.</p>
          <div className="grid gap-x-6 sm:grid-cols-2">
            {has.map((part) => <label key={part} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-primary" checked={!left.includes(part)} onChange={(event) => setLeft((before) => (event.target.checked ? before.filter((entry) => entry !== part) : [...before, part]))} />{partLabel[part]}</label>)}
          </div>
          {has.includes('clips') ? <p className="mt-2 text-sm text-muted-foreground">Check what a video shows before you include it. Other children may be in it.</p> : null}
        </Panel>
        {passport.mayWrite ? <Words playerId={playerId} passport={passport} /> : null}
        {passport.maySum ? <Closing playerId={playerId} passport={passport} /> : null}
      </div>
      <Sheet passport={passport} parts={parts} />
    </>
  );
}

/** Who a player is, what they have played and how they have come on, to print or save for a new club, a school or themselves. Holds nothing that wasn't already shared with the family. */
export default function Passport() {
  const { playerId = '' } = useParams<{ playerId: string }>();
  const navigate = useNavigate();
  const read = useQuery({ queryKey: ['family-care', 'passport', playerId], queryFn: () => loadPassport(playerId) });
  return (
    <div className="min-h-dvh py-4 sm:py-8 print:min-h-0 print:bg-white print:p-0">
      <style>{'@page { size: A4; margin: 14mm; } @media print { html, body { background: #fff !important; color-scheme: light !important; } html body #root > div, html body #root article { border: 0 !important; } }'}</style>
      <div className="mx-auto max-w-3xl px-4 pb-4 sm:px-0 print:hidden"><button type="button" className="min-h-11 underline underline-offset-4" onClick={() => navigate(-1)}>Back</button></div>
      <Loaded read={read}>{(passport) => <Whole playerId={playerId} passport={passport} />}</Loaded>
    </div>
  );
}
