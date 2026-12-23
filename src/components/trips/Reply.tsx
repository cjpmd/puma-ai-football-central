import { useState } from 'react';
import { Field, Panel, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { dayText } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { answerTrip, blankDetails, type Trip, type TripDetails } from '@/lib/trips';
import { cn } from '@/lib/utils';

export function TwoWay({ label, value, onChange, yes, no }: { label: string; value: boolean | null; onChange: (value: boolean) => void; yes: string; no: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {[true, false].map((option) => (
        <button
          key={String(option)}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
          className={cn('min-h-11 rounded-lg px-3 py-2 text-sm font-medium', value === option ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground')}
        >
          {option ? yes : no}
        </button>
      ))}
    </div>
  );
}

/** A family's answer for one player. What they write about health is read only by the staff looking after players. */
export function Reply({ trip, own }: { trip: Trip; own: Trip['own'][number] }) {
  const { save, saving } = useSave();
  const [open, setOpen] = useState(own.going === null);
  const [going, setGoing] = useState(own.going);
  const [form, setForm] = useState<TripDetails>(own.reply ?? blankDetails);
  const name = shownName({ id: own.playerId, name: own.name, team_id: trip.teamId });
  const set = (part: Partial<TripDetails>) => setForm((now) => ({ ...now, ...part }));

  if (!own.mayAnswer) {
    return (
      <Panel title={name}>
        <p className="text-sm">{own.going === null ? 'Your parent or guardian needs to reply for you.' : own.going ? `You're going.${own.room ? ` Room: ${own.room}.` : ''}` : "You're not going."}</p>
      </Panel>
    );
  }
  if (!open || trip.status === 'cancelled') {
    return (
      <Panel title={name} {...(trip.status === 'cancelled' ? {} : { action: <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Change reply</Button> })}>
        <p className="text-sm">
          {own.going === null ? 'No reply sent.' : own.going ? 'Going.' : 'Not going.'}
          {own.going && own.room ? ` Room: ${own.room}.` : ''}
          {own.clearedAt ? ' The health and contact details you sent have been deleted.' : ''}
        </p>
      </Panel>
    );
  }
  const text = (id: string, label: string, key: 'contactOneName' | 'contactOnePhone' | 'contactTwoName' | 'contactTwoPhone', required: boolean) => (
    <Field id={id} label={label}>
      <Input id={id} required={required} maxLength={key.endsWith('Phone') ? 40 : 120} {...(key.endsWith('Phone') ? { type: 'tel' } : {})} value={form[key] ?? ''} onChange={(event) => set({ [key]: event.target.value })} />
    </Field>
  );
  const ready = going === false || (going === true && form.treatmentOk !== null);
  return (
    <Panel title={`Is ${name} going?`}>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (going === null) return;
          void save(() => answerTrip(supabase, trip.id, { playerId: own.playerId, going, details: going ? form : null }), 'Reply sent', ['trips']).then((saved) => saved && setOpen(false));
        }}
      >
        <TwoWay label={`Is ${name} going?`} value={going} onChange={setGoing} yes="Going" no="Not going" />
        {going ? (
          <>
            <fieldset className="space-y-4">
              <legend className="pb-1 text-base font-semibold">Who to call in an emergency</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                {text('one-name', 'First contact', 'contactOneName', true)}
                {text('one-phone', 'Their phone', 'contactOnePhone', true)}
                {text('two-name', 'Second contact', 'contactTwoName', false)}
                {text('two-phone', 'Their phone', 'contactTwoPhone', false)}
              </div>
            </fieldset>
            <fieldset className="space-y-4">
              <legend className="pb-1 text-base font-semibold">Health and food</legend>
              <Field id="medical" label="Conditions, allergies and medicines" hint="Include doses and times. Leave empty if there are none.">
                <Textarea id="medical" rows={3} maxLength={2000} value={form.medical ?? ''} onChange={(event) => set({ medical: event.target.value })} />
              </Field>
              <Field id="dietary" label="Food needs">
                <Textarea id="dietary" rows={2} maxLength={1000} value={form.dietary ?? ''} onChange={(event) => set({ dietary: event.target.value })} />
              </Field>
              <div className="space-y-2">
                <p className="text-sm font-medium">If {name} needs urgent treatment and nobody can reach you, may staff agree to it?</p>
                <TwoWay label="Agree to urgent treatment" value={form.treatmentOk} onChange={(treatmentOk) => set({ treatmentOk })} yes="Yes, they may agree" no="No, keep trying me" />
              </div>
            </fieldset>
            {trip.abroad ? (
              <Field id="passport" label="Passport runs out on" hint={`You're due home on ${dayText(trip.endsOn, true)}. Some countries ask for several months beyond that, so check their rules.`}>
                <Input id="passport" type="date" required value={form.passportUntil ?? ''} onChange={(event) => set({ passportUntil: event.target.value || null })} />
                {form.passportUntil && form.passportUntil < trip.endsOn ? <p role="alert" className="text-sm text-amber-300">This passport runs out before the trip is over. You can still send your reply, but it needs renewing.</p> : null}
              </Field>
            ) : null}
            <p className="text-sm text-muted-foreground">Only the coaches, physio and wellbeing staff looking after players can read this. It is deleted 28 days after the trip.</p>
          </>
        ) : null}
        <Button type="submit" className="w-full" disabled={saving || !ready}>{saving ? 'Sending…' : 'Send reply'}</Button>
      </form>
    </Panel>
  );
}
