import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { addDays, dayText, localDay, stageLabel, type Stage } from '@/lib/academy/rules';
import { addProspect, addReport, addTrialMatch, changeProspect, loadProspects, removeProspect, type Prospect, type ScoutReport, type TrialMatch } from '@/services/academyService';

const AGES = Array.from({ length: 11 }, (_, i) => `U${i + 9}`);
const adviceLabel: Record<string, string> = { trial: 'Offer a trial', watch_again: 'Watch again', not_now: 'Not now' };
const CHECKS = [
  { key: 'registration_checked_on', label: 'Not registered or pre-registered with another academy' },
  { key: 'parents_agreed_on', label: 'Parents agreed to the trial' },
  { key: 'medical_received_on', label: 'Medical details and emergency contact received' },
  { key: 'decision_explained_on', label: 'Parents told how the decision will be made' },
] as const;

function AddSheet({ academyId, onClose }: { academyId: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [birth, setBirth] = useState('');
  const [position, setPosition] = useState('');
  const [club, setClub] = useState('');
  return (
    <Sheet title="Add a player to follow" detail="Kept for 12 months, then deleted unless they sign or you keep them longer." onClose={onClose}>
      <Field id="p-name" label="Name"><Input id="p-name" className="h-11 text-base" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="p-age" label="Age group"><Choice id="p-age" value={age} onChange={setAge} placeholder="Choose" options={AGES.map((value) => ({ value, label: value.replace('U', 'Under ') }))} /></Field>
        <Field id="p-birth" label="Date of birth, if known"><Input id="p-birth" type="date" className="h-11 text-base" max={localDay()} value={birth} onChange={(event) => setBirth(event.target.value)} /></Field>
        <Field id="p-position" label="Position"><Input id="p-position" className="h-11 text-base" value={position} onChange={(event) => setPosition(event.target.value)} /></Field>
        <Field id="p-club" label="Current club"><Input id="p-club" className="h-11 text-base" value={club} onChange={(event) => setClub(event.target.value)} /></Field>
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !name.trim() || !age} onClick={() => void save(() => addProspect({ academy_id: academyId, name: name.trim(), age_group: age, birth_date: birth || null, position: position.trim() || null, current_club: club.trim() || null }), 'Player added').then((ok) => ok && onClose())}>
        {saving ? 'Saving…' : 'Add player'}
      </Button>
    </Sheet>
  );
}

