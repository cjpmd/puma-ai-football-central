import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { CoachViews } from '@/components/academy/CoachViews';
import { Empty, Field, Loaded, PageTitle, Panel, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { addDays, cornerLabel, dayText, goalStatusLabel, localDay, problemText, type Corner, type GoalStatus } from '@/lib/academy/rules';
import { useToast } from '@/hooks/use-toast';
import { shownName } from '@/lib/playerNames';
import { useNavigate, useParams } from '@/lib/router-compat';
import { draftReview } from '@/services/academyCareService';
import { changeReview, loadPlayers, loadReview, saveVoice, setGoalStatus, signReview } from '@/services/academyService';

const voiceLabel: Record<string, string> = { player: 'Player', parent: 'Parent or guardian', coach: 'Coach', physio: 'Physio', staff: 'Staff' };
const STATUSES: GoalStatus[] = ['started', 'improving', 'on_track', 'achieved'];

function ReviewBody({ academy, access }: AcademyContext) {
  const { reviewId = '' } = useParams<{ reviewId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { save, saving } = useSave();
  const today = localDay();
  const { toast } = useToast();
  const [drafting, setDrafting] = useState(false);
  const [mine, setMine] = useState<string | null>(null);
  const [agreed, setAgreed] = useState<string | null>(null);
  const [next, setNext] = useState(addDays(today, 84));
  const [nextWithParent, setNextWithParent] = useState(true);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'review', reviewId],
    queryFn: async () => {
      const [found, players] = await Promise.all([loadReview(reviewId), loadPlayers(academy.id)]);
      const player = players.find((entry) => entry.id === found.review.player_id);
      if (!player) throw new Error('not_allowed');
      return { ...found, player };
    },
  });
  const draft = async (id: string) => {
    setDrafting(true);
    try {
      const words = await draftReview(id);
      // Anything typed meanwhile wins over the draft.
      setAgreed((now) => (now?.trim() ? now : words));
    } catch (error) {
      toast({ title: 'No draft', description: problemText(error), variant: 'destructive' });
    } finally {
      setDrafting(false);
    }
  };
  const saved = read.data;
  // Words typed but not saved survive the screen reading its data again.
  const dirty = agreed !== null && agreed !== (saved?.review.agreed ?? '');
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return (
    <Loaded read={read}>
      {({ review, goals, voices, player }) => {
        const name = shownName(player);
        const signed = review.coach_signed_at !== null;
        const myVoice = voices.find((voice) => voice.author_id === user?.id);
        const others = voices.filter((voice) => voice.author_id !== user?.id);
        const mineText = mine ?? myVoice?.body ?? '';
        const agreedText = agreed ?? review.agreed ?? '';
        const sign = async () => {
          const ok = await save(async () => {
            if (agreedText !== (review.agreed ?? '')) await changeReview(review.id, { agreed: agreedText.trim() });
            await signReview(review.id, next ? { dueOn: next, withParent: nextWithParent } : null);
          }, 'Signed and shared with the family');
          if (ok) navigate(`/academy/${academy.id}/players/${player.id}`);
        };
        return (
          <>
            <PageTitle
              title={`Review for ${name}`}
              detail={
                signed
                  ? `Signed by ${review.coach_name} on ${dayText(review.coach_signed_at, true)}. ${review.parent_signed_at ? `Signed by ${review.parent_name} on ${dayText(review.parent_signed_at, true)}.` : 'Waiting for a parent to sign.'}`
                  : [`${review.due_on < today ? 'Was due' : 'Due'} ${dayText(review.due_on, true)}`, review.meeting_time?.slice(0, 5), review.place, review.with_parent ? (review.parent_coming_at ? 'a parent is coming' : 'no parent has replied yet') : null].filter(Boolean).join(', ')
              }
            />
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="Views before the meeting">
                {others.length === 0 && (signed || !myVoice) ? <Empty>Nobody has added anything yet.</Empty> : null}
                <ul className="divide-y divide-border">
                  {(signed ? voices : others).map((voice) => (
                    <li key={voice.id} className="py-3">
                      <p className="text-sm font-semibold">{voiceLabel[voice.voice]} <span className="font-normal text-muted-foreground">{voice.voice === 'player' ? '' : voice.author_name}</span></p>
                      <p className="mt-1 whitespace-pre-line">{voice.body}</p>
                    </li>
                  ))}
                </ul>
                {signed ? null : (
                  <div className="mt-3 space-y-3">
                    <Field id="mine" label="Your view" hint="Staff read this. The family sees only what is agreed below.">
                      <Textarea id="mine" rows={3} maxLength={2000} value={mineText} onChange={(event) => setMine(event.target.value)} />
                    </Field>
                    <Button variant="outline" className="min-h-11" disabled={saving || !mineText.trim() || mineText === myVoice?.body} onClick={() => void save(() => saveVoice(review.id, mineText), 'Your view is saved')}>Save your view</Button>
                  </div>
                )}
              </Panel>
              <Panel title="Goals">
                {goals.length === 0 ? <Empty>No goals set yet. Add them on the player's page.</Empty> : null}
                <ul className="space-y-5">
                  {goals.map((goal) => (
                    <li key={goal.id}>
                      <p className="font-medium">{goal.title}</p>
                      <p className="mb-2 text-xs text-muted-foreground">{cornerLabel[goal.corner as Corner]}</p>
                      {signed || !(access.coach || goal.corner === 'physical') ? (
                        <p className="text-sm">{goalStatusLabel[goal.status as GoalStatus]}</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {STATUSES.map((status) => (
                            <Button key={status} type="button" className="min-h-11" variant={goal.status === status ? 'default' : 'outline'} aria-pressed={goal.status === status} disabled={saving} onClick={() => void save(() => setGoalStatus(goal.id, status), 'Goal updated')}>
                              {goalStatusLabel[status]}
                            </Button>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
            {access.coach ? <CoachViews reviewId={review.id} name={name} signed={signed} /> : null}
            <Panel title="What we agreed">
              {signed ? (
                <p className="whitespace-pre-line">{review.agreed}</p>
              ) : access.coach ? (
                <div className="space-y-4">
                  <Field id="agreed" label={`Write this so ${name} would understand it`}>
                    <Textarea id="agreed" rows={4} maxLength={4000} value={agreedText} onChange={(event) => setAgreed(event.target.value)} />
                  </Field>
                  {academy.ai_drafts_enabled ? (
                    <div>
                      <Button variant="outline" className="min-h-11" disabled={saving || drafting || !!agreedText.trim()} onClick={() => void draft(review.id)}>{drafting ? 'Writing a draft…' : 'Draft from goals and notes'}</Button>
                      <p className="mt-2 text-xs text-muted-foreground">{agreedText.trim() ? 'Clear the box to ask for a draft.' : 'It can be wrong. Read every word and change it before you sign.'}</p>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-end gap-4">
                    <Field id="next" label="Next review"><Input id="next" type="date" className="h-11 text-base" min={today} value={next} onChange={(event) => setNext(event.target.value)} /></Field>
                    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={nextWithParent} onChange={(event) => setNextWithParent(event.target.checked)} />With a parent or guardian</label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="min-h-11" disabled={saving || !dirty} onClick={() => void save(() => changeReview(review.id, { agreed: agreedText.trim() || null }), 'Draft saved')}>Save draft</Button>
                    <Button className="min-h-11" disabled={saving || !agreedText.trim()} onClick={() => void sign()}>Sign and share with the family</Button>
                  </div>
                  <p className="text-xs text-muted-foreground">Once you sign, the words can't be changed.</p>
                </div>
              ) : (
                <Empty>The coach writes this.</Empty>
              )}
            </Panel>
          </>
        );
      }}
    </Loaded>
  );
}

export default function ReviewMeeting() {
  return <AcademyShell area="players">{(context) => <ReviewBody {...context} />}</AcademyShell>;
}
