import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loaded } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { milestoneLabel } from '@/lib/academy/growing';
import { cornerLabel, dayText, goalStatusLabel, localDay, type Corner, type GoalStatus } from '@/lib/academy/rules';
import { useNavigate, useParams } from '@/lib/router-compat';
import { loadPassport } from '@/services/academyCareService';

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="mt-6"><h2 className="mb-2 text-lg font-bold">{title}</h2>{children}</section>;

/** What a player has worked on, to print or save for a new club, a school or themselves. Holds nothing that wasn't already shared with the family. */
export default function Passport() {
  const { playerId = '' } = useParams<{ playerId: string }>();
  const navigate = useNavigate();
  const read = useQuery({ queryKey: ['family-care', 'passport', playerId], queryFn: () => loadPassport(playerId) });
  return (
    <div className="min-h-dvh bg-white text-black">
      <div className="mx-auto max-w-3xl p-6 print:max-w-none print:p-0">
        <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => navigate(-1)}>Back</button>
          <Button onClick={() => window.print()}>Print or save as PDF</Button>
        </div>
        <Loaded read={read}>
          {(passport) => (
            <>
              {/* The document is the family's own, so it carries the player's full name. */}
              <h1 className="text-3xl font-bold">{passport.name}</h1>
              <p>{[passport.teamName, passport.clubName].filter(Boolean).join(', ')}. Player passport, {dayText(localDay(), true)}</p>
              <Part title="Worked on">
                {passport.goals.length === 0 ? <p>No goals recorded.</p> : <ul className="space-y-1">{passport.goals.map((goal, index) => <li key={index}><strong>{goal.title}</strong>, {cornerLabel[goal.corner as Corner]?.toLowerCase()}. {goalStatusLabel[goal.status as GoalStatus]}, since {dayText(goal.since, true)}</li>)}</ul>}
              </Part>
              {passport.milestones.length ? <Part title="Steps"><ul className="space-y-1">{passport.milestones.map((step, index) => <li key={index}><strong>{milestoneLabel[step.kind]}</strong>{step.detail ? `, ${step.detail}` : ''}. {dayText(step.day, true)}{step.until ? ` to ${dayText(step.until, true)}` : ''}</li>)}</ul></Part> : null}
              {passport.reviews.length ? <Part title="Reviews">{passport.reviews.map((review, index) => <div key={index} className="mb-3 break-inside-avoid"><p className="font-semibold">{dayText(review.on, true)}, with {review.coach}</p><p className="whitespace-pre-line">{review.agreed}</p></div>)}</Part> : null}
              {passport.notes.length ? <Part title="From the coaches">{passport.notes.map((note, index) => <p key={index} className="mb-2 whitespace-pre-line">{note.body} <span className="text-neutral-600">{note.author}, {dayText(note.at, true)}</span></p>)}</Part> : null}
              <p className="mt-8 text-sm text-neutral-600">Injuries, growth and staff-only notes aren't included.</p>
            </>
          )}
        </Loaded>
      </div>
    </div>
  );
}
