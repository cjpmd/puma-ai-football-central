import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { ClipSheet } from '@/components/academy/ClipSheet';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { availabilityLabel, availabilityNote, injuriesKept, injuryHistory, lookAgainText, type Availability, type InjuryLine } from '@/lib/academy/care';
import { listFor } from '@/lib/academy/curriculum';
import { clipLink } from '@/lib/academy/growing';
import { addDays, audienceLabel, cornerLabel, CORNERS, dayText, goalStatusLabel, GOAL_STATUSES, localDay, type Corner, type GoalStatus, type NoteAudience } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link, useNavigate, useParams } from '@/lib/router-compat';
import { loadAvailability, loadClips, removeClip } from '@/services/academyCareService';
import { loadCoachedSquads, loadCurriculum, type CurriculumTopic } from '@/services/academyCurriculumService';
import { addGoal, addNote, changeTraining, endTrainingChanges, loadInjuryHistory, loadPlayers, loadRecord, planReview, setGoalStatus, type Goal } from '@/services/academyService';

type Open = 'note' | 'goal' | 'change' | 'review' | 'clip' | null;

function NoteSheet({ playerId, name, goals, physio, coach, onClose }: { playerId: string; name: string; goals: Goal[]; physio: boolean; coach: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const [body, setBody] = useState('');
  const [goal, setGoal] = useState('');
  const [audience, setAudience] = useState<NoteAudience>(physio && !coach ? 'medical' : 'staff');
  const choices: NoteAudience[] = physio ? ['family', 'staff', 'medical'] : ['family', 'staff'];
  return (
    <Sheet title={`Note about ${name}`} onClose={onClose}>
      <Field id="note-goal" label="Which goal is it about?">
        <Choice id="note-goal" value={goal} onChange={setGoal} placeholder="Something else" options={goals.map((entry) => ({ value: entry.id, label: entry.title }))} />
      </Field>
      <Field id="note-body" label="What did you see?">
        <Textarea id="note-body" rows={4} maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Who can see it?</legend>
        <div className="flex flex-wrap gap-2">
          {choices.map((choice) => (
            <Button key={choice} type="button" variant={audience === choice ? 'default' : 'outline'} aria-pressed={audience === choice} className="min-h-11" onClick={() => setAudience(choice)}>
              {audienceLabel[choice]}
            </Button>
          ))}
        </div>
        {audience !== 'medical' && physio ? <p className="mt-2 text-xs text-muted-foreground">Coaches read this. Keep injury details to "Physio only".</p> : null}
      </fieldset>
      <Button className="min-h-11 w-full" disabled={saving || !body.trim()} onClick={() => void save(() => addNote(playerId, body, audience, goal || null), 'Note saved').then((ok) => ok && onClose())}>
        {saving ? 'Saving…' : 'Save note'}
      </Button>
    </Sheet>
  );
}

function GoalSheet({ playerId, name, physioOnly, topics, onClose }: { playerId: string; name: string; physioOnly: boolean; topics: CurriculumTopic[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [title, setTitle] = useState('');
  const [corner, setCorner] = useState<Corner>(physioOnly ? 'physical' : 'technical');
  const [topic, setTopic] = useState('');
  const choose = (id: string) => {
    setTopic(id);
    const found = topics.find((entry) => entry.id === id);
    if (!found) return;
    setCorner(found.corner as Corner);
    // Somewhere to start from, unless the coach has written something of their own.
    if (!title.trim() || topics.some((entry) => entry.title === title)) setTitle(found.title);
  };
  return (
    <Sheet title={`New goal for ${name}`} detail="The player and family see their goals, so write it the way you'd say it to them." onClose={onClose}>
      {topics.length ? (
        <Field id="goal-topic" label="From the curriculum">
          <Choice id="goal-topic" value={topic} onChange={choose} placeholder="Something of their own" options={topics.map((entry) => ({ value: entry.id, label: entry.title }))} />
        </Field>
      ) : null}
      <Field id="goal-title" label="What are they working on?">
        <Input id="goal-title" className="h-11 text-base" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>
      {physioOnly ? null : (
        <Field id="goal-corner" label="Part of the game">
          <Choice id="goal-corner" value={corner} onChange={(value) => setCorner(value as Corner)} options={CORNERS.map((value) => ({ value, label: cornerLabel[value] }))} />
        </Field>
      )}
      <Button className="min-h-11 w-full" disabled={saving || !title.trim()} onClick={() => void save(() => addGoal(playerId, title, corner, topic || null), 'Goal added').then((ok) => ok && onClose())}>
        {saving ? 'Saving…' : 'Add goal'}
      </Button>
    </Sheet>
  );
}

function ChangeSheet({ playerId, name, onClose }: { playerId: string; name: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const today = localDay();
  const [what, setWhat] = useState('');
  const [until, setUntil] = useState(addDays(today, 7));
  return (
    <Sheet title={`Change training for ${name}`} detail="Coaches and the family see this. Say what to do differently, not what is wrong." onClose={onClose}>
      <Field id="change-what" label="What changes?" hint="For example: no repeated jumping">
        <Input id="change-what" className="h-11 text-base" maxLength={300} value={what} onChange={(event) => setWhat(event.target.value)} />
      </Field>
      <Field id="change-until" label="Until">
        <Input id="change-until" type="date" className="h-11 text-base" min={today} value={until} onChange={(event) => setUntil(event.target.value)} />
      </Field>
      <Button className="min-h-11 w-full" disabled={saving || !what.trim() || !until} onClick={() => void save(() => changeTraining(playerId, what, until), 'Training changed').then((ok) => ok && onClose())}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </Sheet>
  );
}

function PlanSheet({ playerId, name, academyId, onClose }: { playerId: string; name: string; academyId: string; onClose: () => void }) {
  const { save, saving } = useSave();
  const navigate = useNavigate();
  const [due, setDue] = useState(addDays(localDay(), 21));
  const [time, setTime] = useState('');
  const [place, setPlace] = useState('');
  const [withParent, setWithParent] = useState(true);
  const plan = async () => {
    let id = '';
    if (await save(async () => { id = await planReview({ playerId, dueOn: due, time: time || null, place: place.trim() || null, withParent }); }, 'Review planned')) navigate(`/academy/${academyId}/reviews/${id}`);
  };
  return (
    <Sheet title={`Plan a review for ${name}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field id="review-due" label="Date"><Input id="review-due" type="date" className="h-11 text-base" value={due} onChange={(event) => setDue(event.target.value)} /></Field>
        <Field id="review-time" label="Time"><Input id="review-time" type="time" className="h-11 text-base" value={time} onChange={(event) => setTime(event.target.value)} /></Field>
      </div>
      <Field id="review-place" label="Where"><Input id="review-place" className="h-11 text-base" maxLength={120} value={place} onChange={(event) => setPlace(event.target.value)} /></Field>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={withParent} onChange={(event) => setWithParent(event.target.checked)} />With a parent or guardian</label>
      <Button className="min-h-11 w-full" disabled={saving || !due} onClick={() => void plan()}>{saving ? 'Saving…' : 'Plan review'}</Button>
    </Sheet>
  );
}

function InjuryLines({ lines }: { lines: InjuryLine[] }) {
  return (
    <ul className="divide-y divide-border">
      {lines.map((entry) => (
        <li key={entry.id} className="py-3">
          <p className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{entry.title}</span>{entry.step ? <Tag tone="warn">{entry.step}</Tag> : null}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{entry.when}</p>
          {entry.repeat ? <p className="mt-2 rounded-lg bg-warning/15 p-3 text-sm">{entry.repeat}</p> : null}
          {entry.notes ? <p className="mt-1 whitespace-pre-line text-sm">{entry.notes}</p> : null}
        </li>
      ))}
    </ul>
  );
}
/** Current and past injuries for the physio. Anyone else is told where they are kept, so an empty space isn't read as "never injured". */
function InjuriesPanel({ academyId, history, ready }: { academyId: string; history: ReturnType<typeof injuryHistory> | null; ready: Availability | 'available' | null }) {
  if (!history && ready) {
    return (
      <Panel title="Availability">
        <p className="font-medium">{ready === 'available' ? 'Fully available' : availabilityLabel[ready.stage]}</p>
        <p className="mt-1 text-sm text-muted-foreground">{ready === 'available' ? 'No injury is open with the physio.' : lookAgainText(ready)}</p>
        <p className="mt-4 text-xs text-muted-foreground">{availabilityNote}</p>
      </Panel>
    );
  }
  if (!history) return <Panel title="Injuries"><Empty>{injuriesKept}</Empty></Panel>;
  const { now, before } = history;
  return (
    <Panel title="Injuries" action={<Button asChild variant="outline" size="sm" className="min-h-11"><Link to={`/academy/${academyId}/injuries`}>{now.length ? 'Open in Injuries' : 'Record an injury'}</Link></Button>}>
      <h3 className="text-sm font-semibold">Now</h3>
      {now.length ? <InjuryLines lines={now} /> : <p className="mt-1 text-sm text-muted-foreground">Not injured.</p>}
      <h3 className="mt-5 text-sm font-semibold">Before</h3>
      {before.length ? <InjuryLines lines={before} /> : <p className="mt-1 text-sm text-muted-foreground">None recorded.</p>}
      <p className="mt-4 text-xs text-muted-foreground">Coaches never see these.</p>
    </Panel>
  );
}

function RecordBody({ academy, access }: AcademyContext) {
  const { playerId = '' } = useParams<{ playerId: string }>();
  const { save, saving } = useSave();
  const [open, setOpen] = useState<Open>(null);
  const today = localDay();
  const read = useQuery({
    queryKey: ['academy', academy.id, 'record', playerId],
    queryFn: async () => {
      const [players, record, clips, curriculum, squads, injuries, coming] = await Promise.all([loadPlayers(academy.id), loadRecord(playerId), loadClips(playerId), access.coach ? loadCurriculum(academy.id) : [], access.coach ? loadCoachedSquads(academy.id) : [], access.physio ? loadInjuryHistory(playerId) : null, access.headInPerson && academy.availability_enabled ? loadAvailability(academy.id) : null]);
      const player = players.find((entry) => entry.id === playerId);
      if (!player) throw new Error('not_allowed');
      return { player, clips, curriculum, injuries: injuries && injuryHistory(injuries), ready: coming && (coming.find((entry) => entry.player_id === player.id) ?? ('available' as const)), topics: listFor(curriculum, squads.find((squad) => squad.id === player.team_id)?.age ?? null), ...record };
    },
  });
  const works = access.coach || access.physio;
  return (
    <Loaded read={read}>
      {({ player, goals, notes, reviews, clips, curriculum, topics, injuries, ready }) => {
        const name = shownName(player);
        const planned = reviews.find((review) => !review.coach_signed_at);
        const current = goals.filter((goal) => goal.status !== 'dropped');
        const close = () => setOpen(null);
        return (
          <>
            <PageTitle
              title={name}
              detail={`${player.teamName}, number ${player.squadNumber}`}
              action={
                works ? (
                  <>
                    {access.coach ? <Button asChild variant="ghost" className="min-h-11"><Link to={`/passport/${player.id}`}>Passport</Link></Button> : null}
                    <Button variant="outline" className="min-h-11" onClick={() => setOpen('note')}>Add a note</Button>
                    {planned ? (
                      <Button asChild className="min-h-11"><Link to={`/academy/${academy.id}/reviews/${planned.id}`}>Open review</Link></Button>
                    ) : access.coach ? (
                      <Button className="min-h-11" onClick={() => setOpen('review')}>Plan a review</Button>
                    ) : null}
                  </>
                ) : null
              }
            />
            {player.change ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warning/15 p-4">
                <p><strong className="font-semibold">Changed training until {dayText(player.change.until)}.</strong> {player.change.what}</p>
                {works ? <Button variant="outline" size="sm" className="min-h-11" disabled={saving} onClick={() => void save(() => endTrainingChanges(player.id), 'Back to normal training')}>Back to normal</Button> : null}
              </div>
            ) : null}
            <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
              <Panel title="Working on" action={works ? <Button variant="outline" size="sm" className="min-h-11" onClick={() => setOpen('goal')}>Add a goal</Button> : null}>
                {current.length === 0 ? (
                  <Empty>{access.coach ? 'No goals yet. Two or three is plenty.' : 'No goals you can see.'}</Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {current.map((goal) => (
                      <li key={goal.id} className="flex flex-wrap items-center gap-3 py-3">
                        <div className="min-w-0 flex-1 basis-52">
                          <p className="font-medium">{goal.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {[cornerLabel[goal.corner as Corner], `${notes.filter((note) => note.goal_id === goal.id).length} notes`, curriculum.find((topic) => topic.id === goal.topic_id && topic.title !== goal.title)?.title].filter(Boolean).join(', ')}
                          </p>
                        </div>
                        {works && (access.coach || goal.corner === 'physical') ? (
                          <div className="w-44">
                            <label htmlFor={`status-${goal.id}`} className="sr-only">Progress on {goal.title}</label>
                            <Choice id={`status-${goal.id}`} value={goal.status} onChange={(value) => void save(() => setGoalStatus(goal.id, value as GoalStatus), 'Goal updated')} options={GOAL_STATUSES.map((value) => ({ value, label: goalStatusLabel[value] }))} />
                          </div>
                        ) : (
                          <Tag>{goalStatusLabel[goal.status as GoalStatus]}</Tag>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="Reviews">
                {reviews.length === 0 ? (
                  <Empty>{works ? 'None planned.' : 'Reviews are kept to coaches and the physio.'}</Empty>
                ) : (
                  <ul className="space-y-2">
                    {reviews.map((review) => (
                      <li key={review.id}>
                        <Link to={`/academy/${academy.id}/reviews/${review.id}`} className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-secondary px-3 py-2 text-sm hover:bg-accent">
                          <span>{dayText(review.due_on, true)}</span>
                          {review.coach_signed_at ? <Tag tone="good">{review.parent_signed_at ? 'Signed by both' : 'Signed by coach'}</Tag> : review.due_on < today ? <Tag tone="bad">Overdue</Tag> : <Tag>Next</Tag>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {works ? <Button variant="outline" className="mt-4 min-h-11 w-full" onClick={() => setOpen('change')}>Change their training</Button> : null}
              </Panel>
            </div>
            <InjuriesPanel academyId={academy.id} history={injuries} ready={ready} />
            {access.coach && current.length ? (
              <Panel title="Clips" action={<Button variant="outline" size="sm" className="min-h-11" onClick={() => setOpen('clip')}>Add a clip</Button>}>
                {clips.length === 0 ? <Empty>Link a video that shows what a goal looks like.</Empty> : (
                  <ul className="divide-y divide-border">
                    {clips.map((clip) => (
                      <li key={clip.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        <span className="min-w-0 flex-1 basis-52"><a className="font-medium underline underline-offset-4" href={clipLink(clip.url, clip.starts_at_seconds)} target="_blank" rel="noreferrer">{clip.title}</a><span className="block text-xs text-muted-foreground">{goals.find((goal) => goal.id === clip.goal_id)?.title}</span>{clip.answer ? <span className="mt-1 block">{clip.question} <span className="font-medium">{clip.answer}</span></span> : null}</span>
                        <Tag tone={clip.audience === 'family' ? 'good' : 'plain'}>{audienceLabel[clip.audience as NoteAudience]}</Tag>
                        <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${clip.title}`} onClick={() => void save(() => removeClip(clip.id), 'Clip removed')}>Remove</Button>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            ) : null}
            <Panel title="Notes">
              {notes.length === 0 ? (
                <Empty>No notes yet.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {notes.map((note) => (
                    <li key={note.id} className="py-3">
                      <p className="whitespace-pre-line">{note.body}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {note.author_name}, {dayText(note.created_at)}
                        <Tag tone={note.audience === 'family' ? 'good' : 'plain'}>{audienceLabel[note.audience as NoteAudience]}</Tag>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            {open === 'note' ? <NoteSheet playerId={player.id} name={name} goals={current} physio={access.physio} coach={access.coach} onClose={close} /> : null}
            {open === 'clip' ? <ClipSheet players={[player]} player={player.id} goals={current} onClose={close} /> : null}
            {open === 'goal' ? <GoalSheet playerId={player.id} name={name} physioOnly={!access.coach} topics={topics} onClose={close} /> : null}
            {open === 'change' ? <ChangeSheet playerId={player.id} name={name} onClose={close} /> : null}
            {open === 'review' ? <PlanSheet playerId={player.id} name={name} academyId={academy.id} onClose={close} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function PlayerRecord() {
  return <AcademyShell area="players">{(context) => <RecordBody {...context} />}</AcademyShell>;
}
