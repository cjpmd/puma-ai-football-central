import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { dayText, localDay } from '@/lib/academy/rules';
import { readSquad, squadExample } from '@/lib/academy/weeks';
import { readText } from '@/lib/tracker-file';
import { loadPlayers } from '@/services/academyService';
import { addSquad } from '@/services/academyWeeksService';
import { Field, Loaded, Sheet, useSave } from './parts';

/** Brings in a squad from a spreadsheet. Lines with something wrong are shown and left out. */
export function SquadListSheet({ academyId, team, onClose, onAdded }: { academyId: string; team: { id: string; name: string }; onClose: () => void; onAdded: () => Promise<void> }) {
  const { save, saving } = useSave();
  const { toast } = useToast();
  const today = localDay();
  const [text, setText] = useState('');
  const [badFile, setBadFile] = useState(false);
  const squad = useQuery({ queryKey: ['academy', academyId, 'players'], queryFn: () => loadPlayers(academyId) });
  const here = useMemo(() => (squad.data ?? []).filter((player) => player.team_id === team.id).map((player) => ({ name: player.name, number: player.squadNumber ?? 0 })), [squad.data, team.id]);
  const read = useMemo(() => (text.trim() ? readSquad(text, here, today) : null), [text, here, today]);
  const good = (read?.rows ?? []).filter((row) => row.problems.length === 0);
  const bad = (read?.rows.length ?? 0) - good.length;
  const open = async (file: File | undefined) => {
    if (!file) return;
    const wrong = /\.(xlsx?|numbers|pdf|docx?)$/i.test(file.name) || file.size > 1_000_000;
    setBadFile(wrong);
    if (!wrong) setText(readText(await file.arrayBuffer()));
  };
  const add = async () => {
    let known = 0;
    const ok = await save(async () => { known = (await addSquad(team.id, good)).known; }, 'Squad brought in');
    if (!ok) return;
    if (known) toast({ title: `${known} ${known === 1 ? 'was' : 'were'} in the squad already`, description: 'They were left as they are.' });
    await onAdded();
    onClose();
  };
  return (
    <Sheet title={`Bring in ${team.name}`} detail="Copy the rows from a spreadsheet, headings included, and paste them here. Any order of columns works." onClose={onClose}>
      <Loaded read={squad}>
        {() => (
          <>
            <Field id="q-text" label="Players" hint="Headings: Name and Date of birth are needed. Number and Position are used if they are there, and anything else is ignored."><Textarea id="q-text" rows={6} className="font-mono text-sm" value={text} placeholder={squadExample} onChange={(event) => setText(event.target.value)} /></Field>
            <div><label htmlFor="q-file" className="mb-2 block text-sm font-medium">Or choose a file saved as CSV</label><input id="q-file" type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border-0 file:bg-secondary file:px-4 file:text-secondary-foreground" onChange={(event) => void open(event.target.files?.[0])} /></div>
            {badFile ? <p role="alert" className="text-sm text-warning">That file can't be read here. In your spreadsheet choose Save as, then CSV, or copy and paste the rows.</p> : null}
            {read?.problem ? <p role="alert" className="text-sm text-warning">{read.problem}</p> : null}
            {read && read.rows.length > 0 ? (
              <>
                <p className="text-sm font-medium" aria-live="polite">{good.length} ready{bad ? `, ${bad} left out until ${bad === 1 ? 'it is' : 'they are'} put right` : ''}</p>
                <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border px-3">
                  {read.rows.map((row) => (
                    <li key={row.line} className="py-2 text-sm">
                      <span className="font-medium">{row.name || `Line ${row.line}`}</span>{' '}{[row.born ? dayText(row.born, true) : null, row.number ? `number ${row.number}` : null, row.goalkeeper ? 'goalkeeper' : null].filter(Boolean).join(', ')}
                      {row.problems.length ? <span className="block text-warning">{row.problems.join('. ')}</span> : row.notes.length ? <span className="block text-muted-foreground">{row.notes.join('. ')}</span> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p className="text-sm text-muted-foreground">Check the birthdays: day comes first, then month. Families join afterwards with their own code or an invitation. Nobody is told yet.</p>
            <Button className="min-h-11 w-full" disabled={saving || good.length === 0} onClick={() => void add()}>{saving ? 'Adding…' : good.length ? `Add ${good.length} ${good.length === 1 ? 'player' : 'players'}` : 'Add players'}</Button>
          </>
        )}
      </Loaded>
    </Sheet>
  );
}
