import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { InjuriesPanel } from '@/components/academy/InjuriesPanel';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { bandLabel, nextWindow, quarterStart, summarise, type GrowthSummary } from '@/lib/academy/growth';
import { dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { addMeasurement, answerPlayDown, loadGrowth, loadLoad, loadPlayDowns, loadPlayers, submitPlayDown, type AcademyPlayer } from '@/services/academyService';

const LOW = 80;
const place = (percent: number) => `${Math.min(100, Math.max(0, ((percent - LOW) / (100 - LOW)) * 100))}%`;

function MeasureSheet({ players, measured, onClose }: { players: AcademyPlayer[]; measured: Set<string>; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState(players.find((entry) => !measured.has(entry.id))?.id ?? '');
  const [day, setDay] = useState(localDay());
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [predicted, setPredicted] = useState('');
  const [pain, setPain] = useState(false);
  const heightCm = Number(height);
  const predictedCm = predicted ? Number(predicted) : null;
  const tooSmall = predictedCm !== null && heightCm > 0 && predictedCm < heightCm;
  const submit = async () => {
    const ok = await save(
      () => addMeasurement({ player_id: player, measured_on: day, height_cm: heightCm, weight_kg: weight ? Number(weight) : null, predicted_adult_cm: predictedCm, joint_pain: pain }),
      'Measurement saved',
    );
    if (!ok) return;
    // Straight on to the next player: a squad is measured in one go.
    const left = players.filter((entry) => entry.id !== player && !measured.has(entry.id));
    setPlayer(left[0]?.id ?? '');
    setHeight('');
    setWeight('');
    setPredicted('');
    setPain(false);
  };
  return (
    <Sheet title="Record a measurement" detail="Predicted adult height comes from your Scottish FA growth screening." onClose={onClose}>
      <Field id="m-player" label="Player">
        <Choice id="m-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={players.map((entry) => ({ value: entry.id, label: `${shownName(entry)}, ${entry.teamName}${measured.has(entry.id) ? ' (done this quarter)' : ''}` }))} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="m-day" label="Measured on"><Input id="m-day" type="date" className="h-11 text-base" max={localDay()} value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        <Field id="m-height" label="Height, cm"><Input id="m-height" type="number" inputMode="decimal" step="0.1" className="h-11 text-base" value={height} onChange={(event) => setHeight(event.target.value)} /></Field>
        <Field id="m-weight" label="Weight, kg"><Input id="m-weight" type="number" inputMode="decimal" step="0.1" className="h-11 text-base" value={weight} onChange={(event) => setWeight(event.target.value)} /></Field>
        <Field id="m-predicted" label="Predicted adult height, cm"><Input id="m-predicted" type="number" inputMode="decimal" step="0.1" className="h-11 text-base" value={predicted} onChange={(event) => setPredicted(event.target.value)} /></Field>
      </div>
      {tooSmall ? <p role="alert" className="text-sm text-red-300">The predicted height is below today's height. Check both.</p> : null}
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={pain} onChange={(event) => setPain(event.target.checked)} />Pain or symptoms around a joint</label>
      <Button className="min-h-11 w-full" disabled={saving || !player || !day || !(heightCm > 0) || tooSmall} onClick={() => void submit()}>{saving ? 'Saving…' : 'Save and go to the next player'}</Button>
    </Sheet>
  );
}

function PlayDownPanel({ players, canChange }: { players: AcademyPlayer[]; canChange: boolean }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState('');
  const today = localDay();
  const window = nextWindow(today);
  const read = useQuery({ queryKey: ['academy', 'play-down', players.map((entry) => entry.id)], queryFn: () => loadPlayDowns(players.map((entry) => entry.id)) });
  return (
    <Panel title="Playing down an age group">
      <p className="text-sm text-muted-foreground">
        {window.open ? `The ${window.month} window is open.` : `The next window is ${window.month}.`} The Scottish FA approves each player for three months. Without an approval they can't play down.
      </p>
      <Loaded read={read}>
        {(rows) => {
          const latest = [...new Map([...rows].reverse().map((row) => [row.player_id, row])).values()];
          return (
            <>
              <ul className="mt-3 divide-y divide-border">
                {latest.map((row) => {
                  const who = players.find((entry) => entry.id === row.player_id);
                  const live = row.expires_on !== null && row.expires_on >= today;
                  return (
                    <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                      <span className="min-w-0 flex-1 font-medium">{shownName(who)}</span>
                      {row.status === 'approved' ? <Tag tone={live ? 'good' : 'bad'}>{live ? `Until ${dayText(row.expires_on)}` : `Ended ${dayText(row.expires_on)}`}</Tag> : <Tag tone={row.status === 'submitted' ? 'warn' : 'plain'}>{row.status === 'submitted' ? `Sent ${dayText(row.submitted_on)}` : 'Declined'}</Tag>}
                      {canChange && row.status === 'submitted' ? (
                        <>
                          <Button size="sm" className="min-h-11" disabled={saving} onClick={() => void save(() => answerPlayDown(row.id, today), 'Approval recorded')}>Approved today</Button>
                          <Button size="sm" variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => answerPlayDown(row.id, null), 'Recorded as declined')}>Declined</Button>
                        </>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {latest.length === 0 ? <Empty>No applications yet.</Empty> : null}
              {canChange ? (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <div className="min-w-48 flex-1">
                    <Field id="pd-player" label="Record an application you've sent"><Choice id="pd-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={players.map((entry) => ({ value: entry.id, label: shownName(entry) }))} /></Field>
                  </div>
                  <Button variant="outline" className="min-h-11" disabled={saving || !player} onClick={() => void save(() => submitPlayDown(player, today), 'Application recorded').then((ok) => ok && setPlayer(''))}>Record</Button>
                </div>
              ) : null}
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}

function GrowthBody({ academy, access }: AcademyContext) {
  const [measuring, setMeasuring] = useState(false);
  const today = localDay();
  const canMeasure = academy.growth_enabled && (access.physio || access.head || access.analyst);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'growth', academy.growth_enabled],
    queryFn: async () => {
      const [players, rows, load] = await Promise.all([loadPlayers(academy.id), academy.growth_enabled ? loadGrowth(academy.id) : [], loadLoad(academy.id)]);
      return { players, rows, load };
    },
  });
  return (
    <Loaded read={read}>
      {({ players, rows, load }) => {
        const summary = new Map<string, GrowthSummary>();
        for (const player of players) {
          const found = summarise(rows.filter((row) => row.player_id === player.id));
          if (found) summary.set(player.id, found);
        }
        const measured = new Set([...summary].filter(([, entry]) => entry.measuredOn >= quarterStart(today)).map(([id]) => id));
        const watch = players.filter((player) => (summary.get(player.id)?.signs ?? 0) >= 2);
        const teams = [...new Map(players.map((player) => [player.team_id, player.teamName]))];
        // Two or more logged weeks, or "usual" means nothing.
        const loads = load.filter((row) => row.weeks_logged >= 2 && row.usual_week > 0);
        return (
          <>
            <PageTitle
              title={!academy.growth_enabled ? 'Growth and load' : watch.length === 0 ? 'Nobody is growing unusually fast' : watch.length === 1 ? 'One player is growing fast' : `${watch.length} players are growing fast`}
              detail={academy.growth_enabled ? `${measured.size} of ${players.length} players measured this quarter` : undefined}
              action={canMeasure ? <Button className="min-h-11" onClick={() => setMeasuring(true)}>Record measurements</Button> : null}
            />
            {!academy.growth_enabled ? (
              <Panel title="Growth is switched off">
                <p className="text-sm text-muted-foreground">Height, weight and growth are health information about children. They can be recorded once the academy's data protection assessment is signed.</p>
                {access.head ? <Button asChild variant="outline" className="mt-4 min-h-11"><Link to={areaPath(academy.id, 'settings')}>Go to Settings</Link></Button> : null}
              </Panel>
            ) : (
              <>
                <Panel title="Share of predicted adult height">
                  {[...summary.values()].every((entry) => entry.percent === null) ? (
                    <Empty>No predicted heights yet. Add them with each player's measurement.</Empty>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex justify-between gap-2 pl-0 text-xs text-muted-foreground sm:pl-28"><span>Before, under 85%</span><span>Growth spurt</span><span>After, 96% and over</span></div>
                      {teams.map(([teamId, teamName]) => (
                        <div key={teamId} className="items-center gap-4 sm:flex">
                          <p className="w-24 shrink-0 text-sm font-medium">{teamName}</p>
                          <div className="relative h-14 flex-1 border-t border-border">
                            <span aria-hidden="true" className="absolute inset-y-0 bg-primary/20" style={{ left: place(85), right: `calc(100% - ${place(96)})` }} />
                            {players.filter((player) => player.team_id === teamId).map((player) => {
                              const entry = summary.get(player.id);
                              if (!entry || entry.percent === null) return null;
                              const flagged = entry.signs >= 2;
                              return (
                                <Link key={player.id} to={`/academy/${academy.id}/players/${player.id}`} aria-label={`${shownName(player)}, ${entry.percent}%`} title={`${shownName(player)}, ${entry.percent}%`} className="absolute top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ left: place(entry.percent) }}>
                                  <span className={`rounded-full ${flagged ? 'h-4 w-4 bg-amber-400' : 'h-3 w-3 bg-primary'}`} />
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>
                <Panel title="Keep an eye on">
                  {watch.length === 0 ? (
                    <Empty>Nobody shows two or more of the signs: 86% to 94% of adult height, growing over 8 cm a year{access.physio || access.head || access.analyst ? ', or pain around a joint' : ''}.</Empty>
                  ) : (
                    <ul className="divide-y divide-border">
                      {watch.map((player) => {
                        const entry = summary.get(player.id)!;
                        return (
                          <li key={player.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                            <Link to={`/academy/${academy.id}/players/${player.id}`} className="min-w-32 font-semibold underline-offset-4 hover:underline">{shownName(player)}</Link>
                            <span>{entry.percent}%{entry.band ? `, ${bandLabel[entry.band].toLowerCase()}` : ''}</span>
                            <span>{entry.cmPerYear === null ? 'Needs a second reading' : `${entry.cmPerYear} cm a year`}</span>
                            {entry.jointPain ? <Tag tone="warn">Joint pain</Tag> : null}
                            <span className="text-muted-foreground">{player.change ? `Training changed until ${dayText(player.change.until)}` : 'Training not changed'}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">These signs start a conversation with the physio. They don't decide who is picked.</p>
                </Panel>
              </>
            )}
            <Panel title="This week against each player's usual">
              {loads.length === 0 ? (
                <Empty>Not enough sessions logged yet. It needs two weeks of history for a player.</Empty>
              ) : (
                <ul className="space-y-3">
                  {loads.map((row) => {
                    const percent = Math.round((row.this_week / row.usual_week) * 100);
                    const player = players.find((entry) => entry.id === row.player_id);
                    return (
                      <li key={row.player_id} className="grid grid-cols-[6rem_1fr_4rem] items-center gap-3 text-sm">
                        <span className="truncate">{shownName(player)}</span>
                        <span aria-hidden="true" className="relative h-3 rounded-full bg-secondary">
                          <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${Math.min(100, percent / 2)}%` }} />
                          <span className="absolute -inset-y-1 left-1/2 w-0.5 bg-foreground" />
                        </span>
                        <span className="text-right tabular-nums">{percent}%</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted-foreground">The line marks the player's own average week over the last four. It doesn't predict injury.</p>
            </Panel>
            {academy.growth_enabled ? <PlayDownPanel players={players} canChange={canMeasure} /> : null}
            {access.physio ? <InjuriesPanel players={players} /> : null}
            {measuring ? <MeasureSheet players={players} measured={measured} onClose={() => setMeasuring(false)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Growth() {
  return <AcademyShell area="growth">{(context) => <GrowthBody {...context} />}</AcademyShell>;
}
