import type { ReactNode } from 'react';

import { type DrillBoard, factsOf } from '@/lib/drill-board';
import type { DrillTalk } from '@/lib/drill-voice';

export interface DrillText {
  description: string | null;
  duration_minutes: number | null;
  difficulty_level: string | null;
  age_group: string | null;
  practice_design: string | null;
  how_to_play: string | null;
  coach_tips: string[] | null;
  player_tips: string[] | null;
  variations: string[] | null;
  equipment: string[] | null;
  board: DrillBoard | null;
}

/** What is read out about a drill, besides its moves. */
export const talkOf = (drill: Pick<DrillText, 'description' | 'practice_design' | 'coach_tips'>): DrillTalk => ({ about: drill.description, setUp: drill.practice_design, points: drill.coach_tips });

const LEVELS: Record<string, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

/** Who a drill is for, how long, how many and how much room. */
export const drillFacts = (drill: Pick<DrillText, 'age_group' | 'duration_minutes' | 'difficulty_level' | 'board'>) =>
  [drill.age_group, drill.duration_minutes ? `${drill.duration_minutes} min` : null, ...(drill.board ? factsOf(drill.board) : []), drill.difficulty_level ? (LEVELS[drill.difficulty_level] ?? drill.difficulty_level) : null].filter((one): one is string => !!one);

/** The facts on one line, broken only between them. */
export const factLine = (facts: string[]) => facts.map((fact) => fact.replace(/ /g, '\u00a0')).join(' · ');

const written = (text: string | null) => (text ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
const listed = (items: string[] | null) => (items ?? []).map((line) => line.trim()).filter(Boolean);

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="font-semibold text-white">{title}</h3>
      <div className="text-[15px] leading-relaxed text-white/85">{children}</div>
    </section>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <Part title={title}>
      <ul className="list-disc space-y-1 pl-5 marker:text-muted-foreground">
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </ul>
    </Part>
  );
}

/** A drill in words, in the order a coach needs them: what to bring, how to set up, how it runs, what to say. */
export function DrillWords({ drill }: { drill: DrillText }) {
  const facts = drillFacts(drill);
  const steps = written(drill.how_to_play);
  const setUp = written(drill.practice_design);
  return (
    <div className="space-y-5">
      {facts.length > 0 ? <p className="text-[15px] font-medium text-white">{factLine(facts)}</p> : null}
      {drill.description ? <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-white/85">{drill.description}</p> : null}
      <Points title="What you need" items={listed(drill.equipment)} />
      {setUp.length > 0 ? <Part title="Set-up">{setUp.map((line, index) => <p key={index}>{line}</p>)}</Part> : null}
      {steps.length > 0 ? (
        <Part title="How to play">
          {steps.length > 1 ? <ol className="list-decimal space-y-1 pl-5 marker:text-muted-foreground">{steps.map((line, index) => <li key={index}>{line}</li>)}</ol> : <p>{steps[0]}</p>}
        </Part>
      ) : null}
      <Points title="Coaching points" items={listed(drill.coach_tips)} />
      <Points title="For players" items={listed(drill.player_tips)} />
      <Points title="Easier and harder" items={listed(drill.variations)} />
    </div>
  );
}
