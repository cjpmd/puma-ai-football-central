import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { dayText, goalStatusLabel, localDay } from '@/lib/academy/rules';
import { answerInvite, loadFamilyPlan, saveVoice, signAsParent, type FamilyPlan as Plan } from '@/services/academyService';
import { Link } from '@/lib/router-compat';
import { EffortForm } from './EffortForm';
import { FamilyCare } from './FamilyCare';
import { FamilyGrowing } from './FamilyGrowing';
import { ReportConcern } from './ReportConcern';
import { Empty, Field, Loaded, Panel, Sheet, Tag, useSave } from './parts';

function PlanView({ plan, player }: { plan: Plan; player: { id: string; label: string } }) {
  const { save, saving } = useSave();
  const refresh = ['family-plan', player.id];
  const [words, setWords] = useState(plan.nextReview?.myWords ?? '');
  const [reporting, setReporting] = useState(false);
  const next = plan.nextReview;
  return (
    <div className="space-y-5">
      {plan.change ? <div className="rounded-xl bg-warning/15 p-4"><p><strong className="font-semibold">Changed training until {dayText(plan.change.until)}.</strong> {plan.change.what}</p></div> : null}
      {next ? (
        <Panel title={`${next.dueOn < localDay() ? 'Review was due' : 'Next review:'} ${dayText(next.dueOn)}`}>
          <p className="text-sm text-muted-foreground">{[next.time, next.place].filter(Boolean).join(', ') || 'The coach will confirm the time and place.'}</p>
          {next.withParent && plan.isParent ? (
            <Button className="mt-3 min-h-11" variant={next.coming ? 'outline' : 'default'} disabled={saving} onClick={() => void save(() => answerInvite(next.id, !next.coming), next.coming ? "The coach knows you can't make it" : 'The coach knows you are coming', refresh)}>{next.coming ? "You're coming. Change" : "I'll be there"}</Button>
          ) : null}
          <div className="mt-4 space-y-3">
            <Field id="words" label="Anything you'd like the coaches to know before it?"><Textarea id="words" rows={3} maxLength={2000} value={words} onChange={(event) => setWords(event.target.value)} /></Field>
            <Button variant="outline" className="min-h-11" disabled={saving || !words.trim() || words === next.myWords} onClick={() => void save(() => saveVoice(next.id, words), 'Sent to the coaches', refresh)}>Send to the coaches</Button>
          </div>
        </Panel>
      ) : null}
      <Panel title="Working on">
        {plan.goals.length === 0 ? <Empty>No goals have been set yet.</Empty> : <ul className="divide-y divide-border">{plan.goals.map((goal) => <li key={goal.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><span className="font-medium">{goal.title}</span><Tag tone={goal.status === 'achieved' ? 'good' : 'plain'}>{goalStatusLabel[goal.status]}</Tag></li>)}</ul>}
      </Panel>
      <FamilyCare playerId={player.id} goals={plan.goals} />
      <FamilyGrowing playerId={player.id} />
      <Panel title="How a session felt"><EffortForm playerId={player.id} /></Panel>
      {plan.notes.length ? <Panel title="From the coaches"><ul className="divide-y divide-border">{plan.notes.map((note) => <li key={note.id} className="py-3"><p className="whitespace-pre-line">{note.body}</p><p className="mt-1 text-xs text-muted-foreground">{note.author}, {dayText(note.at)}</p></li>)}</ul></Panel> : null}
      {plan.reviews.length ? (
        <Panel title="Past reviews">
          <ul className="divide-y divide-border">
            {plan.reviews.map((review) => (
              <li key={review.id} className="space-y-2 py-3">
                <p className="text-sm font-semibold">{dayText(review.on, true)}, with {review.coach}</p>
                <p className="whitespace-pre-line">{review.agreed}</p>
                {review.parentSigned ? <Tag tone="good">Signed by a parent</Tag> : plan.isParent ? <Button className="min-h-11" disabled={saving} onClick={() => void save(() => signAsParent(review.id), 'Signed', refresh)}>Sign this review</Button> : null}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Button asChild variant="outline" className="min-h-11"><Link to={`/passport/${player.id}`}>Development passport</Link></Button>
      {plan.concernsOpen ? <Button variant="outline" className="min-h-11" onClick={() => setReporting(true)}>Raise a wellbeing concern</Button> : null}
      {reporting ? <Sheet title="Raise a concern" onClose={() => setReporting(false)}><ReportConcern academyId={plan.academyId} about={player} /></Sheet> : null}
    </div>
  );
}

/** A child's academy plan for the player and their family. Draws nothing for a child who isn't in an academy. */
export function FamilyPlan({ player }: { player: { id: string; label: string } }) {
  const read = useQuery({ queryKey: ['family-plan', player.id], queryFn: () => loadFamilyPlan(player.id) });
  if (read.data === null) return <Empty>{player.label} isn't in an academy squad. If they were before, their <Link to={`/passport/${player.id}`} className="underline underline-offset-4">development passport</Link> is still here.</Empty>;
  return <Loaded read={read}>{(plan) => (plan ? <PlanView plan={plan} player={player} /> : null)}</Loaded>;
}
