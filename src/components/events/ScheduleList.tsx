import { differenceInCalendarWeeks, format, parseISO } from 'date-fns';
import { type ReactNode, useMemo, useState } from 'react';

import { SectionHeading } from '@/components/layout/PageHeader';
import { useRunsTeam } from '@/components/training/useTrainingPlayers';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useEventDetails, useReplyCounts } from '@/hooks/useEventDetails';
import type { DatabaseEvent } from '@/types/event';
import { isEventPast } from '@/utils/eventUtils';
import { type EventAction, EventActionButtons } from './EventActionButtons';
import { EventCard, type EventCardProps, NextEvent } from './EventCard';

/** Cards drawn before "Show more": a club's season runs to well over a thousand events. */
const AT_ONCE = 24;

const byTime = (a: DatabaseEvent, b: DatabaseEvent) => `${a.date.slice(0, 10)} ${a.start_time ?? ''}`.localeCompare(`${b.date.slice(0, 10)} ${b.start_time ?? ''}`) || a.id.localeCompare(b.id);
export const comingUp = (events: DatabaseEvent[]) => events.filter((event) => !isEventPast(event)).sort(byTime);
export const alreadyPlayed = (events: DatabaseEvent[]) => events.filter((event) => isEventPast(event)).sort(byTime).reverse();

/** "This week", "Next week", then the month. */
function headingFor(date: string) {
  const day = parseISO(date.slice(0, 10)), weeks = differenceInCalendarWeeks(day, new Date(), { weekStartsOn: 1 });
  return weeks === 0 ? 'This week' : weeks === 1 ? 'Next week' : format(day, day.getFullYear() === new Date().getFullYear() ? 'MMMM' : 'MMMM yyyy');
}

/** Everything a card needs to say about these events, read once for all of them. */
export function useEventCards(events: DatabaseEvent[], onAction: (action: EventAction, event: DatabaseEvent) => void): (event: DatabaseEvent) => EventCardProps {
  const { teams, allTeams } = useAuth();
  const runs = useRunsTeam();
  const { teamNames, times, asked } = useEventDetails(events);
  const counts = useReplyCounts(events.filter((event) => runs?.(event.team_id) && !isEventPast(event)).map((event) => event.id));
  const mine = allTeams.length ? allTeams : teams;
  return (event) => {
    const team = mine.find((entry) => entry.id === event.team_id) ?? teams.find((entry) => entry.id === event.team_id);
    return {
      event,
      team: mine.length > 1 ? team?.name : null,
      kits: team?.kitDesigns,
      names: teamNames[event.id],
      time: times[event.id],
      asked: asked.has(event.id),
      replies: counts[event.id],
      actions: <EventActionButtons event={event} over={isEventPast(event)} quiet={isEventPast(event)} onAction={onAction} />,
    };
  };
}

/** Events as cards. What is coming starts with the next one on its own, then goes week by week; what is over goes back month by month. */
export function ScheduleList({ events, when, onAction }: { events: DatabaseEvent[]; when: 'coming' | 'over'; onAction: (action: EventAction, event: DatabaseEvent) => void }) {
  const [most, setMost] = useState(AT_ONCE);
  const listed = useMemo(() => (when === 'coming' ? comingUp(events) : alreadyPlayed(events)), [events, when]);
  const shown = useMemo(() => listed.slice(0, most), [listed, most]);
  const card = useEventCards(shown, onAction);
  const next = when === 'coming' ? shown[0] : undefined;
  const groups: { heading: string; events: DatabaseEvent[] }[] = [];
  for (const event of next ? shown.slice(1) : shown) {
    const heading = headingFor(event.date), last = groups.at(-1);
    if (last?.heading === heading) last.events.push(event); else groups.push({ heading, events: [event] });
  }
  return (
    <div className="space-y-8">
      {next ? <section aria-label="Next"><NextEvent {...card(next)} /></section> : null}
      {groups.map((group) => (
        <section key={group.heading} aria-label={group.heading}>
          <SectionHeading>{group.heading}</SectionHeading>
          <EventGrid>{group.events.map((event) => <EventCard key={event.id} {...card(event)} />)}</EventGrid>
        </section>
      ))}
      {listed.length > most ? <Button variant="outline" onClick={() => setMost((now) => now + AT_ONCE)}>Show more ({listed.length - most} left)</Button> : null}
    </div>
  );
}

export const EventGrid = ({ children }: { children: ReactNode }) => <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{children}</div>;
