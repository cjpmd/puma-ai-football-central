import { parseISO } from 'date-fns';

import { DayBlock } from '@/components/events/EventCard';
import { SectionHeading } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { useTrips } from '@/hooks/useTrips';
import { dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { owedOn, type TripRow } from '@/lib/trips';
import { cn } from '@/lib/utils';

export const tripDates = (trip: TripRow) => (trip.starts_on === trip.ends_on ? dayText(trip.starts_on, true) : `${dayText(trip.starts_on)} to ${dayText(trip.ends_on, true)}`);

const nameOf = (trip: TripRow, own: TripRow['own'][number]) => shownName({ id: own.player_id, name: own.name, team_id: trip.team_id });

/** Where the replies stand: for the family's own players first, then for staff. */
function standing(trip: TripRow): string | null {
  if (trip.status === 'draft') return 'Not shared with families yet';
  const own = trip.own.filter((player) => player.going !== null).map((player) => `${nameOf(trip, player)} is ${player.going ? 'going' : 'not going'}`);
  const team = trip.runs && trip.waiting > 0 && trip.ends_on >= localDay() ? `${trip.waiting} still to reply` : null;
  return [...own, team].filter(Boolean).join(' · ') || null;
}

/** A trip as it stands among events. A player who needs a reply has a button that opens the form for it. */
export function TripCard({ trip, className }: { trip: TripRow; className?: string }) {
  const owed = owedOn(trip, localDay());
  const by = trip.own[0]?.reply_by;
  const state = standing(trip);
  return (
    <article aria-label={`Trip: ${trip.name}, ${tripDates(trip)}`} className={cn('flex h-full flex-col rounded-lg bg-card p-3', className)}>
      <div className="flex flex-1 gap-3">
        <DayBlock date={parseISO(trip.starts_on)} />
        <div className="w-1 shrink-0 self-stretch rounded-full bg-kind-trip" />
        <div className="min-w-0 flex-1 self-center">
          <h3 className="truncate text-[17px] font-semibold leading-[22px] text-foreground">
            <Link to={`/trips/${trip.id}`} className="rounded underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">{trip.name}</Link>
          </h3>
          <p className="text-[15px] leading-5 text-foreground">{tripDates(trip)}</p>
          <p className="truncate text-[13px] leading-[18px] text-muted-foreground">{['Trip', trip.destination, trip.team_name].join(' · ')}</p>
          {state ? <p className="text-[13px] leading-[18px] text-muted-foreground">{state}</p> : null}
        </div>
      </div>
      {owed.length ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-[15px] leading-5">Is {owed.map((player) => nameOf(trip, player)).join(' or ')} going?{by ? <span className="text-muted-foreground"> Reply by {dayText(by)}.</span> : null}</p>
          <Button asChild className="min-h-11"><Link to={`/trips/${trip.id}`}>Reply</Link></Button>
        </div>
      ) : null}
    </article>
  );
}

/** Trips waiting for this person's reply, above everything else. Nothing when there are none. */
export function TripReplies() {
  const { data } = useTrips();
  const today = localDay();
  const owed = (data?.trips ?? []).filter((trip) => owedOn(trip, today).length > 0).reverse();
  if (owed.length === 0) return null;
  return (
    <section aria-label="Trips needing a reply">
      <SectionHeading>{owed.length === 1 ? 'A trip needs your reply' : 'Trips need your reply'}</SectionHeading>
      <div className="grid gap-3 md:grid-cols-2">{owed.map((trip) => <TripCard key={trip.id} trip={trip} />)}</div>
    </section>
  );
}
