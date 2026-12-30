import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { headlineOf, isMatch, overall, scoresOf } from '@/lib/event-scores';
import { cn } from '@/lib/utils';
import type { DatabaseEvent } from '@/types/event';
import type { EventAction } from './EventActionButtons';
import { EventCard } from './EventCard';
import { useEventCards } from './ScheduleList';

const week = { weekStartsOn: 1 } as const;
const MOST = 3;
const colours = { win: 'bg-success', draw: 'bg-muted-foreground', loss: 'bg-destructive' };

/** A month on a wall calendar, from Monday. Pressing a day opens what is on it. */
export function MonthView({ events, onAction }: { events: DatabaseEvent[]; onAction: (action: EventAction, event: DatabaseEvent) => void }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [open, setOpen] = useState<string | null>(null);
  const days = eachDayOfInterval({ start: startOfWeek(month, week), end: endOfWeek(endOfMonth(month), week) });
  const byDay = useMemo(() => {
    const found = new Map<string, DatabaseEvent[]>();
    for (const event of [...events].sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))) {
      const day = event.date.slice(0, 10);
      found.set(day, [...(found.get(day) ?? []), event]);
    }
    return found;
  }, [events]);
  const onDay = useMemo(() => (open ? (byDay.get(open) ?? []) : []), [open, byDay]);
  const card = useEventCards(onDay, (action, event) => { setOpen(null); onAction(action, event); });
  return (
    <section aria-label={format(month, 'MMMM yyyy')}>
      <div className="mb-4 flex items-center gap-2">
        <h2 aria-live="polite" className="min-w-52 font-display text-[28px] font-bold uppercase leading-8">{format(month, 'MMMM yyyy')}</h2>
        <Button variant="secondary" size="icon" aria-label="Month before" onClick={() => setMonth((now) => addMonths(now, -1))}><ChevronLeft /></Button>
        <Button variant="secondary" size="icon" aria-label="Month after" onClick={() => setMonth((now) => addMonths(now, 1))}><ChevronRight /></Button>
        {isSameMonth(month, new Date()) ? null : <Button variant="ghost" onClick={() => setMonth(startOfMonth(new Date()))}>Today</Button>}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.slice(0, 7).map((day) => <div key={day.toISOString()} className="px-2 pb-1 font-display text-[15px] font-semibold uppercase text-muted-foreground">{format(day, 'EEE')}</div>)}
        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd'), here = byDay.get(key) ?? [], outside = !isSameMonth(day, month);
          const number = <span className={cn('grid h-7 min-w-7 place-items-center self-start rounded-full px-1 font-display text-lg font-bold tabular-nums', isToday(day) ? 'bg-primary text-primary-foreground' : outside ? 'text-muted-foreground/60' : 'text-foreground')}>{format(day, 'd')}</span>;
          if (here.length === 0) return <div key={key} className={cn('flex min-h-28 flex-col rounded-lg p-2', outside ? 'bg-card/30' : 'bg-card/70')}>{number}</div>;
          return (
            <button key={key} type="button" onClick={() => setOpen(key)} aria-label={`${format(day, 'EEEE d MMMM')}: ${here.map(headlineOf).join(', ')}`} className={cn('flex min-h-28 min-w-0 flex-col gap-1 rounded-lg bg-card p-2 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring', outside && 'opacity-60')}>
              {number}
              {here.slice(0, MOST).map((event) => {
                const result = overall(scoresOf(event));
                return (
                  <span key={event.id} className="flex w-full items-center gap-1.5 text-[13px] leading-[18px]">
                    <span className={cn('h-3.5 w-1 shrink-0 rounded-full', result ? colours[result] : isMatch(event) ? 'bg-primary' : 'bg-muted-foreground/50')} />
                    <span className="truncate"><span className="text-muted-foreground">{event.start_time?.slice(0, 5)} </span>{headlineOf(event)}</span>
                  </span>
                );
              })}
              {here.length > MOST ? <span className="text-[13px] leading-[18px] text-primary">{here.length - MOST} more</span> : null}
            </button>
          );
        })}
      </div>
      <Dialog open={open !== null} onOpenChange={(next) => { if (!next) setOpen(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{open ? format(new Date(`${open}T12:00:00`), 'EEEE d MMMM') : ''}</DialogTitle>
            <DialogDescription className="sr-only">What is on this day</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 [&_article]:bg-secondary">{onDay.map((event) => <EventCard key={event.id} {...card(event)} />)}</div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
