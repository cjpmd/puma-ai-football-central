import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { PlayerTicks, useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { hoursText, kindLabel, practiceKinds, tooMuch, usualFootball, weekTo, type TimeRow } from '@/lib/academy/growing';
import { localDay, seasonOf } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { loadAges, loadBallTime, loadPlayingTime, logSquadTraining, type AgeRow, type PlayingTime } from '@/services/academyGrowingService';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';

const head = 'py-2 pr-4 font-medium';
const cell = 'py-3 pr-4 tabular-nums';

function TrainingSheet({ team, teamName, squad, onClose }: { team: string; teamName: string; squad: AcademyPlayer[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [day, setDay] = useState(localDay());
  const [minutes, setMinutes] = useState('90');
  const [there, setThere] = useState(squad.map((player) => player.id));
  const length = Number(minutes);
  const ready = !!day && Number.isInteger(length) && length >= 1 && length <= 300;
  return (
    <Sheet title={`Training, ${teamName}`} detail="Saving the same day again replaces it." onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field id="t-day" label="Day"><Input id="t-day" type="date" max={localDay()} className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        <Field id="t-min" label="Minutes"><Input id="t-min" type="number" inputMode="numeric" min={1} max={300} className="h-11 text-base" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></Field>
      </div>
      <PlayerTicks legend="Who was there" players={squad} chosen={there} onChange={setThere} />
      <Button className="min-h-11 w-full" disabled={saving || !ready} onClick={() => void save(() => logSquadTraining(team, day, length, there), 'Training saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

const colours: Record<string, string> = { club: 'bg-sky-400', match: 'bg-emerald-400', home: 'bg-amber-300', school: 'bg-violet-400', grassroots: 'bg-rose-400', other_sport: 'bg-zinc-500' };

function BallTime({ squad, time, ages, today, canLog, onLog }: { squad: AcademyPlayer[]; time: Map<string, TimeRow[]>; ages: AgeRow[]; today: string; canLog: boolean; onLog: () => void }) {
  const age = new Map(ages.map((row) => [row.player_id, row.age]));
  const rows = squad.map((player) => ({ player, week: weekTo(time.get(player.id) ?? [], today), usual: usualFootball(time.get(player.id) ?? [], today) })).sort((a, b) => a.week.football - b.week.football);
  const most = Math.max(1, ...rows.map((row) => row.week.football + row.week.otherSport));
  return (
    <Panel title="Time on the ball, last seven days" action={canLog ? <Button className="min-h-11" onClick={onLog}>Add training</Button> : null}>
      <ul aria-hidden="true" className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{practiceKinds.map((kind) => <li key={kind} className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${colours[kind]}`} />{kindLabel[kind]}</li>)}</ul>
      <ul className="divide-y divide-border">
        {rows.map(({ player, week, usual }) => (
          <li key={player.id} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">{shownName(player)}</span>
              <span className="text-sm tabular-nums"><strong className="font-semibold">{hoursText(week.football)}</strong> on {week.days} {week.days === 1 ? 'day' : 'days'}<span className="text-muted-foreground">, usually {hoursText(usual)}</span></span>
            </div>
            <div role="img" aria-label={practiceKinds.filter((kind) => week.byKind[kind]).map((kind) => `${kindLabel[kind]} ${hoursText(week.byKind[kind]!)}`).join(', ') || 'Nothing logged'} className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-sm bg-secondary">
              {practiceKinds.map((kind) => (week.byKind[kind] ? <span key={kind} className={colours[kind]} style={{ width: `${(week.byKind[kind]! / most) * 100}%` }} /> : null))}
            </div>
            {tooMuch(week, age.get(player.id) ?? null) || week.active === 7 ? (
              <p className="mt-2 flex flex-wrap gap-2">
                {tooMuch(week, age.get(player.id) ?? null) ? <Tag tone="warn">More hours of organised sport than their age</Tag> : null}
                {week.active === 7 ? <Tag tone="warn">No day off</Tag> : null}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-2xl text-xs text-muted-foreground">Families add practice at home, at school and with other teams, so a short bar may only mean nobody has logged it. More hours of organised sport a week than years of age is linked with more overuse injuries: a reason to talk to the family, not a prediction.</p>
    </Panel>
  );
}

function Minutes({ squad, playing, season }: { squad: AcademyPlayer[]; playing: PlayingTime[]; season: string }) {
  const found = new Map(playing.map((row) => [row.player_id, row]));
  const share = (row: PlayingTime | undefined) => (row && row.possible_minutes > 0 ? row.squad_minutes / row.possible_minutes : null);
  const rows = squad.map((player) => ({ player, row: found.get(player.id) })).sort((a, b) => (share(a.row) ?? 2) - (share(b.row) ?? 2));
  return (
    <Panel title={`Playing time, ${season}`}>
      {rows.every(({ row }) => !row || (row.matches === 0 && row.squad_matches === 0)) ? <Empty>No match minutes are recorded yet. They come from each match's team sheet.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="text-left text-muted-foreground"><tr><th scope="col" className={head}>Player</th><th scope="col" className={head}>Of the squad's minutes</th><th scope="col" className={head}>Matches</th><th scope="col" className={head}>Minutes</th><th scope="col" className={head}>Positions</th></tr></thead>
            <tbody>
              {rows.map(({ player, row }) => {
                const part = share(row);
                const total = (row?.positions ?? []).reduce((sum, entry) => sum + entry.minutes, 0);
                return (
                  <tr key={player.id} className="border-t border-border align-top">
                    <th scope="row" className="py-3 pr-4 text-left font-semibold">{shownName(player)}</th>
                    <td className={`${cell} ${part !== null && part < 0.5 ? 'font-semibold text-amber-300' : ''}`}>{part === null ? 'None played' : `${Math.round(part * 100)}%`}</td>
                    <td className={cell}>{row?.matches ?? 0}{row?.other_team_matches ? <span className="block text-xs text-muted-foreground">{row.other_team_matches} for another squad</span> : null}</td>
                    <td className={cell}>{row?.minutes ?? 0}</td>
                    <td className="py-3">{(row?.positions ?? []).slice(0, 3).map((entry) => `${entry.position} ${Math.round((entry.minutes / total) * 100)}%`).join(', ') || 'Not recorded'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Amber is under half. Matches missed through injury or absence count too, so check before you act on it.</p>
    </Panel>
  );
}

type Data = { players: AcademyPlayer[]; time: Map<string, TimeRow[]>; playing: PlayingTime[]; ages: AgeRow[] };
function PlayingView({ data, academy, access }: { data: Data } & AcademyContext) {
  const today = localDay();
  const { squad, team, teamName, picker } = useSquad(data.players, false);
  const [logging, setLogging] = useState(false);
  return (
    <>
      <PageTitle title="Playing time" action={picker} />
      {squad.length === 0 ? <Panel><Empty>No players in your squads yet.</Empty></Panel> : (
        <>
          {academy.practice_enabled ? <BallTime squad={squad} time={data.time} ages={data.ages} today={today} canLog={access.coach} onLog={() => setLogging(true)} /> : <Panel title="Time on the ball"><Empty>{access.head ? 'Switch on practice in Settings, once the data protection assessment covers it.' : "The academy hasn't switched this on yet."}</Empty></Panel>}
          <Minutes squad={squad} playing={data.playing} season={seasonOf(today).label} />
        </>
      )}
      {logging ? <TrainingSheet key={team} team={team} teamName={teamName} squad={squad} onClose={() => setLogging(false)} /> : null}
    </>
  );
}

function PlayingBody(context: AcademyContext) {
  const { academy } = context;
  const read = useQuery({
    queryKey: ['academy', academy.id, 'playing'],
    queryFn: async (): Promise<Data> => {
      const [players, time, playing, ages] = await Promise.all([loadPlayers(academy.id), loadBallTime(academy.id), loadPlayingTime(academy.id, seasonOf(localDay()).from), loadAges(academy.id)]);
      return { players, time, playing, ages };
    },
  });
  return <Loaded read={read}>{(data) => <PlayingView data={data} {...context} />}</Loaded>;
}

export default function Playing() {
  return <AcademyShell area="playing">{(context) => <PlayingBody {...context} />}</AcademyShell>;
}
