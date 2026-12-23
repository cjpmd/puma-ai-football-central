import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { addInjury, loadInjuries, moveInjury, type AcademyPlayer } from '@/services/academyService';
import { Choice, Empty, Field, Loaded, Panel, Sheet, Tag, useSave } from './parts';

const PARTS = ['Ankle', 'Knee', 'Hamstring', 'Quadriceps', 'Groin', 'Hip', 'Calf', 'Shin', 'Foot', 'Shoulder', 'Elbow', 'Wrist', 'Head', 'Back', 'Other'];
const TYPES = ['Muscle strain', 'Ligament sprain', 'Fracture', 'Contusion', 'Tendinopathy', 'Growth-related', 'Laceration', 'Concussion', 'Other'];
const options = (list: string[]) => list.map((value) => ({ value, label: value }));

function InjurySheet({ players, onClose }: { players: AcademyPlayer[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState('');
  const [day, setDay] = useState(localDay());
  const [part, setPart] = useState('');
  const [type, setType] = useState('');
  const [severity, setSeverity] = useState('moderate');
  const [notes, setNotes] = useState('');
  return (
    <Sheet title="Record an injury" detail="Only you and the player's family see this. Tell coaches what to change with a training change." onClose={onClose}>
      <Field id="i-player" label="Player"><Choice id="i-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={players.map((entry) => ({ value: entry.id, label: shownName(entry) }))} /></Field>
      <Field id="i-day" label="When"><Input id="i-day" type="date" className="h-11 text-base" max={localDay()} value={day} onChange={(event) => setDay(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="i-part" label="Where"><Choice id="i-part" value={part} onChange={setPart} placeholder="Choose" options={options(PARTS)} /></Field>
        <Field id="i-type" label="Type"><Choice id="i-type" value={type} onChange={setType} placeholder="Choose" options={options(TYPES)} /></Field>
      </div>
      <Field id="i-severity" label="Severity"><Choice id="i-severity" value={severity} onChange={setSeverity} options={[{ value: 'minor', label: 'Minor' }, { value: 'moderate', label: 'Moderate' }, { value: 'severe', label: 'Severe' }]} /></Field>
      <Field id="i-notes" label="Notes"><Textarea id="i-notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !player || !day || !part || !type} onClick={() => void save(() => addInjury({ player_id: player, injury_date: day, body_part: part, injury_type: type, severity, notes: notes.trim() || null }), 'Injury recorded').then((ok) => ok && onClose())}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </Sheet>
  );
}

/** Open injuries and the five steps back to playing. Shown to the physio alone. */
export function InjuriesPanel({ players }: { players: AcademyPlayer[] }) {
  const [adding, setAdding] = useState(false);
  const { save, saving } = useSave();
  const ids = players.map((player) => player.id);
  const read = useQuery({ queryKey: ['academy', 'injuries', ids], queryFn: () => loadInjuries(ids) });
  return (
    <Panel title="Injuries, for the physio only" action={<Button variant="outline" className="min-h-11" onClick={() => setAdding(true)}>Record an injury</Button>}>
      <Loaded read={read}>
        {(rows) =>
          rows.length === 0 ? (
            <Empty>No open injuries.</Empty>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block font-semibold">{shownName(players.find((entry) => entry.id === row.player_id))}</span>
                    <span className="text-muted-foreground">{row.body_part}, {row.injury_type.toLowerCase()}, {dayText(row.injury_date)}</span>
                    {row.notes ? <span className="block whitespace-pre-line">{row.notes}</span> : null}
                  </span>
                  <Tag>Step {row.rtp_phase} of 5</Tag>
                  {row.rtp_phase < 5 ? (
                    <Button size="sm" variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => moveInjury(row.id, { rtp_phase: row.rtp_phase + 1 }), `Moved to step ${row.rtp_phase + 1}`)}>Next step</Button>
                  ) : (
                    <Button size="sm" className="min-h-11" disabled={saving} onClick={() => void save(() => moveInjury(row.id, { resolved_at: new Date().toISOString() }), 'Back to playing')}>Back to playing</Button>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      {adding ? <InjurySheet players={players} onClose={() => setAdding(false)} /> : null}
    </Panel>
  );
}
