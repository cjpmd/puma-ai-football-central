import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Choice, Field, Tag, useSave } from '@/components/academy/parts';
import { Permission } from '@/components/media/FamilyMediaPanel';
import { TwoWay } from '@/components/trips/Reply';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { leftOf, onlyToCheck, partLabel, PRIVACY, stateText, type Joiner, type JoiningAnswers, type JoiningPart, type PartState } from '@/lib/academy/joining';
import { dayText } from '@/lib/academy/rules';
import { wholeName } from '@/lib/playerNames';
import { saveJoining, type JoiningSave } from '@/services/academyJoiningService';
import { readNotice } from '@/services/academyWeeksService';

export const JOINING_KEY = ['my-joining'];
interface PartProps { joiner: Joiner; answers: JoiningAnswers; name: string; keep: (answers: JoiningSave) => Promise<void>; saving: boolean }
const Save = ({ saving, disabled = false, children = 'Save' }: { saving: boolean; disabled?: boolean; children?: ReactNode }) => <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={saving || disabled}>{saving ? 'Saving…' : children}</Button>;

function Details({ joiner, answers, keep, saving }: PartProps) {
  const [wrong, setWrong] = useState(answers.wrong ?? '');
  const [mistake, setMistake] = useState(!!answers.wrong);
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void keep({ part: 'details', wrong: mistake ? wrong : '' }); }}>
      <dl className="grid gap-3 sm:grid-cols-2">
        <div><dt className="text-sm text-muted-foreground">Name</dt><dd className="font-medium">{wholeName({ name: joiner.name })}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Born</dt><dd className="font-medium">{answers.born ? dayText(answers.born, true) : 'Not added yet'}</dd></div>
      </dl>
      <label htmlFor="j-mistake" className="flex min-h-11 items-center gap-3 text-sm"><Checkbox id="j-mistake" checked={mistake} onCheckedChange={(on) => setMistake(on === true)} />Something here is wrong</label>
      {mistake ? <Field id="j-wrong" label="What should it say?" hint="Staff will put it right."><Textarea id="j-wrong" rows={2} required maxLength={500} value={wrong} onChange={(event) => setWrong(event.target.value)} /></Field> : null}
      <Save saving={saving}>{mistake ? 'Send' : 'This is right'}</Save>
    </form>
  );
}

function Contacts({ answers, name, keep, saving }: PartProps) {
  const [form, setForm] = useState({
    oneName: answers.oneName ?? answers.myName ?? '', oneWho: answers.oneWho ?? '', onePhone: answers.onePhone ?? answers.myPhone ?? '', twoName: answers.twoName ?? '', twoWho: answers.twoWho ?? '', twoPhone: answers.twoPhone ?? '',
  });
  const line = (key: keyof typeof form, label: string, extra: { required?: boolean; type?: string; placeholder?: string; max?: number } = {}) => (
    <Field id={`j-${key}`} label={label}><Input id={`j-${key}`} className="h-11 text-base" maxLength={extra.max ?? 120} required={extra.required} type={extra.type ?? 'text'} placeholder={extra.placeholder} value={form[key]} onChange={(event) => setForm((now) => ({ ...now, [key]: event.target.value }))} /></Field>
  );
  const second = !!(form.twoName.trim() || form.twoPhone.trim());
  return (
    <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); void keep({ part: 'contacts', ...form }); }}>
      <fieldset className="grid gap-4 sm:grid-cols-3"><legend className="pb-2 text-sm font-semibold">Call first</legend>{line('oneName', 'Full name', { required: true })}{line('onePhone', 'Phone', { required: true, type: 'tel', max: 40 })}{line('oneWho', `Who they are to ${name}`, { placeholder: 'Such as mum or carer', max: 60 })}</fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-3"><legend className="pb-2 text-sm font-semibold">If they don't answer</legend>{line('twoName', 'Full name', { required: second })}{line('twoPhone', 'Phone', { required: second, type: 'tel', max: 40 })}{line('twoWho', `Who they are to ${name}`, { placeholder: 'Such as gran or neighbour', max: 60 })}</fieldset>
      <p className="text-sm text-muted-foreground">{PRIVACY.contacts}</p>
      <Save saving={saving} />
    </form>
  );
}