function ProspectSheet({ prospect, reports, matches, limit, head, onClose }: { prospect: Prospect; reports: ScoutReport[]; matches: TrialMatch[]; limit: number; head: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const today = localDay();
  const [body, setBody] = useState('');
  const [advice, setAdvice] = useState('watch_again');
  const [seen, setSeen] = useState(today);
  const [step, setStep] = useState(prospect.next_step ?? '');
  const [decision, setDecision] = useState(prospect.decision_on ?? '');
  const [opponent, setOpponent] = useState('');
  const [removing, setRemoving] = useState(false);
  const ready = CHECKS.every((check) => prospect[check.key]);
  const noLimit = prospect.age_group === 'U11';
  return (
    <Sheet title={prospect.name} detail={[prospect.age_group.replace('U', 'Under '), prospect.position, prospect.current_club].filter(Boolean).join(', ')} onClose={onClose}>
      {head ? (
        <>
          <section>
            <h3 className="mb-2 font-semibold">Before a trial</h3>
            <ul>
              {CHECKS.map((check) => (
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
          <Field id="d-stage" label="Stage" {...(ready ? {} : { hint: 'A trial can start once all four checks are done.' })}>
            <Choice id="d-stage" value={prospect.stage} onChange={(value) => void save(() => changeProspect(prospect.id, { stage: value as Stage }), 'Stage changed')} options={(Object.keys(stageLabel) as Stage[]).filter((value) => value !== 'trial' || ready || prospect.stage === 'trial').map((value) => ({ value, label: stageLabel[value] }))} />
          </Field>
          {prospect.stage === 'trial' ? (
            <section>
              <h3 className="font-semibold">Trial matches: {matches.length}{noLimit ? '' : ` of ${limit}`}</h3>
              <ul className="mt-1 text-sm text-muted-foreground">{matches.map((match) => <li key={match.id}>{dayText(match.played_on)}{match.opponent ? ` v ${match.opponent}` : ''}</li>)}</ul>
              {noLimit || matches.length < limit ? (
                <div className="mt-2 flex gap-2">
                  <label htmlFor="d-opponent" className="sr-only">Opponent</label>
                  <Input id="d-opponent" className="h-11 text-base" placeholder="Opponent" value={opponent} onChange={(event) => setOpponent(event.target.value)} />
                  <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => addTrialMatch(prospect.id, today, opponent.trim() || null), 'Match added').then((ok) => ok && setOpponent(''))}>Add today's match</Button>
                </div>
              ) : (
                <p className="mt-2 text-sm text-amber-300">Every trial match is used. Decide before they play again.</p>
              )}
            </section>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <Field id="d-step" label="Next step"><Input id="d-step" className="h-11 text-base" value={step} onChange={(event) => setStep(event.target.value)} /></Field>
            <Field id="d-decision" label="Decide by"><Input id="d-decision" type="date" className="h-11 text-base" value={decision} onChange={(event) => setDecision(event.target.value)} /></Field>
          </div>
          <Button variant="outline" className="min-h-11" disabled={saving || (step === (prospect.next_step ?? '') && decision === (prospect.decision_on ?? ''))} onClick={() => void save(() => changeProspect(prospect.id, { next_step: step.trim() || null, decision_on: decision || null }), 'Next step saved')}>Save next step</Button>
        </>
      ) : null}
      <section>
        <h3 className="font-semibold">Reports</h3>
        {reports.length === 0 ? <Empty>None yet.</Empty> : null}
        <ul className="divide-y divide-border">
          {reports.map((report) => (
            <li key={report.id} className="py-3 text-sm">
              <p className="whitespace-pre-line">{report.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">{report.author_name}, {dayText(report.seen_on)}. {adviceLabel[report.advice]}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-3">
          <Field id="r-body" label="Add a report"><Textarea id="r-body" rows={3} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="r-seen" label="Seen on"><Input id="r-seen" type="date" className="h-11 text-base" max={today} value={seen} onChange={(event) => setSeen(event.target.value)} /></Field>
            <Field id="r-advice" label="Advice"><Choice id="r-advice" value={advice} onChange={setAdvice} options={Object.entries(adviceLabel).map(([value, label]) => ({ value, label }))} /></Field>
          </div>
          <Button className="min-h-11" disabled={saving || !body.trim() || !seen} onClick={() => void save(() => addReport({ prospect_id: prospect.id, seen_on: seen, body: body.trim(), advice }), 'Report saved').then((ok) => ok && setBody(''))}>Save report</Button>
        </div>
      </section>
      {head ? (
        <section className="border-t border-border pt-4 text-sm">
          <p className="text-muted-foreground">{prospect.stage === 'signed' ? 'Signed players are kept.' : `Deleted on ${dayText(prospect.delete_after, true)}.`}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {prospect.stage === 'signed' ? null : <Button variant="outline" size="sm" className="min-h-11" disabled={saving} onClick={() => void save(() => changeProspect(prospect.id, { delete_after: addDays(today, 365) }), 'Kept for another year')}>Keep for a year from today</Button>}
            <Button variant="outline" size="sm" className="min-h-11 text-red-300" disabled={saving} onClick={() => (removing ? void save(() => removeProspect(prospect.id), 'Player deleted').then((ok) => ok && onClose()) : setRemoving(true))}>{removing ? 'Delete for good' : 'Delete this player'}</Button>
          </div>
        </section>
      ) : null}
    </Sheet>
  );
}

function BirthMonths({ prospects }: { prospects: Prospect[] }) {
  const known = prospects.filter((row) => row.birth_date);
  const quarters = ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec'].map((label, i) => ({ label, count: known.filter((row) => Math.floor((Number(row.birth_date!.slice(5, 7)) - 1) / 3) === i).length }));
  const most = Math.max(1, ...quarters.map((quarter) => quarter.count));
  const early = quarters[0]!.count + quarters[1]!.count;
  return (
    <Panel title="Are we missing late birthdays?">
      {known.length < 8 ? (
        <Empty>This needs dates of birth for at least eight players. You have {known.length}.</Empty>
      ) : (
        <>
          <ul className="space-y-2 text-sm">
            {quarters.map((quarter) => (
              <li key={quarter.label} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-3">
                <span>{quarter.label}</span>
                <span aria-hidden="true" className="h-4 rounded bg-primary" style={{ width: `${(quarter.count / most) * 100}%` }} />
                <span className="text-right font-semibold tabular-nums">{quarter.count}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm">{early} of the {known.length} were born in the first half of the year.</p>
        </>
      )}
    </Panel>
  );
}

function RecruitmentBody({ academy, access }: AcademyContext) {
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [stage, setStage] = useState('');
  const read = useQuery({ queryKey: ['academy', academy.id, 'prospects'], queryFn: () => loadProspects(academy.id) });
  return (
    <Loaded read={read}>
      {({ prospects, reports, matches }) => {
        const shown = prospects.filter((row) => (stage ? row.stage === stage : row.stage !== 'not_now'));
        const open = prospects.find((row) => row.id === openId);
        const played = (id: string) => matches.filter((match) => match.prospect_id === id);
        return (
          <>
            <PageTitle title="Recruitment" detail={access.head ? 'Clubs may not approach a player registered with another academy.' : 'You see the players you added or reported on.'} action={<Button className="min-h-11" onClick={() => setAdding(true)}>Add a player</Button>} />
            <Panel>
              <div className="mb-4 max-w-xs"><label htmlFor="stage" className="sr-only">Stage</label><Choice id="stage" value={stage} onChange={setStage} placeholder="Everyone we're following" options={(Object.keys(stageLabel) as Stage[]).map((value) => ({ value, label: stageLabel[value] }))} /></div>
              {shown.length === 0 ? (
                <Empty>Nobody here yet.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {shown.map((row) => (
                    <li key={row.id}>
                      <button type="button" onClick={() => setOpenId(row.id)} className="flex min-h-14 w-full flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-left hover:bg-accent">
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="block font-medium">{row.name}</span>
                          <span className="block text-xs text-muted-foreground">{[row.age_group.replace('U', 'Under '), row.position, row.current_club].filter(Boolean).join(', ')}</span>
                        </span>
                        <span className="text-sm text-muted-foreground">{reports.filter((report) => report.prospect_id === row.id).length} reports</span>
                        <Tag tone={row.stage === 'trial' && row.age_group !== 'U11' && played(row.id).length >= academy.trial_match_limit - 1 ? 'warn' : 'plain'}>{row.stage === 'trial' ? `Trial, ${played(row.id).length}${row.age_group === 'U11' ? '' : ` of ${academy.trial_match_limit}`} matches` : stageLabel[row.stage as Stage]}</Tag>
                        {row.decision_on ? <span className="text-sm">Decide by {dayText(row.decision_on)}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            {access.head ? <BirthMonths prospects={prospects} /> : null}
            {adding ? <AddSheet academyId={academy.id} onClose={() => setAdding(false)} /> : null}
            {open ? <ProspectSheet key={open.id} prospect={open} reports={reports.filter((report) => report.prospect_id === open.id)} matches={played(open.id)} limit={academy.trial_match_limit} head={access.head} onClose={() => setOpenId(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Recruitment() {
  return <AcademyShell area="recruitment">{(context) => <RecruitmentBody {...context} />}</AcademyShell>;
}
