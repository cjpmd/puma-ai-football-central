import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { localDay } from '@/lib/academy/rules';
import { logEffort } from '@/services/academyService';
import { Field, useSave } from './parts';

const words = ['', 'Very easy', 'Easy', 'Comfortable', 'Moderate', 'Working hard', 'Hard', 'Very hard', 'Really very hard', 'Nearly everything', 'Everything I had'];

/** How hard a session felt and how long it lasted, logged by the player or a parent. */
export function EffortForm({ playerId }: { playerId: string }) {
  const { save, saving } = useSave();
  const [effort, setEffort] = useState<number | null>(null);
  const [minutes, setMinutes] = useState('90');
  const [on, setOn] = useState(localDay());
  const length = Number(minutes);
  const ready = effort !== null && Number.isInteger(length) && length >= 1 && length <= 300 && !!on && on <= localDay();
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">How hard did it feel?</legend>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((value) => (
            <Button key={value} type="button" variant={effort === value ? 'default' : 'outline'} aria-pressed={effort === value} aria-label={`${value}, ${words[value]}`} className="min-h-11 px-0" onClick={() => setEffort(value)}>{value}</Button>
          ))}
        </div>
        <p className="mt-2 min-h-5 text-sm text-muted-foreground">{effort === null ? '1 is very easy, 10 is everything you had' : words[effort]}</p>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field id="ef-min" label="Minutes"><Input id="ef-min" type="number" inputMode="numeric" min={1} max={300} className="h-11 text-base" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></Field>
        <Field id="ef-on" label="Day"><Input id="ef-on" type="date" max={localDay()} className="h-11 text-base" value={on} onChange={(event) => setOn(event.target.value)} /></Field>
      </div>
      <Button className="min-h-11" disabled={saving || !ready} onClick={() => void save(() => logEffort(playerId, on, effort!, length), 'Session logged').then((ok) => ok && setEffort(null))}>{saving ? 'Saving…' : 'Log session'}</Button>
    </div>
  );
}
