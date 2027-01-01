import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { dayText } from '@/lib/academy/rules';
import { startsTicked, whyLabel, type Register, type Why } from '@/lib/academy/weeks';
import { shownName } from '@/lib/playerNames';
import { loadRegister, saveRegister } from '@/services/academyWeeksService';
import { Choice, Field, Loaded, Sheet, useSave } from './parts';

const reasons = Object.entries(whyLabel).map(([value, label]) => ({ value, label }));

function RegisterForm({ register, onClose }: { register: Register; onClose: () => void }) {
  const { save, saving } = useSave();
  const [came, setCame] = useState(() => register.players.filter(startsTicked).map((player) => player.id));
  const [why, setWhy] = useState<Record<string, Why>>(() => Object.fromEntries(register.players.filter((player) => player.why).map((player) => [player.id, player.why!])));
  const [staff, setStaff] = useState(() => register.staff.filter((person) => person.came).map((person) => person.id));
  const [minutes, setMinutes] = useState(String(register.minutes));
  const length = Number(minutes);
  const ready = Number.isInteger(length) && length >= 1 && length <= 300;
  const absent = register.players.filter((player) => !came.includes(player.id));
  const toggle = (list: string[], id: string, on: boolean) => (on ? [...list, id] : list.filter((entry) => entry !== id));
  const nameOf = (player: Register['players'][number]) => shownName({ id: player.id, name: player.name });
  return (
    <>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Who came, {came.length} of {register.players.length}</legend>
        {register.players.length === 0 ? <p className="text-sm text-muted-foreground">Nobody is in this squad yet.</p> : null}
        <ul className="divide-y divide-border">
          {register.players.map((player) => {
            const here = came.includes(player.id);
            return (
              <li key={player.id} className="flex flex-wrap items-center gap-x-3 py-1">
                <label className="flex min-h-11 min-w-0 flex-1 basis-40 items-center gap-3 text-base">
                  <input type="checkbox" className="h-5 w-5 shrink-0" checked={here} onChange={(event) => setCame((now) => toggle(now, player.id, event.target.checked))} />
                  <span>{nameOf(player)}{player.reply === 'not_going' ? <span className="block text-xs text-muted-foreground">Said they couldn't make it</span> : null}</span>
                </label>
                {here ? null : (
                  <span className="w-44">
                    <label className="sr-only" htmlFor={`why-${player.id}`}>Why {nameOf(player)} wasn't there</label>
                    <Choice id={`why-${player.id}`} value={why[player.id] ?? ''} placeholder="Reason" options={reasons} onChange={(value) => setWhy(({ [player.id]: _, ...rest }) => (value ? { ...rest, [player.id]: value as Why } : rest))} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {absent.length ? <p className="mt-2 text-xs text-muted-foreground">Keep illness and injury out of the reason. Those go to the physio.</p> : null}
      </fieldset>
      {register.staff.length ? (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">Staff who were there</legend>
          <div className="grid sm:grid-cols-2">
            {register.staff.map((person) => (
              <label key={person.id} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={staff.includes(person.id)} onChange={(event) => setStaff((now) => toggle(now, person.id, event.target.checked))} />{person.name}</label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <Field id="r-min" label="Minutes" {...(ready ? {} : { hint: 'Between 1 and 300' })}><Input id="r-min" type="number" inputMode="numeric" min={1} max={300} className="h-11 w-32 text-base" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !ready || register.players.length === 0} onClick={() => void save(() => saveRegister(register.event, length, came, Object.fromEntries(absent.flatMap((player) => (why[player.id] ? [[player.id, why[player.id]!]] : []))), staff), 'Register saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save the register'}</Button>
      {register.takenBy ? <p className="text-xs text-muted-foreground">Last saved by {register.takenBy}, {dayText(register.takenAt)}.</p> : null}
    </>
  );
}

/** Who came to one training session. Everyone who didn't say no starts ticked, so a coach changes only the exceptions. */
export function RegisterSheet({ eventId, title, day, onClose }: { eventId: string; title: string; day: string; onClose: () => void }) {
  const read = useQuery({ queryKey: ['academy', 'register', eventId], queryFn: () => loadRegister(eventId), staleTime: 0, gcTime: 0 });
  return <Sheet title={title} detail={dayText(day, true)} onClose={onClose}><Loaded read={read}>{(register) => <RegisterForm register={register} onClose={onClose} />}</Loaded></Sheet>;
}
