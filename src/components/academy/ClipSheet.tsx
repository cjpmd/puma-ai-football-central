import { useState } from 'react';
import { Choice, Field, Sheet, useSave } from '@/components/academy/parts';
import { playerOptions } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { clipSeconds, moments, momentsLabel, positionLabel, positions } from '@/lib/academy/growing';
import { audienceLabel } from '@/lib/academy/rules';
import { addClip } from '@/services/academyCareService';
import type { AcademyPlayer } from '@/services/academyService';

/** Links a video to one player's goal, and can ask them what they saw. */
export function ClipSheet({ players, player: first, goals, onClose }: { players: AcademyPlayer[]; player: string; goals: { id: string; player_id: string; title: string }[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState(first);
  const theirs = goals.filter((goal) => goal.player_id === player);
  const [chosen, setGoal] = useState('');
  const goal = theirs.some((entry) => entry.id === chosen) ? chosen : theirs.length === 1 ? theirs[0]!.id : '';
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [start, setStart] = useState('');
  const [position, setPosition] = useState('');
  const [moment, setMoment] = useState('');
  const [question, setQuestion] = useState('');
  const [audience, setAudience] = useState<'family' | 'staff'>('family');
  const badLink = url.trim() !== '' && !url.trim().startsWith('https://');
  const seconds = clipSeconds(start);
  const badStart = start.trim() !== '' && seconds === null;
  const row = { goal_id: goal, player_id: player, title: title.trim(), url: url.trim(), audience, position: position || null, moment: moment || null, starts_at_seconds: seconds, question: audience === 'family' ? question.trim() || null : null };
  return (
    <Sheet title="Add a clip" detail="Link to a video that shows the goal. Check that other children in it may be shown to this family." onClose={onClose}>
      {players.length > 1 ? <Field id="clip-player" label="Player"><Choice id="clip-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={playerOptions(players)} /></Field> : null}
      <Field id="clip-goal" label="Goal" {...(player && theirs.length === 0 ? { hint: 'Set a goal on their record first' } : {})}><Choice id="clip-goal" value={goal} onChange={setGoal} placeholder="Choose a goal" options={theirs.map((entry) => ({ value: entry.id, label: entry.title }))} /></Field>
      <Field id="clip-title" label="What it shows"><Input id="clip-title" className="h-11 text-base" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <Field id="clip-url" label="Link" {...(badLink ? { hint: 'The link needs to start with https://' } : {})}><Input id="clip-url" type="url" className="h-11 text-base" maxLength={500} value={url} onChange={(event) => setUrl(event.target.value)} /></Field>
        <Field id="clip-start" label="Starts at" {...(badStart ? { hint: 'Like 12:30' } : {})}><Input id="clip-start" className="h-11 text-base" placeholder="12:30" value={start} onChange={(event) => setStart(event.target.value)} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field id="clip-position" label="Position"><Choice id="clip-position" value={position} onChange={setPosition} placeholder="Any" options={positions.map((value) => ({ value, label: positionLabel[value] }))} /></Field>
        <Field id="clip-moment" label="Moment"><Choice id="clip-moment" value={moment} onChange={setMoment} placeholder="Any" options={moments.map((value) => ({ value, label: momentsLabel[value] }))} /></Field>
      </div>
      <Field id="clip-who" label="Who can see it?"><Choice id="clip-who" value={audience} onChange={(value) => setAudience(value as 'family' | 'staff')} options={[{ value: 'family', label: audienceLabel.family }, { value: 'staff', label: audienceLabel.staff }]} /></Field>
      {audience === 'family' ? <Field id="clip-question" label="A question for the player" hint="For example: what did you see before you turned?"><Input id="clip-question" className="h-11 text-base" maxLength={300} value={question} onChange={(event) => setQuestion(event.target.value)} /></Field> : null}
      <Button className="min-h-11 w-full" disabled={saving || !goal || !title.trim() || !url.trim() || badLink || badStart} onClick={() => void save(() => addClip(row), 'Clip added').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Add clip'}</Button>
    </Sheet>
  );
}
