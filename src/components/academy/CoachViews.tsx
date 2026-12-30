import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Field, Loaded, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { differenceIn, differenceText, viewAnswerLabel, viewAnswers, type CoachView, type ViewAnswer, type ViewAnswers } from '@/lib/academy/curriculum';
import { cornerLabel, CORNERS, dayText, type Corner } from '@/lib/academy/rules';
import { giveView, loadCoachViews } from '@/services/academyCurriculumService';

function GiveSheet({ reviewId, name, mine, onClose }: { reviewId: string; name: string; mine: CoachView | undefined; onClose: () => void }) {
  const { save, saving } = useSave();
  const [answers, setAnswers] = useState<Partial<ViewAnswers>>(mine?.answers ?? {});
  const [seen, setSeen] = useState(mine?.seen ?? '');
  const left = CORNERS.filter((corner) => !answers[corner]).length;
  return (
    <Sheet title={`Your view of ${name}`} detail="Answer from what you have seen yourself. You read other coaches' views once you save. You can change yours until someone else gives theirs." onClose={onClose}>
      {CORNERS.map((corner) => (
        <fieldset key={corner}>
          <legend className="mb-1.5 text-sm font-medium">{cornerLabel[corner]}</legend>
          <div className="grid grid-cols-2 gap-2">
            {viewAnswers.map((answer: ViewAnswer) => <Button key={answer} type="button" variant={answers[corner] === answer ? 'default' : 'outline'} aria-pressed={answers[corner] === answer} className="h-auto min-h-11 whitespace-normal" onClick={() => setAnswers((now) => ({ ...now, [corner]: answer }))}>{viewAnswerLabel[answer]}</Button>)}
          </div>
        </fieldset>
      ))}
      <Field id="v-seen" label="What have you seen that tells you?" hint="Name a session or a match. Keep health and school details out."><Textarea id="v-seen" rows={4} maxLength={2000} value={seen} onChange={(event) => setSeen(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || left > 0 || !seen.trim()} onClick={() => void save(() => giveView(reviewId, answers as ViewAnswers, seen.trim()), 'Your view is saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : left > 0 ? `${left} still to answer` : 'Save your view'}</Button>
    </Sheet>
  );
}

/** Two or more coaches look at a player separately, then compare. The database keeps each from reading the others first. */
export function CoachViews({ reviewId, name, signed }: { reviewId: string; name: string; signed: boolean }) {
  const [giving, setGiving] = useState(false);
  const read = useQuery({ queryKey: ['academy', 'views', reviewId], queryFn: () => loadCoachViews(reviewId) });
  // Most reviews won't use it, and a finished one can't start.
  if (signed && read.data && read.data.views.length === 0) return null;
  return (
    <Panel title="Coaches' separate views">
      <Loaded read={read}>
        {({ given, others, views }) => {
          const mine = views.find((view) => view.mine);
          return (
            <>
              <p className="text-sm text-muted-foreground">Each coach answers before seeing anyone else's, then you talk about where you differ. Staff only: families never see this.</p>
              {views.length ? (
                <div className="mt-4">
                  <dl>
                    {CORNERS.map((corner: Corner) => {
                      const difference = differenceIn(corner, views);
                      return (
                        <div key={corner} className="grid gap-x-6 gap-y-1.5 border-t border-border py-3 text-sm sm:grid-cols-[14rem_1fr]">
                          <dt className="flex flex-wrap items-center gap-x-3 gap-y-1 self-start font-semibold sm:block">{cornerLabel[corner]}{difference ? <span className="sm:mt-1 sm:block"><Tag tone={difference === 'far' ? 'warn' : 'plain'}>{differenceText[difference]}</Tag></span> : null}</dt>
                          <dd className="grid grid-cols-2 gap-x-4 gap-y-1.5">{views.map((view, at) => <span key={at}><span className="block text-xs text-muted-foreground">{view.mine ? 'You' : view.author}</span>{viewAnswerLabel[view.answers[corner]]}</span>)}</dd>
                        </div>
                      );
                    })}
                  </dl>
                  <ul className="space-y-3 border-t border-border pt-3">{views.map((view, at) => <li key={at} className="text-sm"><p className="font-semibold">{view.mine ? 'You' : view.author} <span className="font-normal text-muted-foreground">{dayText(view.at)}</span></p><p className="mt-0.5 whitespace-pre-line">{view.seen}</p></li>)}</ul>
                </div>
              ) : null}
              {!given && others > 0 && !signed ? <p className="mt-3 text-sm">{others === 1 ? 'Another coach has given their view.' : `${others} other coaches have given their views.`} You can read {others === 1 ? 'it' : 'them'} once you have given yours.</p> : null}
              {given && others === 0 && !signed ? <p className="mt-3 text-sm">Nobody else has given a view yet. Ask another coach who works with {name}.</p> : null}
              {signed || (given && others > 0) ? null : <Button variant="outline" className="mt-4 min-h-11" onClick={() => setGiving(true)}>{given ? 'Change your view' : 'Give your view'}</Button>}
              {giving ? <GiveSheet reviewId={reviewId} name={name} mine={mine} onClose={() => setGiving(false)} /> : null}
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}
