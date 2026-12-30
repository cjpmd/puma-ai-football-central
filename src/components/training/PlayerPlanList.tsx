import { format, parseISO } from 'date-fns';
import { ChevronDown, ChevronRight } from 'lucide-react';

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { shownName } from '@/lib/playerNames';
import { type PlayerPlan, standing } from '@/lib/player-plans';
import { usePlayerPlans } from './usePlayerPlans';
import type { TrainingPlayer } from './useTrainingPlayers';

function detailOf(plans: PlayerPlan[] | undefined): string {
  if (!plans) return 'Training plan';
  if (plans.length === 0) return 'No plan yet';
  const { next, total, lastDone } = standing(plans);
  if (total === 0) return 'No sessions yet';
  return [next ? `Next: ${next.title}` : 'All sessions done', lastDone ? `last done ${format(parseISO(lastDone), 'd MMM')}` : null].filter(Boolean).join(' · ');
}

/** A line for each player: what they do next and how far they are. A squad's players without a plan are folded away. */
export function PlayerPlanList({ players, onOpen }: { players: TrainingPlayer[]; onOpen: (player: TrainingPlayer) => void }) {
  const { data } = usePlayerPlans(players.map((player) => player.id));
  const plansOf = (player: TrainingPlayer) => data?.filter((plan) => plan.playerId === player.id);
  const manyTeams = new Set(players.map((player) => player.team_id)).size > 1;
  const busy = players.filter((player) => player.mine || !data || plansOf(player)!.length > 0);
  const without = players.filter((player) => !busy.includes(player));

  const row = (player: TrainingPlayer) => {
    const plans = plansOf(player);
    const place = plans && plans.length > 0 ? standing(plans) : null;
    return (
      <li key={player.id}>
        <button type="button" onClick={() => onOpen(player)} className="flex min-h-16 w-full items-center gap-4 rounded-lg bg-card px-4 py-3 text-left transition-colors hover:bg-accent">
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className="truncate font-semibold text-white">{shownName(player)}</span>
              {manyTeams && player.teamName ? <span className="truncate text-sm text-muted-foreground">{player.teamName}</span> : null}
            </span>
            <span className="block truncate text-sm text-muted-foreground">{detailOf(plans)}</span>
            {place && place.total > 0 ? (
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-success" style={{ width: `${place.percent}%` }} />
              </span>
            ) : null}
          </span>
          {place && place.total > 0 ? <span className="text-sm tabular-nums text-muted-foreground">{`${place.done} of ${place.total}`}</span> : null}
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-2">
      {busy.length > 0 ? <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">{busy.map(row)}</ul> : <p className="text-muted-foreground">Nobody has a plan yet.</p>}
      {without.length > 0 ? (
        <Collapsible>
          <CollapsibleTrigger className="group flex min-h-11 items-center gap-2 text-muted-foreground hover:text-white">
            {without.length} without a plan
            <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">{without.map(row)}</ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
