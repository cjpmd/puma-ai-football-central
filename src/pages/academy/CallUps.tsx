import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { guestName } from '@/components/academy/CallUp';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { callUpLabel, clashesWith, eventName } from '@/lib/academy/squads';
import { dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';
import { answerCallUp, endCallUp, loadCallUps, loadOtherSquads, loadPathwayTeams, loadTeams, setOtherSquad, type CallUpRow, type TeamRow } from '@/services/academySquadsService';

const when = (row: CallUpRow) => `${dayText(row.date)}${row.startTime ? ` at ${row.startTime}` : ''}`;

function AnswerSheet({ row, onClose }: { row: CallUpRow; onClose: () => void }) {
  const { save, saving } = useSave();
  const [note, setNote] = useState('');
  const answer = (agree: boolean) => void save(() => answerCallUp(row.id, agree, note), agree ? 'Agreed. The family will be asked.' : 'Answered').then((ok) => { if (ok) onClose(); });
  const clashes = clashesWith({ date: row.date, type: row.type, startTime: row.startTime, endTime: null }, row.commitments);
  return (
    <Sheet title={`${guestName(row)} for ${row.to}`} detail={`${eventName(row)}, ${when(row)}. Asked by ${row.askedBy}.`} onClose={onClose}>
      {row.note ? <p className="rounded-lg bg-secondary p-3 text-sm">"{row.note}"</p> : null}
      {clashes.length ? <ul className="space-y-1 text-sm">{clashes.map((clash) => <li key={clash.text} className={clash.sameTime ? 'text-destructive' : 'text-warning'}>{clash.text}</li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing else is close to it.</p>}
      <Field id="an-note" label={`A word for ${row.to}'s coach, if it helps`}><Input id="an-note" className="h-11 text-base" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3"><Button className="min-h-11" disabled={saving} onClick={() => answer(true)}>Agree</Button><Button variant="outline" className="min-h-11" disabled={saving} onClick={() => answer(false)}>Not this time</Button></div>
    </Sheet>
  );
}

function AvailableSheet({ players, teams, onClose }: { players: AcademyPlayer[]; teams: Pick<TeamRow, 'id' | 'name'>[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [playerId, setPlayerId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [until, setUntil] = useState('');
  const player = players.find((entry) => entry.id === playerId);
  return (
    <Sheet title="Make a player available" detail="That squad's coach can then call them up without asking. Their main squad stays the same, and the family can see it." onClose={onClose}>
      <Field id="av-player" label="Player"><Choice id="av-player" value={playerId} placeholder="Choose" options={players.map((entry) => ({ value: entry.id, label: `${shownName(entry)}, ${entry.teamName}` }))} onChange={(value) => { setPlayerId(value); setTeamId(''); }} /></Field>
      <Field id="av-team" label="Also available to"><Choice id="av-team" value={teamId} placeholder="Choose" options={teams.filter((team) => team.id !== player?.team_id).map((team) => ({ value: team.id, label: team.name }))} onChange={setTeamId} /></Field>
      <Field id="av-until" label="Until" hint="Leave empty for no end date"><Input id="av-until" type="date" className="h-11 text-base" min={localDay()} value={until} onChange={(event) => setUntil(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !playerId || !teamId} onClick={() => void save(() => setOtherSquad(playerId, teamId, true, until || null), 'Saved').then((ok) => { if (ok) onClose(); })}>Save</Button>
    </Sheet>
  );
}

function CallUpsBody({ academy, access }: AcademyContext) {
  const { save, saving } = useSave();
  const [open, setOpen] = useState<string | null>(null);
  const [ending, setEnding] = useState<string | null>(null);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'callups'],
    queryFn: async () => {
      const [rows, others, players, teams, upstairs] = await Promise.all([loadCallUps(academy.id), loadOtherSquads(academy.id), loadPlayers(academy.id), loadTeams(academy.id), loadPathwayTeams(academy.id)]);
      return { rows, others, players, teams, upstairs };
    },
  });
  return (
    <Loaded read={read}>
      {({ rows, others, players, teams, upstairs }) => {
        const mine = rows.filter((row) => row.mayAnswer);
        const rest = rows.filter((row) => !row.mayAnswer);
        const answering = rows.find((row) => row.id === open);
        const byPlayer = new Map(players.map((player) => [player.id, player]));
        const known = others.filter((row) => byPlayer.has(row.playerId));
        return (
          <>
            <PageTitle title="Call-ups" detail="A player has one main squad, and can play for another for a match, a session or a trip. Going up to a club team, such as the First Team, needs whoever leads the academy to agree." />
            {mine.length ? (
              <Panel title="Waiting for you">
                <ul className="divide-y divide-border">
                  {mine.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                      <span className="min-w-0 flex-1 basis-52"><span className="block font-semibold">{guestName(row)} for {row.to}</span><span className="block text-muted-foreground">{eventName(row)}, {when(row)}. Asked by {row.askedBy}</span></span>
                      <Button className="min-h-11" aria-label={`Answer for ${guestName(row)}`} onClick={() => setOpen(row.id)}>Answer</Button>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
            <Panel title="Coming up" action={<Button variant="outline" size="sm" className="min-h-11" asChild><Link to={areaPath(academy.id, 'fixtures')}>Call someone up</Link></Button>}>
              {rest.length === 0 ? <Empty>No call-ups. Choose a fixture, then Call up.</Empty> : (
                <ul className="divide-y divide-border">
                  {rest.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                      <span className="min-w-0 flex-1 basis-52"><span className="block font-semibold">{guestName(row)}, {row.from}</span><span className="block text-muted-foreground">{row.to} {eventName(row)}, {when(row)}{row.answerNote ? `. "${row.answerNote}"` : ''}</span></span>
                      <Tag tone={row.status === 'agreed' ? 'good' : row.status === 'declined' ? 'bad' : 'warn'}>{callUpLabel[row.status]}</Tag>
                      {row.mayEnd ? <Button variant={ending === row.id ? 'destructive' : 'outline'} size="sm" className="min-h-11" disabled={saving} aria-label={`${ending === row.id ? 'Yes, call off' : 'Call off'} ${guestName(row)}`} onClick={() => (ending === row.id ? void save(() => endCallUp(row.id), 'Called off').then(() => setEnding(null)) : setEnding(row.id))}>{ending === row.id ? 'Yes, call off' : 'Call off'}</Button> : null}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Also available to another squad" action={access.head && teams.length + upstairs.length > 1 ? <Button variant="outline" size="sm" className="min-h-11" onClick={() => setOpen('available')}>Make a player available</Button> : null}>
              {known.length === 0 ? <Empty>{access.head ? 'Nobody. Use this for a player who regularly turns out for two squads.' : 'Nobody. The head of academy decides this.'}</Empty> : (
                <ul className="divide-y divide-border">
                  {known.map((row) => {
                    const player = byPlayer.get(row.playerId)!;
                    return (
                      <li key={`${row.playerId}${row.teamId}`} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        <span className="min-w-0 flex-1 basis-52"><span className="block font-semibold">{shownName(player)}, {player.teamName}</span><span className="block text-muted-foreground">Also {row.teamName}{row.until ? `, until ${dayText(row.until, true)}` : ''}</span></span>
                        {access.head ? <Button variant="outline" size="sm" className="min-h-11" disabled={saving} aria-label={`Stop ${shownName(player)} being available to ${row.teamName}`} onClick={() => void save(() => setOtherSquad(row.playerId, row.teamId, false, null), 'Stopped')}>Stop</Button> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
            {answering ? <AnswerSheet row={answering} onClose={() => setOpen(null)} /> : null}
            {open === 'available' ? <AvailableSheet players={players} teams={[...teams, ...upstairs.map((team) => ({ id: team.teamId, name: team.teamName }))]} onClose={() => setOpen(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function CallUps() {
  return <AcademyShell area="callups">{(context) => <CallUpsBody {...context} />}</AcademyShell>;
}
