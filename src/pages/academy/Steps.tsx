import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { playerOptions, useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { milestoneKinds, milestoneLabel, type MilestoneKind } from '@/lib/academy/growing';
import { dayText, localDay, seasonOf } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { addMilestone, loadMilestones, removeMilestone, type Milestone } from '@/services/academyGrowingService';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';

function StepSheet({ players, onClose }: { players: AcademyPlayer[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState('');
  const [kind, setKind] = useState<MilestoneKind>('trained_up');
  const [day, setDay] = useState(localDay());
  const [until, setUntil] = useState('');
  const [detail, setDetail] = useState('');
  const lasts = kind === 'loan' || kind === 'dual_registration' || kind === 'contract';
  return (
    <Sheet title="Add a step" detail="The family sees it, and it goes in the player's passport." onClose={onClose}>
      <Field id="s-player" label="Player"><Choice id="s-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={playerOptions(players)} /></Field>
      <Field id="s-kind" label="What happened"><Choice id="s-kind" value={kind} onChange={(value) => setKind(value as MilestoneKind)} options={milestoneKinds.map((value) => ({ value, label: milestoneLabel[value] }))} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="s-day" label={lasts ? 'From' : 'Day'}><Input id="s-day" type="date" className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        {lasts ? <Field id="s-until" label="Until"><Input id="s-until" type="date" min={day} className="h-11 text-base" value={until} onChange={(event) => setUntil(event.target.value)} /></Field> : null}
      </div>
      <Field id="s-detail" label={lasts ? 'Club' : 'Details'}><Input id="s-detail" className="h-11 text-base" maxLength={200} value={detail} onChange={(event) => setDetail(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !player || !day || (lasts && !!until && until < day)} onClick={() => void save(() => addMilestone({ player_id: player, kind, happened_on: day, ends_on: lasts ? until || null : null, detail: detail.trim() || null }), 'Step added').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Add it'}</Button>
    </Sheet>
  );
}

function StepsView({ players, rows }: { players: AcademyPlayer[]; rows: Milestone[] }) {
  const { save, saving } = useSave();
  const { squad, picker } = useSquad(players);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const today = localDay();
  const season = seasonOf(today);
  const shown = rows.filter((row) => squad.some((player) => player.id === row.player_id));
  const thisSeason = shown.filter((row) => row.happened_on >= season.from);
  const counts = milestoneKinds.map((kind) => ({ kind, players: new Set(thisSeason.filter((row) => row.kind === kind).map((row) => row.player_id)).size })).filter((entry) => entry.players);
  const away = shown.filter((row) => (row.kind === 'loan' || row.kind === 'dual_registration') && row.happened_on <= today && (!row.ends_on || row.ends_on >= today));
  const nameOf = (id: string) => shownName(players.find((player) => player.id === id));
  return (
    <>
      <PageTitle title="First-team steps" detail="Training up, loans, first-team days and debuts, in one place." action={<><Button className="min-h-11" disabled={squad.length === 0} onClick={() => setAdding(true)}>Add a step</Button>{picker}</>} />
      {away.length ? <Panel title="With another club now"><ul className="divide-y divide-border">{away.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><span><span className="font-semibold">{nameOf(row.player_id)}</span>, {milestoneLabel[row.kind as MilestoneKind].toLowerCase()}{row.detail ? `, ${row.detail}` : ''}</span><Tag>{row.ends_on ? `Until ${dayText(row.ends_on, true)}` : 'No end date'}</Tag></li>)}</ul></Panel> : null}
      {counts.length ? <Panel title={`Players this season, ${season.label}`}><dl className="grid gap-x-8 sm:grid-cols-2">{counts.map((entry) => <div key={entry.kind} className="flex justify-between gap-4 border-b border-border py-2.5 text-sm"><dt>{milestoneLabel[entry.kind]}</dt><dd className="font-semibold tabular-nums">{entry.players}</dd></div>)}</dl></Panel> : null}
      <Panel title="Every step">
        {shown.length === 0 ? <Empty>None yet. A first session with the squad above is a good place to start.</Empty> : (
          <ul className="divide-y divide-border">
            {shown.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="min-w-0 flex-1 basis-56"><span className="font-semibold">{nameOf(row.player_id)}</span>, {milestoneLabel[row.kind as MilestoneKind].toLowerCase()}<span className="block text-muted-foreground">{[dayText(row.happened_on, true), row.detail].filter(Boolean).join(', ')}</span></span>
                <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${milestoneLabel[row.kind as MilestoneKind]} for ${nameOf(row.player_id)}`} onClick={() => (removing === row.id ? void save(() => removeMilestone(row.id), 'Removed') : setRemoving(row.id))}>{removing === row.id ? 'Yes, remove it' : 'Remove'}</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {adding ? <StepSheet players={squad} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function StepsBody({ academy }: AcademyContext) {
  const read = useQuery({
    queryKey: ['academy', academy.id, 'steps'],
    queryFn: async () => {
      const players = await loadPlayers(academy.id);
      return { players, rows: await loadMilestones(players.map((player) => player.id)) };
    },
  });
  return <Loaded read={read}>{(data) => <StepsView {...data} />}</Loaded>;
}

export default function Steps() {
  return <AcademyShell area="steps">{(context) => <StepsBody {...context} />}</AcademyShell>;
}
