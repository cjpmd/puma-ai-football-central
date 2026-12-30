import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import { Bell, CheckCircle2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { EnhancedKitAvatar } from '@/components/shared/EnhancedKitAvatar';
import { type ReplyCount, useForecast } from '@/hooks/useEventDetails';
import { isGathering } from '@/lib/gatherings';
import { headlineOf, isMatch, kindOf, overall, type Outcome, scoresOf, type TeamScore } from '@/lib/event-scores';
import { cn } from '@/lib/utils';
import type { DatabaseEvent } from '@/types/event';
import type { KitDesigns } from '@/types/team';
import { isEventPast } from '@/utils/eventUtils';
import type { UserTeamContext } from '@/utils/teamTimingUtils';
import { CallUpNote } from './CallUpNote';
import { GatheringNote } from './GatheringNote';
import { QuickAvailabilityControls } from './QuickAvailabilityControls';

const BAR: Record<Outcome, string> = { win: 'bg-success', draw: 'bg-muted-foreground', loss: 'bg-destructive' };
const LETTER: Record<Outcome, [string, string]> = { win: ['W', 'Won'], draw: ['D', 'Drew'], loss: ['L', 'Lost'] };

/** The day an event stands on, as a calendar leaf: the month over the number. */
export function DayBlock({ date, large = false }: { date: Date; large?: boolean }) {
  return (
    <div className={cn('shrink-0 self-center text-center font-display', large ? 'w-14' : 'w-11')}>
      <div className={cn('font-semibold uppercase text-muted-foreground', large ? 'text-base leading-5' : 'text-[13px] leading-4')}>{format(date, 'MMM')}</div>
      <div className={cn('font-bold tabular-nums text-foreground', large ? 'text-[44px] leading-[46px]' : 'text-[28px] leading-8')}>{format(date, 'd')}</div>
    </div>
  );
}

/** One team's score, with a letter as well as a colour. */
export function ScoreMark({ score, large = false }: { score: TeamScore; large?: boolean }) {
  const [letter, word] = LETTER[score.outcome];
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className={cn('font-display font-bold tabular-nums text-foreground', large ? 'text-[28px] leading-8' : 'text-xl leading-6')}>{score.ours}–{score.theirs}</span>
      <span className={cn('grid h-6 w-6 place-items-center rounded-[6px] font-display text-[15px] font-bold text-primary-foreground', BAR[score.outcome])}><span aria-hidden>{letter}</span><span className="sr-only">{word}</span></span>
    </span>
  );
}

/** "Today", "Tomorrow" or the day in full. */
export const dayWords = (date: Date) => (isToday(date) ? 'Today' : isTomorrow(date) ? 'Tomorrow' : format(date, 'EEEE d MMMM'));
const short = (time?: string | null) => time?.slice(0, 5) ?? null;

export interface EventCardProps {
  event: DatabaseEvent;
  /** Named where several teams are listed together. */
  team?: string | null | undefined;
  kits?: KitDesigns | null | undefined;
  /** What each team of the match is called, by its number. */
  names?: Record<string, string> | undefined;
  time?: UserTeamContext | undefined;
  /** This person, or their child, was asked to come. */
  asked?: boolean;
  /** For the team's staff. */
  replies?: ReplyCount | undefined;
  actions?: ReactNode;
}

function Replies({ count }: { count: ReplyCount }) {
  const done = count.waiting === 0;
  const Icon = done ? CheckCircle2 : Bell;
  return (
    <span className="flex items-center gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
      <Icon className={cn('h-4 w-4', done ? 'text-success' : 'text-primary')} aria-hidden />
      {[`${count.going} going`, count.not ? `${count.not} can't` : null, count.waiting ? `${count.waiting} to reply` : null].filter(Boolean).join(' · ')}
    </span>
  );
}

