import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { playerOptions, PlayerTicks, useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { quarterCounts } from '@/lib/academy/growing';
import { quarterLabels, type Rulebook } from '@/lib/academy/scouting';
import { summarise } from '@/lib/academy/growth';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadAges, loadBandGroups, loadFutures, planBandGroup, removeBandGroup, removeFutures, saveFutures, type AgeRow, type Futures } from '@/services/academyGrowingService';
import { loadGrowth, loadPlayers, type AcademyPlayer, type GrowthRow } from '@/services/academyService';

function FuturesSheet({ players, taken, player: first, row, onClose }: { players: AcademyPlayer[]; taken: Set<string>; player: AcademyPlayer | null; row: Futures | undefined; onClose: () => void }) {
  const { save, saving } = useSave();
  const [player, setPlayer] = useState(first?.id ?? '');
  const [why, setWhy] = useState(row?.why ?? '');
  const [support, setSupport] = useState(row?.support ?? '');
  const [review, setReview] = useState(row?.review_on ?? addDays(localDay(), 90));
  const [told, setTold] = useState(row?.family_told_on ?? '');
  const [removing, setRemoving] = useState(false);
  return (
    <Sheet title={first ? `${shownName(first)}, Futures` : 'Add to Futures'} detail="For players you mean to be patient with. Only coaches see this list." onClose={onClose}>
      {first ? null : <Field id="f-player" label="Player"><Choice id="f-player" value={player} onChange={setPlayer} placeholder="Choose a player" options={playerOptions(players.filter((entry) => !taken.has(entry.id)))} /></Field>}
      <Field id="f-why" label="Why wait?"><Textarea id="f-why" rows={2} maxLength={500} value={why} onChange={(event) => setWhy(event.target.value)} /></Field>
      <Field id="f-support" label="What will they get?" hint="For example: sessions with the squad below, or dual registration"><Textarea id="f-support" rows={2} maxLength={500} value={support} onChange={(event) => setSupport(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="f-review" label="Look again on"><Input id="f-review" type="date" className="h-11 text-base" value={review} onChange={(event) => setReview(event.target.value)} /></Field>
        <Field id="f-told" label="Family told on"><Input id="f-told" type="date" max={localDay()} className="h-11 text-base" value={told} onChange={(event) => setTold(event.target.value)} /></Field>
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !player || !why.trim() || !support.trim() || !review} onClick={() => void save(() => saveFutures(!row, player, { why: why.trim(), support: support.trim(), review_on: review, family_told_on: told || null }), 'Saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
      {row ? <Button variant="ghost" className="min-h-11 w-full" disabled={saving} onClick={() => (removing ? void save(() => removeFutures(row.player_id), 'Taken off the list').then((ok) => ok && onClose()) : setRemoving(true))}>{removing ? 'Yes, take them off' : 'Take off the list'}</Button> : null}
    </Sheet>
  );
}

function GroupSheet({ academyId, players, percent, onClose }: { academyId: string; players: AcademyPlayer[]; percent: Map<string, number>; onClose: () => void }) {
  const { save, saving } = useSave();
  const measured = players.filter((player) => percent.has(player.id)).sort((a, b) => percent.get(a.id)! - percent.get(b.id)!);
  const [low, setLow] = useState('85');
  const [high, setHigh] = useState('90');
  const [title, setTitle] = useState('Mixed-age session');
  const [day, setDay] = useState(addDays(localDay(), 7));
  const [time, setTime] = useState('18:00');
  const [place, setPlace] = useState('');
  const inBand = (from: string, to: string) => measured.filter((player) => percent.get(player.id)! >= Number(from) && percent.get(player.id)! < Number(to)).map((player) => player.id);
  const [chosen, setChosen] = useState(() => inBand('85', '90'));
  return (
    <Sheet title="Plan a mixed-age group" detail="Players at a similar stage of growth, whatever their squad. Families see the name, day, time and place." onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field id="g-low" label="From, % of adult height"><Input id="g-low" type="number" inputMode="numeric" className="h-11 text-base" value={low} onChange={(event) => { setLow(event.target.value); setChosen(inBand(event.target.value, high)); }} /></Field>
        <Field id="g-high" label="Up to, %"><Input id="g-high" type="number" inputMode="numeric" className="h-11 text-base" value={high} onChange={(event) => { setHigh(event.target.value); setChosen(inBand(low, event.target.value)); }} /></Field>
      </div>
      <PlayerTicks legend="Players" players={measured} chosen={chosen} onChange={setChosen} note={(player) => `${percent.get(player.id)}%, ${player.teamName}`} />
      <Field id="g-title" label="Name families will see" hint="Keep growth out of it"><Input id="g-title" className="h-11 text-base" maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="g-day" label="Day"><Input id="g-day" type="date" min={localDay()} className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        <Field id="g-time" label="Time"><Input id="g-time" type="time" className="h-11 text-base" value={time} onChange={(event) => setTime(event.target.value)} /></Field>
      </div>
      <Field id="g-place" label="Where"><Input id="g-place" className="h-11 text-base" maxLength={160} value={place} onChange={(event) => setPlace(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !title.trim() || !day || chosen.length === 0} onClick={() => void save(() => planBandGroup(academyId, { title, day, time, place, playerIds: chosen }), 'Group planned').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Plan it and show families'}</Button>
    </Sheet>
  );
}

function Quarters({ squad, ages, book }: { squad: AcademyPlayer[]; ages: AgeRow[]; book: Rulebook }) {
  const labels = quarterLabels(book);
  const quarter = new Map(ages.map((row) => [row.player_id, row.quarter]));
  const counts = quarterCounts(squad.flatMap((player) => quarter.get(player.id) ?? []));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const firstHalf = counts[0] + counts[1];
  return (
    <Panel title="When they were born">
      {total === 0 ? <Empty>No birth dates are recorded.</Empty> : (
        <>
          <p className="mb-4 max-w-2xl">{firstHalf} of {total} were born in the first half of the age group's year. If selection were blind to birth month you'd expect about {Math.round(total / 2)}.</p>
          <dl className="space-y-3">
            {counts.map((count, index) => (
              <div key={labels[index]} className="grid grid-cols-[11.5rem_1fr_2rem] items-center gap-3 text-sm">
                <dt>{labels[index]}</dt>
                <dd aria-hidden="true" className="h-4 rounded-sm bg-secondary"><span className="block h-full rounded-sm bg-primary" style={{ width: `${(count / Math.max(...counts)) * 100}%` }} /></dd>
                <dd className="text-right font-semibold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </Panel>
  );
}

interface Data {
  players: AcademyPlayer[];
  ages: AgeRow[];
  growth: GrowthRow[];
  futures: Futures[];
  groups: Awaited<ReturnType<typeof loadBandGroups>>;
}
function LateView({ data, academy }: { data: Data } & AcademyContext) {
  const { save, saving } = useSave();
  const { squad, picker } = useSquad(data.players);
  const [open, setOpen] = useState<'group' | 'futures' | null>(null);
  const [editing, setEditing] = useState<AcademyPlayer | null>(null);
  const percent = new Map<string, number>();
  for (const player of data.players) {
    const share = summarise(data.growth.filter((row) => row.player_id === player.id))?.percent;
    if (share) percent.set(player.id, share);
  }
  const age = new Map(data.ages.map((row) => [row.player_id, row]));
  const measured = squad.filter((player) => percent.has(player.id)).sort((a, b) => percent.get(a.id)! - percent.get(b.id)!);
  const futures = new Map(data.futures.map((row) => [row.player_id, row]));
  const today = localDay();
  return (
    <>
      <PageTitle title="Late developers" detail="Who is being judged against bigger, older players, and what you're doing about it." action={picker} />
      <Panel title="Futures" action={<Button className="min-h-11" onClick={() => setOpen('futures')}>Add a player</Button>}>
        {squad.every((player) => !futures.has(player.id)) ? <Empty>Nobody yet. Use it for players you'd rather wait for than release.</Empty> : (
          <ul className="divide-y divide-border">
            {squad.filter((player) => futures.has(player.id)).map((player) => {
              const row = futures.get(player.id)!;
              return (
                <li key={player.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="min-w-0 flex-1 basis-64"><span className="font-semibold">{shownName(player)}</span><span className="block">{row.why}</span><span className="block text-muted-foreground">{row.support}</span></span>
                  <Tag tone={row.review_on < today ? 'bad' : 'plain'}>{row.review_on < today ? 'Look again now' : `Look again ${dayText(row.review_on)}`}</Tag>
                  {row.family_told_on ? <Tag tone="good">Family told</Tag> : <Tag tone="warn">Family not told</Tag>}
                  <Button variant="outline" size="sm" className="min-h-11" aria-label={`Change ${shownName(player)}`} onClick={() => setEditing(player)}>Change</Button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Quarters squad={squad} ages={data.ages} book={academy.book} />
      <Panel title="Furthest from their adult height first" action={measured.length ? <Button variant="outline" className="min-h-11" onClick={() => setOpen('group')}>Plan a mixed-age group</Button> : null}>
        {measured.length === 0 ? <Empty>{academy.growth_enabled ? <>Nobody has a predicted adult height yet. <Link className="underline underline-offset-4" to={areaPath(academy.id, 'growth')}>Record measurements</Link>.</> : 'This needs growth measurements, which are switched off.'}</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground"><tr><th scope="col" className="py-2 pr-4 font-medium">Player</th><th scope="col" className="py-2 pr-4 font-medium">Of adult height</th><th scope="col" className="py-2 pr-4 font-medium">Age</th><th scope="col" className="py-2 font-medium">Born</th></tr></thead>
              <tbody>{measured.map((player) => <tr key={player.id} className="border-t border-border"><th scope="row" className="py-3 pr-4 text-left font-semibold">{shownName(player)}<span className="block text-xs font-normal text-muted-foreground">{player.teamName}</span></th><td className="py-3 pr-4 tabular-nums">{percent.get(player.id)}%</td><td className="py-3 pr-4 tabular-nums">{age.get(player.id)?.age ?? ''}</td><td className="py-3">{age.has(player.id) ? quarterLabels(academy.book)[age.get(player.id)!.quarter - 1] : ''}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Panel>
      {data.groups.length ? (
        <Panel title="Mixed-age groups coming up">
          <ul className="divide-y divide-border">
            {data.groups.map((group) => (
              <li key={group.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="min-w-0 flex-1 basis-56"><span className="font-semibold">{group.title}</span><span className="block">{[dayText(group.on_day), group.starts_at?.slice(0, 5), group.place].filter(Boolean).join(', ')}</span><span className="block text-muted-foreground">{group.academy_band_players.map((entry) => data.players.find((player) => player.id === entry.player_id)).filter((player) => !!player).map((player) => shownName(player)).join(', ')}</span></span>
                <Button variant="outline" size="sm" className="min-h-11" disabled={saving} onClick={() => void save(() => removeBandGroup(group.id), 'Group cancelled')}>Cancel it</Button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {open === 'group' ? <GroupSheet academyId={academy.id} players={data.players} percent={percent} onClose={() => setOpen(null)} /> : null}
      {open === 'futures' ? <FuturesSheet players={data.players} taken={new Set(futures.keys())} player={null} row={undefined} onClose={() => setOpen(null)} /> : null}
      {editing ? <FuturesSheet players={data.players} taken={new Set()} player={editing} row={futures.get(editing.id)} onClose={() => setEditing(null)} /> : null}
    </>
  );
}

function LateBody(context: AcademyContext) {
  const { academy } = context;
  const read = useQuery({
    queryKey: ['academy', academy.id, 'late'],
    queryFn: async (): Promise<Data> => {
      const players = await loadPlayers(academy.id);
      const [ages, growth, futures, groups] = await Promise.all([loadAges(academy.id), academy.growth_enabled ? loadGrowth(academy.id) : [], loadFutures(players.map((player) => player.id)), loadBandGroups(academy.id, localDay())]);
      return { players, ages, growth, futures, groups };
    },
  });
  return <Loaded read={read}>{(data) => <LateView data={data} {...context} />}</Loaded>;
}

export default function Late() {
  return <AcademyShell area="late">{(context) => <LateBody {...context} />}</AcademyShell>;
}