function Health({ joiner, answers, name, keep, saving }: PartProps) {
  const answered = joiner.parts.some((entry) => entry.part === 'health' && entry.state !== 'todo');
  const [form, setForm] = useState({ conditions: answers.conditions ?? '', treatment: answers.treatment ?? '', dietary: answers.dietary ?? '', treatmentOk: answers.treatmentOk });
  const [nothing, setNothing] = useState(answered && !answers.conditions && !answers.treatment);
  const told = !!(form.conditions.trim() || form.treatment.trim());
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void keep({ part: 'health', ...form, nothing: nothing && !told }); }}>
      <Field id="j-conditions" label="Conditions and allergies"><Textarea id="j-conditions" rows={3} maxLength={2000} disabled={nothing && !told} value={form.conditions} onChange={(event) => setForm((now) => ({ ...now, conditions: event.target.value }))} /></Field>
      <Field id="j-treatment" label="Medicines and what to do" hint="Include doses, and where they are kept."><Textarea id="j-treatment" rows={2} maxLength={2000} disabled={nothing && !told} value={form.treatment} onChange={(event) => setForm((now) => ({ ...now, treatment: event.target.value }))} /></Field>
      {told ? null : <label htmlFor="j-nothing" className="flex min-h-11 items-center gap-3 text-sm"><Checkbox id="j-nothing" checked={nothing} onCheckedChange={(on) => setNothing(on === true)} />There is nothing to tell you</label>}
      <Field id="j-dietary" label="Food needs, if any"><Textarea id="j-dietary" rows={2} maxLength={1000} value={form.dietary} onChange={(event) => setForm((now) => ({ ...now, dietary: event.target.value }))} /></Field>
      <div className="space-y-2">
        <p className="text-sm font-medium">{joiner.self ? 'If you need urgent treatment and nobody can reach the people above, may staff agree to it?' : `If ${name} needs urgent treatment and nobody can reach you, may staff agree to it?`}</p>
        <TwoWay label="Agree to urgent treatment" value={form.treatmentOk} onChange={(treatmentOk) => setForm((now) => ({ ...now, treatmentOk }))} yes="Yes, they may agree" no="No, keep trying me" />
      </div>
      <p className="text-sm text-muted-foreground">{PRIVACY.health}</p>
      <Save saving={saving} disabled={form.treatmentOk === null || (!told && !nothing)} />
    </form>
  );
}

function Kit({ answers, keep, saving }: PartProps) {
  const [sizes, setSizes] = useState<Record<string, string>>(Object.fromEntries(answers.kit.map((item) => [item.name, item.size ?? ''])));
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void keep({ part: 'kit', sizes }); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {answers.kit.map((item, at) => (
          <Field key={item.name} id={`j-kit-${at}`} label={item.name}>
            {item.sizes.length ? <Choice id={`j-kit-${at}`} value={sizes[item.name] ?? ''} placeholder="Not sure yet" options={[...new Set([...item.sizes, ...(item.size ? [item.size] : [])])].map((value) => ({ value, label: value }))} onChange={(value) => setSizes((now) => ({ ...now, [item.name]: value }))} />
              : <Input id={`j-kit-${at}`} className="h-11 text-base" maxLength={40} value={sizes[item.name] ?? ''} onChange={(event) => setSizes((now) => ({ ...now, [item.name]: event.target.value }))} />}
          </Field>
        ))}
      </div>
      <Save saving={saving} />
    </form>
  );
}

