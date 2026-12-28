import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { guestName } from '@/components/academy/CallUp';
import { Choice, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { moveWords } from '@/lib/academy/squads';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { Link } from '@/lib/router-compat';
import { cancelYearMove, changeYearMoveDay, confirmYearMove, decideYearMove, loadTeams, loadYearMove, startYearMove, undoYearMove, type TeamRow, type YearMove as Move, type YearMovePlayer } from '@/services/academySquadsService';

type Open = NonNullable<Move['open']>;

function PlayerRow({ move, player, teams }: { move: Open; player: YearMovePlayer; teams: TeamRow[] }) {
  const { save, saving } = useSave();
  const value = player.what === 'move' ? player.to! : player.what;
  const decide = (next: string) => void save(() => (next === 'stay' || next === 'leave' ? decideYearMove(move.id, [player.id], next, null) : decideYearMove(move.id, [player.id], 'move', next)), 'Saved');
  const from = teams.find((team) => team.id === player.from)?.name;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm">
      <span className="min-w-0 flex-1 basis-40"><span className="block font-medium">{guestName(player)}</span><span className="block text-muted-foreground">{player.age ? `Under ${player.age} then${player.what === 'choose' ? ', and there is no squad for that age' : ''}` : `Number ${player.number}`}</span></span>
      {player.what === 'choose' ? <Tag tone="bad">Decide</Tag> : player.changed ? <Tag>Your choice</Tag> : null}
      <span className="w-full sm:w-56">
        <label htmlFor={`m-${player.id}`} className="sr-only">Next year for {guestName(player)}</label>
        <Choice id={`m-${player.id}`} value={value === 'choose' ? '' : value} {...(value === 'choose' ? { placeholder: 'Choose' } : {})} onChange={(next) => { if (next && !saving) decide(next); }}
          options={[{ value: 'stay', label: `Stay in ${from}` }, ...teams.filter((team) => team.id !== player.from).map((team) => ({ value: team.id, label: `Move to ${team.name}` })), { value: 'leave', label: 'Leave the academy' }]} />
      </span>
    </li>
  );
}

function DayField({ move, busy, change }: { move: Open; busy: boolean; change: (day: string) => void }) {
  const [day, setDay] = useState(move.day);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-2"><label htmlFor="y-day" className="block text-sm font-medium">Everyone moves on</label><Input id="y-day" type="date" className="h-11 text-base" min={localDay()} max={addDays(localDay(), 400)} value={day} onChange={(event) => setDay(event.target.value)} /></div>
      {day !== move.day ? <Button variant="outline" className="min-h-11" disabled={busy || !day} onClick={() => change(day)}>Change the day</Button> : null}
    </div>
  );
}