/** An event on its own card, as on the phone: its day, a bar in the colour of where it stands, and what it needs next. */
export function EventCard({ event, team, kits, names, time, asked = false, replies, actions }: EventCardProps) {
  const date = parseISO(event.date.slice(0, 10));
  const over = isEventPast(event);
  const scores = scoresOf(event, names);
  const result = overall(scores);
  const kit = isMatch(event) && event.kit_selection ? kits?.[event.kit_selection] : null;
  const start = short(time?.displayTime.start_time ?? event.start_time), meet = short(time?.displayTime.meeting_time ?? event.meeting_time);
  const when = over ? null : [dayWords(date), start].filter(Boolean).join(' at ');
  const side = isMatch(event) && event.is_home !== undefined && event.is_home !== null ? (event.is_home ? 'Home' : 'Away') : null;
  const bar = result ? BAR[result] : over ? 'bg-border' : replies ? (replies.waiting ? 'bg-primary' : 'bg-success') : isMatch(event) || asked ? 'bg-primary' : 'bg-border';
  return (
    <article aria-label={`${headlineOf(event)}, ${format(date, 'd MMMM')}`} className="flex h-full flex-col rounded-lg bg-card p-3">
      <div className="flex flex-1 gap-3">
        <DayBlock date={date} />
        <div className={cn('w-1 shrink-0 self-stretch rounded-full', bar)} />
        <div className="min-w-0 flex-1 self-center">
          <h3 className="truncate text-[17px] font-semibold leading-[22px] text-foreground">{headlineOf(event)}</h3>
          {when ? <p className="text-[15px] leading-5 text-foreground">{when}{meet && meet !== start ? <span className="text-muted-foreground"> · meet {meet}</span> : null}</p> : null}
          <p className="truncate text-[13px] leading-[18px] text-muted-foreground">{[team, isMatch(event) || event.title !== kindOf(event.event_type) ? kindOf(event.event_type) : null, over ? side : (event.location ?? side)].filter(Boolean).join(' · ')}</p>
          <CallUpNote eventId={event.id} className="text-primary" />
          <GatheringNote event={event} details={!over} className="mt-2 space-y-0.5" />
          {scores.length > 1 ? (
            <ul className="mt-2 space-y-1 border-t border-border pt-2">
              {scores.map((score) => <li key={score.teamNumber} className="flex items-center justify-between gap-3 text-[15px]"><span className="truncate">{score.name ?? `Team ${score.teamNumber}`}</span><ScoreMark score={score} /></li>)}
            </ul>
          ) : null}
        </div>
        {scores.length === 1 ? <div className="self-center"><ScoreMark score={scores[0]!} large /></div> : null}
        {over && actions ? <div className="-mr-1 self-center">{actions}</div> : null}
        {kit && !over ? <div className="shrink-0 self-center"><EnhancedKitAvatar design={kit} size="md" /></div> : null}
      </div>
      {asked && !over ? <div className="mt-3"><QuickAvailabilityControls eventId={event.id} labels /></div> : null}
      {/* Hidden when there is nothing this person can do: the buttons decide that for themselves. */}
      {!over && (actions || replies) ? (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-2.5 [&:not(:has(button,svg))]:hidden">
          {replies ? <Replies count={replies} /> : <span />}
          {actions}
        </div>
      ) : null}
    </article>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] leading-[18px] text-muted-foreground">{label}</dt>
      <dd className="font-display text-[34px] font-bold leading-9 tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

/** What is next, given the room of a whole row: when to be there, where, which shirt, and who is coming. */
export function NextEvent({ event, team, kits, time, asked = false, replies, actions }: EventCardProps) {
  const date = parseISO(event.date.slice(0, 10));
  const forecast = useForecast(event);
  const kit = isGathering(event.event_type) ? null : event.kit_selection ? kits?.[event.kit_selection] : isMatch(event) ? kits?.home : null;
  const start = short(time?.displayTime.start_time ?? event.start_time), meet = short(time?.displayTime.meeting_time ?? event.meeting_time), end = short(event.end_time);
  const notes = [event.description, event.notes].map((words) => words?.trim()).filter(Boolean).join('\n');
  return (
    <article aria-label={`Next: ${headlineOf(event)}`} className="overflow-hidden rounded-(--radius-panel) bg-[linear-gradient(115deg,hsl(var(--primary)/0.26),hsl(var(--primary)/0.05)_55%)] bg-card">
      <div className="flex items-center gap-5 p-6">
        <DayBlock date={date} large />
        <div className="w-1 shrink-0 self-stretch rounded-full bg-primary" />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] leading-5 text-muted-foreground">{[dayWords(date), kindOf(event.event_type), team].filter(Boolean).join(' · ')}</p>
          <h3 className="font-display text-[34px] font-bold leading-10 text-foreground">{headlineOf(event)}</h3>
          <p className="text-[15px] leading-5 text-foreground">{[event.location, forecast ? `${Math.round(forecast.temp)}°C, ${forecast.description}` : null].filter(Boolean).join(' · ')}</p>
          <CallUpNote eventId={event.id} className="mt-1 text-primary" />
          <GatheringNote event={event} className="mt-2 max-w-md space-y-0.5" />
        </div>
        <dl className="hidden gap-7 md:flex">
          {meet && meet !== start ? <Fact label="Meet" value={meet} /> : null}
          {start ? <Fact label={isMatch(event) ? 'Kick-off' : 'Start'} value={start} /> : null}
          {end ? <Fact label="Finish" value={end} /> : null}
        </dl>
        {kit ? <div className="hidden shrink-0 lg:block"><EnhancedKitAvatar design={kit} size="lg" /></div> : null}
      </div>
      {notes ? <p className="whitespace-pre-line px-6 pb-4 text-[15px] leading-[22px] text-muted-foreground">{notes}</p> : null}
      {asked ? <div className="px-6 pb-5"><QuickAvailabilityControls eventId={event.id} labels /></div> : null}
      {actions || replies ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-3 [&:not(:has(button,svg))]:hidden">
          {replies ? <Replies count={replies} /> : <span />}
          {actions}
        </div>
      ) : null}
    </article>
  );
}