function Permissions({ joiner, answers }: PartProps) {
  return (
    <>
      <p className="text-sm text-muted-foreground">Yes or no is up to your family, and you can change it whenever you like. It never affects who gets picked.</p>
      <ul className="divide-y divide-border">{answers.permissions.map((entry) => <Permission key={entry.kind} child={{ player: joiner.player, name: joiner.name, self: joiner.self, adult: joiner.self }} {...entry} refresh={JOINING_KEY} />)}</ul>
    </>
  );
}

function Documents({ answers }: PartProps) {
  const { save, saving } = useSave();
  return (
    <ul className="divide-y divide-border">
      {answers.documents.map((item) => (
        <li key={item.id} className="space-y-3 py-4 first:pt-0">
          <h3 className="font-medium">{item.title}</h3>
          <p className="whitespace-pre-wrap text-sm">{item.body}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {item.link ? <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Open the document<span className="sr-only"> in a new tab</span></a> : null}
            {item.agreed ? <p className="text-sm text-success">Agreed.</p> : <Button className="min-h-11" disabled={saving} onClick={() => void save(() => readNotice(item.id, true), 'Thank you', JOINING_KEY)}>I have read this and agree</Button>}
          </div>
        </li>
      ))}
    </ul>
  );
}
const forms: Record<JoiningPart, (props: PartProps) => ReactNode> = { details: Details, contacts: Contacts, health: Health, permission: Permissions, kit: Kit, documents: Documents };
const tone: Record<PartState, 'good' | 'warn'> = { done: 'good', check: 'warn', todo: 'warn' };

/** One player's joining form, a part at a time. Each part is saved by itself, and the next one that needs something opens. */
export function JoiningForm({ joiner }: { joiner: Joiner }) {
  const { save, saving } = useSave();
  const client = useQueryClient();
  const left = leftOf(joiner);
  const [open, setOpen] = useState<JoiningPart | null>(left[0] ?? null);
  const name = wholeName({ name: joiner.name }).split(' ')[0]!;
  if (!joiner.mayAnswer || !joiner.answers) {
    return <p className="rounded-lg bg-card p-4 text-sm">{joiner.self ? 'Your parent or carer fills this in for you.' : `${name} is an adult, so only they can fill this in.`}</p>;
  }
  const answers = joiner.answers;
  const keep = async (said: JoiningSave) => {
    const ok = await save(() => saveJoining(joiner.player, said), 'Saved', JOINING_KEY);
    if (!ok) return;
    void client.invalidateQueries({ queryKey: ['trips'] });
    setOpen(said.part === 'same' ? null : (left.find((part) => part !== said.part) ?? null));
  };
  return (
    <div className="space-y-3">
      {left.length === 0 ? <p className="flex items-center gap-2 rounded-lg bg-success/15 p-4 font-medium text-success"><Check className="h-5 w-5" aria-hidden />That's everything for {name}. Thank you.</p> : null}
      {onlyToCheck(joiner) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card p-4">
          <p className="text-sm">It's a new season. Look through what we hold for {name}, then tell us if it's still right.</p>
          <Button className="min-h-11" disabled={saving} onClick={() => void keep({ part: 'same' })}>Nothing has changed</Button>
        </div>
      ) : null}
      {joiner.parts.map(({ part, state }) => {
        const Form = forms[part];
        const shown = open === part;
        return (
          <section key={part} className="rounded-lg bg-card">
            <h2>
              <button type="button" aria-expanded={shown} aria-controls={`part-${part}`} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setOpen(shown ? null : part)}>
                <span className="text-[17px] font-semibold leading-[22px]">{partLabel[part]}</span><Tag tone={tone[state]}>{stateText[state]}</Tag>
              </button>
            </h2>
            {shown ? <div id={`part-${part}`} className="border-t border-border p-4"><Form joiner={joiner} answers={answers} name={name} keep={keep} saving={saving} /></div> : null}
          </section>
        );
      })}
    </div>
  );
}
