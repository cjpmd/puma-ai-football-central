import { useState } from 'react';

import { DrillPlayer } from '@/components/training/drill-board/DrillPlayer';
import { Button } from '@/components/ui/button';
import { dress, lineOf } from '@/lib/tactics';
import type { MatchPlan, MatchTactic } from '@/lib/tactics-data';
import { JobLines } from './JobLines';

/** A match's tactics one at a time, as a player or parent sees them. */
export function TacticViewer({ plan, tactics }: { plan: MatchPlan; tactics: MatchTactic[] }) {
  const [at, setAt] = useState(0);
  const index = Math.min(at, tactics.length - 1);
  const tactic = tactics[index];
  if (!tactic) return null;
  const { board, names, mine } = dress(tactic.board, tactic.shape, plan.lineup, plan.kit);
  const own = mine.map((id) => ({ name: names[id] ?? null, line: lineOf(plan.format, tactic.shape!, Number(id.slice(1))) }));
  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div>
        <h2 className="font-display text-[34px] font-bold uppercase leading-9">{tactic.name}</h2>
        {tactic.message ? <p className="mt-1 text-[17px] leading-6">{tactic.message}</p> : null}
      </div>
      <DrillPlayer key={tactic.id} board={board} autoPlay talk={{ about: tactic.message }} tactic={{ names, mine }} />
      <JobLines jobs={tactic.jobs} own={own} />
      {tactics.length > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" className="h-11 px-6" disabled={index === 0} onClick={() => setAt(index - 1)}>Back</Button>
          <p className="text-[15px] text-muted-foreground" aria-live="polite">{index + 1} of {tactics.length}</p>
          <Button className="h-11 px-6" disabled={index === tactics.length - 1} onClick={() => setAt(index + 1)}>Next</Button>
        </div>
      ) : null}
    </div>
  );
}
