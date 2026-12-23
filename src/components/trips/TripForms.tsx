import { useState, type FormEvent, type ReactNode } from 'react';
import { Choice, Field, Sheet, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { addDays, dayText } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { changeTrip, clockTime, countHeads, itemKinds, kindWord, planOf, tripDays, type Trip, type TripChange, type TripItem, type TripPlan } from '@/lib/trips';

type Go = (event: FormEvent) => void;
const submit = (work: () => void): Go => (event) => {
  event.preventDefault();
  work();
};
export function Tick({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <Checkbox id={id} checked={checked} onCheckedChange={(now) => onChange(now === true)} />
      <span>{children}</span>
    </label>
  );
}
const Pair = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <fieldset className="space-y-4">
    <legend className="pb-1 text-base font-semibold">{title}</legend>
    {children}
  </fieldset>
);

/** Where, when, who is responsible, and what to bring. */
export function PlanForm({ start, saving, button, onSave }: { start: TripPlan; saving: boolean; button: string; onSave: (plan: TripPlan) => void }) {
  const [plan, setPlan] = useState(start);
  const set = (part: Partial<TripPlan>) => setPlan((now) => ({ ...now, ...part }));
  const line = (id: string, label: string, key: 'stayName' | 'stayAddress' | 'stayPhone' | 'officerName' | 'officerPhone' | 'homeContactName' | 'homeContactPhone', max: number, hint?: string) => (
    <Field id={id} label={label} {...(hint ? { hint } : {})}>
      <Input id={id} value={plan[key] ?? ''} maxLength={max} {...(key.endsWith('Phone') ? { type: 'tel' } : {})} onChange={(event) => set({ [key]: event.target.value })} />
    </Field>
  );
  return (
    <form className="space-y-6" onSubmit={submit(() => onSave(plan))}>
      <Part title="Trip">
        <Field id="trip-name" label="Name">
          <Input id="trip-name" required maxLength={120} value={plan.name} placeholder="Easter tournament" onChange={(event) => set({ name: event.target.value })} />
        </Field>
        <Field id="trip-where" label="Where to">
          <Input id="trip-where" required maxLength={200} value={plan.destination} onChange={(event) => set({ destination: event.target.value })} />
        </Field>
        <Pair>
          <Field id="trip-from" label="First day">
            <Input id="trip-from" type="date" required value={plan.startsOn} onChange={(event) => set({ startsOn: event.target.value, ...(event.target.value > plan.endsOn ? { endsOn: event.target.value } : {}) })} />
          </Field>
          <Field id="trip-to" label="Last day">
            <Input id="trip-to" type="date" required min={plan.startsOn} {...(plan.startsOn ? { max: addDays(plan.startsOn, 30) } : {})} value={plan.endsOn} onChange={(event) => set({ endsOn: event.target.value })} />
          </Field>
        </Pair>
        <Tick id="trip-abroad" checked={plan.abroad} onChange={(abroad) => set({ abroad })}>
          This trip is abroad, so ask for passport dates
        </Tick>
        <Field id="trip-reply" label="Reply by">
          <Input id="trip-reply" type="date" max={plan.startsOn} value={plan.replyBy ?? ''} onChange={(event) => set({ replyBy: event.target.value || null })} />
        </Field>
      </Part>
      <Part title="Who to call">
        <Pair>
          {line('trip-officer', 'Wellbeing officer', 'officerName', 120)}
          {line('trip-officer-phone', 'Their phone', 'officerPhone', 40)}
          {line('trip-home', 'Contact at home', 'homeContactName', 120, 'Someone not on the trip, who can reach every family.')}
          {line('trip-home-phone', 'Their phone', 'homeContactPhone', 40)}
        </Pair>
      </Part>
      <Part title="Where you're staying">
        {line('trip-stay', 'Hotel or hostel', 'stayName', 200)}
        <Pair>
          {line('trip-stay-address', 'Address', 'stayAddress', 400)}
          {line('trip-stay-phone', 'Phone', 'stayPhone', 40)}
        </Pair>
      </Part>
      <Part title="For families">
        <Field id="trip-kit" label="What to bring" hint="One thing on each line.">
          <Textarea id="trip-kit" rows={5} maxLength={3000} value={plan.kitList ?? ''} onChange={(event) => set({ kitList: event.target.value })} />
        </Field>
        <Field id="trip-info" label="Anything else they should know">
          <Textarea id="trip-info" rows={4} maxLength={5000} value={plan.info ?? ''} onChange={(event) => set({ info: event.target.value })} />
        </Field>
      </Part>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? 'Saving…' : button}
      </Button>
    </form>
  );
}

