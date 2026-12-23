import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { dayText, localDay } from '@/lib/academy/rules';
import { changeAftercare, endAftercare, loadAftercare, recordCall, type Aftercare as Person, type AftercareCall } from '@/services/academyCareService';
import { Empty, Field, Loaded, Panel, Sheet, Tag, useSave } from './parts';

function PersonSheet({ person, calls, onClose }: { person: Person; calls: AftercareCall[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const { profile } = useAuth();
  const next = calls.find((call) => !call.done_on);
  const [note, setNote] = useState('');
  const [on, setOn] = useState(localDay());
  const [form, setForm] = useState({ contact_name: person.contact_name, contact_details: person.contact_details, owner_name: person.owner_name, next_place: person.next_place ?? '' });
  const [ending, setEnding] = useState(false);
  const set = (part: Partial<typeof form>) => setForm((now) => ({ ...now, ...part }));
  return (
    <Sheet title={person.player_name} detail={`Left ${dayText(person.left_on, true)}. Support runs until ${dayText(person.ends_on, true)}.`} onClose={onClose}>
      {next ? (
        <div className="space-y-3 rounded-lg bg-secondary p-3">
          <p className="text-sm font-semibold">Next catch-up: {dayText(next.due_on, true)}</p>
          <Field id="call-on" label="When you spoke"><Input id="call-on" type="date" className="h-11 text-base" max={localDay()} value={on} onChange={(event) => setOn(event.target.value)} /></Field>
          <Field id="call-note" label="How they're doing" hint="Keep it short. If you're worried about them, report a concern instead."><Textarea id="call-note" rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
          <Button className="min-h-11 w-full" disabled={saving || !on} onClick={() => void save(() => recordCall(next.id, on, note, profile?.name ?? 'Staff'), 'Catch-up recorded').then((ok) => ok && onClose())}>Record this catch-up</Button>
        </div>
      ) : null}
      {calls.some((call) => call.done_on) ? <ul className="space-y-2 text-sm">{calls.filter((call) => call.done_on).map((call) => <li key={call.id}><span className="text-muted-foreground">{dayText(call.done_on, true)}, {call.done_by_name}.</span> {call.note}</li>)}</ul> : null}
      <Field id="ac-name" label="Who to contact"><Input id="ac-name" className="h-11 text-base" maxLength={120} value={form.contact_name} onChange={(event) => set({ contact_name: event.target.value })} /></Field>
      <Field id="ac-details" label="Phone or email"><Input id="ac-details" className="h-11 text-base" maxLength={200} value={form.contact_details} onChange={(event) => set({ contact_details: event.target.value })} /></Field>
      <Field id="ac-owner" label="Who keeps in touch"><Input id="ac-owner" className="h-11 text-base" maxLength={120} value={form.owner_name} onChange={(event) => set({ owner_name: event.target.value })} /></Field>
      <Field id="ac-next" label="Where they went next"><Input id="ac-next" className="h-11 text-base" maxLength={200} value={form.next_place} onChange={(event) => set({ next_place: event.target.value })} /></Field>
      <Button variant="outline" className="min-h-11 w-full" disabled={saving || !form.contact_name.trim() || !form.contact_details.trim() || !form.owner_name.trim()} onClick={() => void save(() => changeAftercare(person.id, { ...form, next_place: form.next_place.trim() || null }), 'Details saved').then((ok) => ok && onClose())}>Save details</Button>
      <Button variant="ghost" className="min-h-11 w-full text-destructive" disabled={saving} onClick={() => (ending ? void save(() => endAftercare(person.id), 'Support ended and the record deleted').then((ok) => ok && onClose()) : setEnding(true))}>{ending ? 'Yes, end it and delete this record' : 'End support early'}</Button>
    </Sheet>
  );
}

/** Players who have left, and when somebody last spoke to them. */
export function Aftercare({ academyId }: { academyId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const today = localDay();
  const read = useQuery({ queryKey: ['academy', academyId, 'aftercare'], queryFn: () => loadAftercare(academyId) });
  return (
    <Panel title="Players who have left">
      <p className="text-sm text-muted-foreground">Someone keeps in touch for three years: after two weeks, three months, six months, then once a year.</p>
      <Loaded read={read}>
        {({ people, calls }) => {
          const chosen = people.find((person) => person.id === open);
          return people.length === 0 ? <Empty>Nobody yet.</Empty> : (
            <>
              <ul className="mt-3 divide-y divide-border">
                {people.map((person) => {
                  const next = calls.find((call) => call.aftercare_id === person.id && !call.done_on);
                  return (
                    <li key={person.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                      <span className="min-w-0 flex-1 basis-44"><span className="block font-semibold">{person.player_name}</span><span className="text-muted-foreground">{person.owner_name} keeps in touch{person.next_place ? `. Now at ${person.next_place}` : ''}</span></span>
                      {next ? <Tag tone={next.due_on <= today ? 'bad' : 'plain'}>{next.due_on <= today ? `Due ${dayText(next.due_on)}` : `Next ${dayText(next.due_on, true)}`}</Tag> : <Tag tone="good">All done</Tag>}
                      <Button variant="outline" size="sm" className="min-h-11" aria-label={`Open ${person.player_name}`} onClick={() => setOpen(person.id)}>Open</Button>
                    </li>
                  );
                })}
              </ul>
              {chosen ? <PersonSheet person={chosen} calls={calls.filter((call) => call.aftercare_id === chosen.id)} onClose={() => setOpen(null)} /> : null}
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}
