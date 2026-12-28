import { Bed, Bus, CircleDot, Coffee, Dumbbell, MapPin, Trophy, Utensils, type LucideIcon } from 'lucide-react';
import { Panel } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { dayText } from '@/lib/academy/rules';
import { clockTime, kindWord, tripDays, type Trip, type TripItem } from '@/lib/trips';

const icons: Record<TripItem['kind'], LucideIcon> = { travel: Bus, match: Trophy, training: Dumbbell, meal: Utensils, stay: Bed, free: Coffee, other: CircleDot };
export const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' });
export const times = (item: TripItem) => `${clockTime(item.startsAt)}${item.endsAt ? ` to ${clockTime(item.endsAt)}` : ''}`;

export function Itinerary({ trip, onAdd, onEdit }: { trip: Trip; onAdd?: (day: string) => void; onEdit?: (item: TripItem) => void }) {
  return (
    <div className="space-y-4">
      {tripDays(trip).map(({ day, items }) => (
        <Panel key={day} title={`${weekday(day)} ${dayText(day)}`} {...(onAdd ? { action: <Button variant="outline" size="sm" onClick={() => onAdd(day)}>Add</Button> } : {})}>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{onAdd ? 'Nothing planned yet.' : 'Nothing listed for this day.'}</p>
          ) : (
            <ol className="divide-y divide-border">
              {items.map((item) => {
                const Icon = icons[item.kind];
                return (
                  <li key={item.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                    <Icon aria-label={kindWord[item.kind]} className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm tabular-nums text-muted-foreground">{times(item)}</p>
                      <p className="font-medium">{item.title}</p>
                      {item.place ? (
                        <a className="inline-flex min-h-8 items-center gap-1 text-sm underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.place)}`}>
                          <MapPin aria-hidden className="h-4 w-4" />
                          {item.place}
                        </a>
                      ) : null}
                      {item.detail ? <p className="whitespace-pre-line text-sm text-muted-foreground">{item.detail}</p> : null}
                    </div>
                    {onEdit ? <Button variant="ghost" size="sm" className="shrink-0" aria-label={`Change ${item.title}`} onClick={() => onEdit(item)}>Change</Button> : null}
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      ))}
    </div>
  );
}

const Call = ({ what, name, phone, address = null }: { what: string; name: string | null; phone: string | null; address?: string | null }) =>
  name || phone || address ? (
    <div>
      <dt className="text-sm text-muted-foreground">{what}</dt>
      <dd className="font-medium">
        {name}
        {phone ? <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="block min-h-8 text-sm font-normal underline underline-offset-4">{phone}</a> : null}
        {address ? <span className="block text-sm font-normal text-muted-foreground">{address}</span> : null}
      </dd>
    </div>
  ) : null;

/** Who to call, where the squad is sleeping, what to pack. */
export function TripFacts({ trip, onEdit }: { trip: Trip; onEdit?: () => void }) {
  const kit = (trip.kitList ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
  const nothing = !trip.officerName && !trip.homeContactName && !trip.stayName && kit.length === 0 && !trip.info;
  return (
    <Panel title="Details" {...(onEdit ? { action: <Button variant="outline" size="sm" onClick={onEdit}>Change</Button> } : {})}>
      {nothing ? <p className="text-sm text-muted-foreground">Add who to call, where you're staying and what to bring.</p> : null}
      <dl className="grid gap-4 sm:grid-cols-3">
        <Call what="Wellbeing officer" name={trip.officerName} phone={trip.officerPhone} />
        <Call what="Contact at home" name={trip.homeContactName} phone={trip.homeContactPhone} />
        <Call what="Staying at" name={trip.stayName} phone={trip.stayPhone} address={trip.stayAddress} />
      </dl>
      {kit.length > 0 ? (
        <div className="mt-5">
          <h3 className="text-sm text-muted-foreground">What to bring</h3>
          <ul className="mt-1 list-disc columns-1 pl-5 sm:columns-2">{kit.map((line, index) => <li key={index}>{line}</li>)}</ul>
        </div>
      ) : null}
      {trip.info ? (
        <div className="mt-5">
          <h3 className="text-sm text-muted-foreground">Good to know</h3>
          <p className="mt-1 whitespace-pre-line">{trip.info}</p>
        </div>
      ) : null}
    </Panel>
  );
}
