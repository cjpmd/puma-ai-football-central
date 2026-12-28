import { useMemo, useState } from 'react';
import { Choice, Field, Sheet, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { dayText, localDay } from '@/lib/academy/rules';
import { importTracker, type TeamMedia } from '@/lib/media';
import { formatPlayerName } from '@/utils/nameUtils';
import { guessLayout, headingLine, measured, measureLabel, measures, readRows, readTable, readText, sharesName, suggestPlayer, supplierLabel, suppliers, units, type Layout, type Supplier } from '@/lib/tracker-file';

const LEAVE = 'leave';
/** The whole name and squad number, not the team's short form: the wrong choice here gives one player another's numbers. */
const whole = (player: TeamMedia['players'][number]) => `${formatPlayerName(player.name, 'fullName')}${player.number === null ? '' : ` (${player.number})`}`;
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A supplier's file, in three looks: what the columns are, who each line is, and a last check. Nothing is saved before the last. */
export function ImportTracker({ team, media, onClose }: { team: string; media: TeamMedia; onClose: () => void }) {
  const { save, saving } = useSave();
  const [step, setStep] = useState<'file' | 'columns' | 'players'>('file');
  const [supplier, setSupplier] = useState<Supplier | ''>('');
  const [event, setEvent] = useState('');
  const [day, setDay] = useState(localDay());
  const [label, setLabel] = useState('');
  const [table, setTable] = useState<string[][]>([]);
  const [heading, setHeading] = useState(0);
  const [layout, setLayout] = useState<Layout>({ name: null, surname: null, columns: {} });
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [problem, setProblem] = useState('');

  const rows = useMemo(() => readRows(table, heading, layout), [table, heading, layout]);
  const known = media.names.filter((entry) => entry.supplier === supplier);
  const suggested = new Map(rows.map((row) => [row.name, suggestPlayer(row.name, media.players, known)]));
  const playerFor = (name: string) => {
    if (chosen[name] !== undefined) return chosen[name];
    const guess = suggested.get(name);
    return guess && media.players.find((player) => player.id === guess.id)?.mayTrack ? guess.id : LEAVE;
  };
  const going = rows.filter((row) => row.problems.length === 0 && playerFor(row.name) !== LEAVE);
  const ids = going.map((row) => playerFor(row.name)!);
  const twice = ids.find((id, at) => ids.indexOf(id) !== at);
  const headings = table[heading] ?? [];
  const columnChoices = headings.map((text, index) => ({ value: String(index), label: text || `Column ${index + 1}` }));

  const open = async (file: File | undefined) => {
    setProblem('');
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) { setProblem('Save the spreadsheet as CSV first, then choose that file.'); return; }
    if (file.size > 2_000_000) { setProblem('That file is very large. Export the summary for one session, not the raw data.'); return; }
    const read = readTable(readText(await file.arrayBuffer()));
    if (read.length < 2) { setProblem("That file doesn't have a table in it."); return; }
    if (read.length > 400) { setProblem('That file has more than 400 lines. Export the summary for one session, not the raw data.'); return; }
    const line = headingLine(read);
    setTable(read); setHeading(line); setLayout(guessLayout(read[line]!)); setChosen({}); setChecked(false);
  };
  const pickEvent = (id: string) => {
    setEvent(id);
    const found = media.events.find((entry) => entry.id === id);
    if (found) { setDay(found.day); setLabel(found.match ? `v ${found.title}` : found.title); }
  };
  const canRead = layout.name !== null && measures.some((measure) => measure !== 'minutes' && layout.columns[measure]);

  if (step === 'file') return (
    <Sheet title="Import tracker numbers" detail="Export the summary for one session from the supplier's own software, as a CSV file." onClose={onClose}>
      <Field id="supplier" label="Which trackers?"><Choice id="supplier" value={supplier} onChange={(value) => setSupplier(value as Supplier)} placeholder="Choose" options={suppliers.map((value) => ({ value, label: supplierLabel[value] }))} /></Field>
      <Field id="event" label="Match or session" hint="If it isn't on the calendar, leave this and fill in the two below."><Choice id="event" value={event} onChange={pickEvent} placeholder="Not on the calendar" options={media.events.map((entry) => ({ value: entry.id, label: `${dayText(entry.day)}: ${entry.match ? 'v ' : ''}${entry.title}` }))} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="label" label="What families will see it called"><Input id="label" className="h-11" maxLength={120} value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
        <Field id="day" label="Day"><Input id="day" className="h-11" type="date" max={localDay()} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
      </div>
      <Field id="file" label="File" hint="It is read here in your browser. Only the numbers you confirm are saved."><Input id="file" className="h-11" type="file" accept=".csv,.txt,.tsv,text/csv" onChange={(e) => void open(e.target.files?.[0])} /></Field>
      {problem ? <p role="alert" className="text-sm text-red-300">{problem}</p> : null}
      <Button className="min-h-11 w-full" disabled={!supplier || !label.trim() || !day || table.length === 0} onClick={() => setStep('columns')}>Next: check the columns</Button>
    </Sheet>
  );

  if (step === 'columns') return (
    <Sheet title="Check the columns" detail="Origin has guessed what each one is. Put right anything that's wrong, units most of all." onClose={onClose}>
      <Field id="name-column" label="Player's name"><Choice id="name-column" value={layout.name === null ? '' : String(layout.name)} onChange={(value) => setLayout({ ...layout, name: value === '' ? null : Number(value) })} placeholder="Choose a column" options={columnChoices} /></Field>
      <Field id="surname-column" label="Surname, if it's separate"><Choice id="surname-column" value={layout.surname === null ? '' : String(layout.surname)} onChange={(value) => setLayout({ ...layout, surname: value === '' ? null : Number(value) })} placeholder="It isn't" options={columnChoices} /></Field>
      {measures.map((measure) => {
        const column = layout.columns[measure];
        const set = (next: { index: number; unit: string } | null) => {
          const { [measure]: _, ...others } = layout.columns;
          setLayout({ ...layout, columns: next ? { ...others, [measure]: next } : others });
        };
        return (
          <div key={measure} className="grid grid-cols-[1fr_6.5rem] items-end gap-3">
            <Field id={`column-${measure}`} label={measureLabel[measure]}><Choice id={`column-${measure}`} value={column ? String(column.index) : ''} onChange={(value) => set(value === '' ? null : { index: Number(value), unit: column?.unit ?? units[measure][0] })} placeholder="Not in the file" options={columnChoices} /></Field>
            {column && units[measure].length > 1 ? <Field id={`unit-${measure}`} label="In"><Choice id={`unit-${measure}`} value={column.unit} onChange={(unit) => set({ ...column, unit })} options={units[measure].map((unit) => ({ value: unit, label: unit }))} /></Field> : null}
          </div>
        );
      })}
      {canRead && rows[0] ? <p className="rounded-md bg-secondary p-3 text-sm text-secondary-foreground">First line reads as: {[rows[0].name, ...measures.filter((measure) => rows[0]!.values[measure] !== undefined).map((measure) => measured(measure, rows[0]!.values[measure]!))].join(', ')}</p> : null}
      <div className="flex gap-2"><Button variant="outline" className="min-h-11" onClick={() => setStep('file')}>Back</Button><Button className="min-h-11 flex-1" disabled={!canRead || rows.length === 0} onClick={() => setStep('players')}>Next: check the players</Button></div>
    </Sheet>
  );

  return (
    <Sheet title="Check the players" detail="Make sure each vest was worn by the player shown. Anyone without permission is left out." onClose={onClose}>
      <ul className="divide-y divide-border">
        {rows.map((row, at) => {
          const guess = suggested.get(row.name);
          const blocked = guess && !media.players.find((player) => player.id === guess.id)?.mayTrack;
          return (
            <li key={`${row.name}-${at}`} className="space-y-2 py-3">
              <Field id={`player-${at}`} label={row.name}>
                <Choice id={`player-${at}`} value={playerFor(row.name) ?? LEAVE} onChange={(value) => { setChosen({ ...chosen, [row.name]: value }); setChecked(false); }} options={[{ value: LEAVE, label: 'Leave out' }, ...media.players.filter((player) => player.mayTrack).map((player) => ({ value: player.id, label: whole(player) }))]} />
              </Field>
              <p className="text-xs text-muted-foreground">{sentence(measures.filter((measure) => row.values[measure] !== undefined).map((measure) => measured(measure, row.values[measure]!)).join(', '))}</p>
              {row.problems.map((words) => <p key={words} className="text-sm text-amber-300">{words} This line won't be saved.</p>)}
              {blocked ? <p className="text-sm text-amber-300">No permission for a tracker, so left out.</p> : guess && !guess.sure && chosen[row.name] === undefined ? <p className="text-sm text-amber-300">Matched on name. Check it.</p> : !guess && row.problems.length === 0 && chosen[row.name] === undefined ? <p className="text-sm text-amber-300">{sharesName(row.name, media.players) ? 'More than one player has this name. Choose who wore it.' : 'No player has this name. Choose who wore it, or leave them out.'}</p> : null}
            </li>
          );
        })}
      </ul>
      {twice ? <p role="alert" className="text-sm text-red-300">{whole(media.players.find((player) => player.id === twice)!)} is chosen twice.</p> : null}
      <label htmlFor="checked" className="flex min-h-11 items-center gap-3 text-sm"><Checkbox id="checked" checked={checked} onCheckedChange={(on) => setChecked(on === true)} />I've checked who wore each one</label>
      <div className="flex gap-2">
        <Button variant="outline" className="min-h-11" onClick={() => setStep('columns')}>Back</Button>
        <Button className="min-h-11 flex-1" disabled={saving || !checked || !!twice || going.length === 0} onClick={() => void save(() => importTracker(supabase, team, { event: event || null, day, label: label.trim(), supplier: supplier as Supplier, rows: going.map((row) => ({ name: row.name, player: playerFor(row.name)!, ...row.values })) }), 'Imported. Families see nothing until it is shared.', ['media']).then((saved) => saved && onClose())}>Import {going.length} {going.length === 1 ? 'player' : 'players'}</Button>
      </div>
    </Sheet>
  );
}