function YearMoveBody({ academy }: AcademyContext) {
  const { save, saving } = useSave();
  const { refreshUserData } = useAuth();
  const [open, setOpen] = useState<'confirm' | 'cancel' | 'undo' | null>(null);
  const today = localDay();
  const read = useQuery({
    queryKey: ['academy', academy.id, 'yearmove'],
    queryFn: async () => {
      const [move, teams] = await Promise.all([loadYearMove(academy.id), loadTeams(academy.id)]);
      return { move, teams };
    },
  });
  const run = async (work: () => Promise<unknown>, said: string) => {
    if (await save(work, said)) setOpen(null);
  };
  return (
    <Loaded read={read}>
      {({ move, teams }) => {
        const now = move.open;
        const last = move.last;
        const left = now?.players.filter((player) => player.what === 'choose').length ?? 0;
        return (
          <>
            <PageTitle title="End of year" detail="Everyone moves up together on one day. Each player's record goes with them, and the old squad keeps its results." />
            {last ? (
              <Panel title={`Moved on ${dayText(last.day)}`} action={<Button variant="outline" size="sm" className="min-h-11" onClick={() => setOpen('undo')}>Undo it</Button>}>
                <p className="text-sm text-muted-foreground">{last.moved} moved and {last.left} left{last.by ? `, confirmed by ${last.by}` : ''}. You can undo it until {dayText(last.undoUntil)}.</p>
              </Panel>
            ) : null}
            {!now ? (
              <Panel>
                <p className="max-w-xl">Start when you're ready to plan. Each player gets a suggestion from the year they were born in and what you've decided in <Link className="underline underline-offset-4" to={areaPath(academy.id, 'season')}>Next season</Link>. You change anyone you like, and nothing happens until you confirm.</p>
                <p className="mt-2 text-sm text-muted-foreground">{move.fromRules ? `${academy.book.name} changes age groups on ${dayText(move.suggested)}, so that's the day suggested.` : `Suggested day: ${dayText(move.suggested, true)}, when your squads' season starts. No rule on it was found for ${academy.book.name}.`}</p>
                <Button className="mt-4 min-h-11" disabled={saving || teams.length === 0} onClick={() => void save(() => startYearMove(academy.id), 'Suggestions are ready')}>Plan the move</Button>
              </Panel>
            ) : (
              <>
                <Panel>
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-lg font-semibold">{moveWords(now.players)}</p>
                      <p className="text-sm text-muted-foreground">{now.status === 'set' ? `Confirmed${now.by ? ` by ${now.by}` : ''}. It happens on ${dayText(now.day, true)}, and you can still change anyone before then.` : left ? 'Somebody still needs a decision before you can confirm.' : 'Nothing has happened yet.'}</p>
                    </div>
                    <DayField key={now.day} move={now} busy={saving} change={(day) => void save(() => changeYearMoveDay(now.id, day), 'Day changed. Check the suggestions, then confirm.')} />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {now.status === 'draft' ? <Button className="min-h-11" disabled={saving || left > 0 || now.players.length === 0} onClick={() => setOpen('confirm')}>Confirm the move</Button> : null}
                    {now.status === 'draft' ? <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => startYearMove(academy.id), 'Up to date')}>Look for new players</Button> : null}
                    <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => setOpen('cancel')}>{now.status === 'set' ? 'Cancel the move' : 'Throw the plan away'}</Button>
                  </div>
                </Panel>
                {teams.filter((team) => now.players.some((player) => player.from === team.id)).map((team) => (
                  <Panel key={team.id} title={team.name}>
                    <ul className="divide-y divide-border">{now.players.filter((player) => player.from === team.id).map((player) => <PlayerRow key={player.id} move={now} player={player} teams={teams} />)}</ul>
                  </Panel>
                ))}
              </>
            )}
            {open === 'confirm' && now ? (
              <Sheet title="Confirm the move" detail={moveWords(now.players)} onClose={() => setOpen(null)}>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  <li>{now.day <= today ? 'It happens as soon as you press the button.' : `It happens by itself early on ${dayText(now.day, true)}.`}</li>
                  <li>Families move with their children and see the new squad's calendar.</li>
                  <li>Each player keeps their number if it's free.</li>
                  <li>No alert is sent, so tell families first, in person where a player is leaving.</li>
                  <li>You can undo it for four weeks.</li>
                </ul>
                <Button className="min-h-11 w-full" disabled={saving} onClick={() => void run(async () => { if ((await confirmYearMove(now.id)) === 'done') await refreshUserData(); }, now.day <= today ? 'Everyone has moved' : 'Confirmed')}>{now.day <= today ? 'Move everyone now' : `Confirm for ${dayText(now.day)}`}</Button>
              </Sheet>
            ) : null}
            {open === 'cancel' && now ? (
              <Sheet title={now.status === 'set' ? 'Cancel the move?' : 'Throw the plan away?'} detail="Everyone stays where they are. The choices you've made here are lost." onClose={() => setOpen(null)}>
                <Button variant="destructive" className="min-h-11 w-full" disabled={saving} onClick={() => void run(() => cancelYearMove(now.id), 'Cancelled')}>Yes, everyone stays</Button>
              </Sheet>
            ) : null}
            {open === 'undo' && last ? (
              <Sheet title="Undo the move?" detail="Everyone goes back to the squad and number they had, with their families, and those who left come back. Anyone you've moved by hand since stays where they are." onClose={() => setOpen(null)}>
                <Button variant="destructive" className="min-h-11 w-full" disabled={saving} onClick={() => void run(async () => { await undoYearMove(last.id); await refreshUserData(); }, 'Everyone is back')}>Yes, put everyone back</Button>
              </Sheet>
            ) : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function YearMove() {
  return <AcademyShell area="yearmove">{(context) => <YearMoveBody {...context} />}</AcademyShell>;
}
