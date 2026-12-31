import { ClipboardList, FileText, MoreHorizontal, Pencil, Play, Trash2, Users } from 'lucide-react';

import { MatchTacticsItem } from '@/components/tactics/MatchTacticsLink';
import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useEffectiveRole } from '@/hooks/useEffectiveRole';
import { useTeamPrivacy } from '@/hooks/useTeamPrivacy';
import { isGathering } from '@/lib/gatherings';
import { headlineOf, isMatch } from '@/lib/event-scores';
import type { DatabaseEvent } from '@/types/event';

export type EventAction = 'edit' | 'team' | 'report' | 'plan' | 'gameday' | 'delete';

/**
 * What can be done with an event. The one thing it needs next is a button that says what it does; everything else is
 * in the menu beside it, with Delete last and apart.
 */
export function EventActionButtons({ event, over, quiet = false, onAction }: { event: DatabaseEvent; over: boolean; /** Everything in the menu, for a row with little room. */ quiet?: boolean; onAction: (action: EventAction, event: DatabaseEvent) => void }) {
  const { settings } = useTeamPrivacy(event.team_id);
  const { isRestrictedParent, isRestrictedPlayer } = useEffectiveRole();
  // Changing an event is for whoever runs that very team: a coach elsewhere is a parent here.
  const runs = useRunsTeam()?.(event.team_id) ?? false;
  const match = isMatch(event), training = event.event_type === 'training';
  const seesGameDay = match && !(isRestrictedParent && settings.hideGameDayFromParents) && !(isRestrictedPlayer && settings.hideGameDayFromPlayers);
  // Nobody is picked for a social or a fundraiser.
  const seesTeam = !isGathering(event.event_type) && !(isRestrictedParent && settings.hideSetupFromParents) && !(isRestrictedPlayer && settings.hideSetupFromPlayers);

  const all = [
    ...(match && runs && over ? [{ action: 'report', label: 'Match report', Icon: FileText }] : []),
    ...(training ? [{ action: 'plan', label: 'Session plan', Icon: ClipboardList }] : []),
    ...(seesTeam ? [{ action: 'team', label: runs ? (training ? 'Pick groups' : 'Pick the team') : 'Line-up', Icon: Users }] : []),
    ...(seesGameDay ? [{ action: 'gameday', label: 'Game Day', Icon: Play }] : []),
    ...(runs ? [{ action: 'edit', label: 'Edit', Icon: Pencil }] : []),
  ] as { action: EventAction; label: string; Icon: typeof Users }[];
  if (!all.length && !match) return null;
  const first = quiet ? null : (all[0] ?? null), rest = first ? all.slice(1) : all;
  const what = headlineOf(event);
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {first ? <Button size="sm" variant="outline" onClick={() => onAction(first.action, event)}>{first.label}</Button> : null}
      {match && !runs && !over ? <MatchTacticsItem eventId={event.id} button /> : null}
      {rest.length || runs ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="ghost" className="w-11 px-0 md:w-9" aria-label={`More for ${what}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {rest.map(({ action, label, Icon }) => <DropdownMenuItem key={action} className="min-h-9 gap-2" onSelect={() => onAction(action, event)}><Icon className="h-4 w-4" />{label}</DropdownMenuItem>)}
            {match && runs ? <MatchTacticsItem eventId={event.id} /> : null}
            {runs ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="min-h-9 gap-2 text-destructive focus:text-destructive" onSelect={() => onAction('delete', event)}><Trash2 className="h-4 w-4" />Delete</DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