/** Saves one change to a trip, then calls back so the page can offer to tell families. */
function useChange(trip: Trip, onSaved: () => void) {
  const { save, saving } = useSave();
  return { saving, change: async (change: TripChange, done: string) => (await save(() => changeTrip(supabase, trip.id, change), done, ['trips'])) && onSaved() };
}

export function PlanSheet({ trip, onClose, onSaved }: { trip: Trip; onClose: () => void; onSaved: () => void }) {
  const { change, saving } = useChange(trip, onSaved);
  return (
    <Sheet title="Trip details" onClose={onClose}>
      <PlanForm start={planOf(trip)} saving={saving} button="Save details" onSave={(plan) => void change({ kind: 'plan', plan }, 'Details saved')} />
    </Sheet>
  );
}

export function ItemSheet({ trip, item, day, onClose, onSaved }: { trip: Trip; item: TripItem | null; day: string; onClose: () => void; onSaved: () => void }) {
  const { change, saving } = useChange(trip, onSaved);
  const [form, setForm] = useState({
    day,
    startsAt: item ? clockTime(item.startsAt) : '',
    endsAt: item?.endsAt ? clockTime(item.endsAt) : '',
    kind: item?.kind ?? ('travel' as TripItem['kind']),
    title: item?.title ?? '',
    place: item?.place ?? '',
    detail: item?.detail ?? '',
  });
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }));
  return (
    <Sheet title={item ? 'Change this' : 'Add to the itinerary'} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={submit(() => void change({ kind: 'item', id: item?.id ?? null, item: { ...form, endsAt: form.endsAt || null } }, item ? 'Changed' : 'Added'))}
      >
        <Field id="item-title" label="What's happening">
          <Input id="item-title" required maxLength={160} value={form.title} placeholder="Coach leaves the training ground" onChange={(event) => set({ title: event.target.value })} />
        </Field>
        <Pair>
          <Field id="item-day" label="Day">
            <Choice id="item-day" value={form.day} onChange={(to) => set({ day: to })} options={tripDays(trip).map((entry) => ({ value: entry.day, label: dayText(entry.day) }))} />
          </Field>
          <Field id="item-kind" label="Type">
            <Choice id="item-kind" value={form.kind} onChange={(kind) => set({ kind: kind as TripItem['kind'] })} options={itemKinds.map((kind) => ({ value: kind, label: kindWord[kind] }))} />
          </Field>
          <Field id="item-from" label="Starts">
            <Input id="item-from" type="time" required value={form.startsAt} onChange={(event) => set({ startsAt: event.target.value })} />
          </Field>
          <Field id="item-to" label="Ends, if you know">
            <Input id="item-to" type="time" value={form.endsAt} onChange={(event) => set({ endsAt: event.target.value })} />
          </Field>
        </Pair>
        <Field id="item-place" label="Where">
          <Input id="item-place" maxLength={300} value={form.place} onChange={(event) => set({ place: event.target.value })} />
        </Field>
        <Field id="item-detail" label="Details">
          <Textarea id="item-detail" rows={3} maxLength={1000} value={form.detail} onChange={(event) => set({ detail: event.target.value })} />
        </Field>
        <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        {item ? (
          <Button type="button" variant="ghost" className="w-full text-destructive" disabled={saving} onClick={() => void change({ kind: 'removeItem', id: item.id }, 'Removed')}>
            Remove from the itinerary
          </Button>
        ) : null}
      </form>
    </Sheet>
  );
}

export function StaffSheet({ trip, person, onClose, onSaved }: { trip: Trip; person: Trip['staff'][number] | null; onClose: () => void; onSaved: () => void }) {
  const { change, saving } = useChange(trip, onSaved);
  const [form, setForm] = useState({ name: person?.name ?? '', job: person?.job ?? '', phone: person?.phone ?? '', firstAider: person?.firstAider ?? false });
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }));
  return (
    <Sheet title={person ? 'Change this' : 'Add someone going'} detail="Families see names and jobs, not phone numbers." onClose={onClose}>
      <form className="space-y-4" onSubmit={submit(() => void change({ kind: 'staff', id: person?.id ?? null, staff: form }, 'Saved'))}>
        <Field id="staff-name" label="Name">
          <Input id="staff-name" required maxLength={120} value={form.name} onChange={(event) => set({ name: event.target.value })} />
        </Field>
        <Field id="staff-job" label="Job on the trip">
          <Input id="staff-job" maxLength={120} value={form.job} placeholder="Head coach" onChange={(event) => set({ job: event.target.value })} />
        </Field>
        <Field id="staff-phone" label="Phone">
          <Input id="staff-phone" type="tel" maxLength={40} value={form.phone} onChange={(event) => set({ phone: event.target.value })} />
        </Field>
        <Tick id="staff-first-aid" checked={form.firstAider} onChange={(firstAider) => set({ firstAider })}>First aider</Tick>
        <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
        {person ? (
          <Button type="button" variant="ghost" className="w-full text-destructive" disabled={saving} onClick={() => void change({ kind: 'removeStaff', id: person.id }, 'Removed')}>
            Take off the trip
          </Button>
        ) : null}
      </form>
    </Sheet>
  );
}

export function PlayersSheet({ trip, squad, onClose, onSaved }: { trip: Trip; squad: { playerId: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const { change, saving } = useChange(trip, onSaved);
  const before = (trip.people ?? []).map((person) => person.playerId);
  const [chosen, setChosen] = useState(new Set(before));
  const losing = (trip.people ?? []).filter((person) => person.going !== null && !chosen.has(person.playerId)).length;
  // Someone who has since left the team can still be on the trip.
  const everyone = [...squad, ...(trip.people ?? []).filter((person) => !squad.some((player) => player.playerId === person.playerId))];
  return (
    <Sheet title="Players on this trip" onClose={onClose}>
      <Button variant="outline" size="sm" onClick={() => setChosen(chosen.size === everyone.length ? new Set() : new Set(everyone.map((player) => player.playerId)))}>
        {chosen.size === everyone.length ? 'Clear all' : 'Choose everyone'}
      </Button>
      <div className="divide-y divide-border">
        {everyone.map((player) => (
          <Tick
            key={player.playerId}
            id={`on-${player.playerId}`}
            checked={chosen.has(player.playerId)}
            onChange={(on) => setChosen((now) => { const next = new Set(now); if (on) next.add(player.playerId); else next.delete(player.playerId); return next; })}
          >
            {shownName({ id: player.playerId, name: player.name, team_id: trip.teamId })}
          </Tick>
        ))}
      </div>
      {losing > 0 ? <p role="alert" className="text-sm text-amber-300">{losing === 1 ? 'One player you are taking off has replied. That reply will be deleted.' : `${losing} players you are taking off have replied. Those replies will be deleted.`}</p> : null}
      <Button className="w-full" disabled={saving} onClick={() => void change({ kind: 'players', playerIds: [...chosen] }, 'Players saved')}>
        {saving ? 'Saving…' : `Save ${chosen.size} ${chosen.size === 1 ? 'player' : 'players'}`}
      </Button>
    </Sheet>
  );
}

export function RoomSheet({ trip, playerId, onClose, onSaved }: { trip: Trip; playerId: string; onClose: () => void; onSaved: () => void }) {
  const { change, saving } = useChange(trip, onSaved);
  const person = trip.people?.find((entry) => entry.playerId === playerId);
  const [room, setRoom] = useState(person?.room ?? '');
  if (!person) return null;
  return (
    <Sheet title={`Room for ${shownName({ id: person.playerId, name: person.name, team_id: trip.teamId })}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit(() => void change({ kind: 'room', playerId, room }, 'Room saved'))}>
        <Field id="room" label="Room" hint="Players with the same room are listed together.">
          <Input id="room" maxLength={60} value={room} onChange={(event) => setRoom(event.target.value)} />
        </Field>
        <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </form>
    </Sheet>
  );
}

/** Ticks off who is here. Nobody is ticked to begin with, so a missed player is never counted as present. */
export function CountSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { save, saving } = useSave();
  const going = (trip.people ?? []).filter((person) => person.going === true);
  const [label, setLabel] = useState('');
  const [here, setHere] = useState(new Set<string>());
  return (
    <Sheet title="Head count" detail={`${here.size} of ${going.length} here`} onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={submit(() => void save(() => countHeads(supabase, trip.id, label, [...here]), here.size === going.length ? 'Everyone is here' : `Saved. ${going.length - here.size} missing`, ['trips']).then((saved) => saved && onClose()))}
      >
        <Field id="count-where" label="Where are you?">
          <Input id="count-where" required maxLength={120} value={label} placeholder="Getting back on the bus" onChange={(event) => setLabel(event.target.value)} />
        </Field>
        <div className="divide-y divide-border">
          {going.map((person) => (
            <Tick
              key={person.playerId}
              id={`here-${person.playerId}`}
              checked={here.has(person.playerId)}
              onChange={(on) => setHere((now) => { const next = new Set(now); if (on) next.add(person.playerId); else next.delete(person.playerId); return next; })}
            >
              {shownName({ id: person.playerId, name: person.name, team_id: trip.teamId })}
            </Tick>
          ))}
        </div>
        <Button type="submit" className="w-full" disabled={saving}>{saving ? 'Saving…' : `Save count, ${here.size} of ${going.length}`}</Button>
      </form>
    </Sheet>
  );
}
