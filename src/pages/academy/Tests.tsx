import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, useSave } from '@/components/academy/parts';
import { useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { academyTestsList, comparisons, lowerIsBetter, placeLabel, SMALLEST_GROUP, type Tested } from '@/lib/academy/growing';
import { bandLabel, summarise } from '@/lib/academy/growth';
import { dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { loadAges, loadTests, saveTests, type AgeRow, type TestRow } from '@/services/academyGrowingService';
import { loadGrowth, loadPlayers, type AcademyPlayer, type GrowthRow } from '@/services/academyService';

const OTHER = 'other';
function TestSheet({ squad, onClose }: { squad: AcademyPlayer[]; onClose: () => void }) {
  const { save, saving } = useSave();
  const [test, setTest] = useState<string>(academyTestsList[0].name);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [day, setDay] = useState(localDay());
  const [results, setResults] = useState<Record<string, string>>({});
  const preset = academyTestsList.find((entry) => entry.name === test);
  const shownUnit = preset?.unit ?? unit.trim();
  const written = Object.entries(results).filter(([, value]) => value.trim() !== '');
  const bad = written.some(([, value]) => !(Number(value) > 0));
  return (
    <Sheet title="Record a test" detail="Fill in the players who did it and leave the rest empty. Saving the same test and day again corrects it." onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <Field id="x-test" label="Test"><Choice id="x-test" value={test} onChange={setTest} options={[...academyTestsList.map((entry) => ({ value: entry.name, label: `${entry.name}, ${entry.unit}` })), { value: OTHER, label: 'Another test' }]} /></Field>
        <Field id="x-day" label="Day"><Input id="x-day" type="date" max={localDay()} className="h-11 text-base" value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        {preset ? null : <><Field id="x-name" label="Its name"><Input id="x-name" className="h-11 text-base" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></Field><Field id="x-unit" label="Unit"><Input id="x-unit" className="h-11 text-base" maxLength={12} value={unit} onChange={(event) => setUnit(event.target.value)} /></Field></>}
      </div>
      <div className="divide-y divide-border">
        {squad.map((player) => (
          <div key={player.id} className="flex items-center justify-between gap-4 py-2">
            <label htmlFor={`x-${player.id}`} className="text-sm">{shownName(player)}</label>
            <span className="flex items-center gap-2"><Input id={`x-${player.id}`} type="number" inputMode="decimal" step="any" className="h-11 w-24 text-right text-base" value={results[player.id] ?? ''} onChange={(event) => setResults((now) => ({ ...now, [player.id]: event.target.value }))} /><span className="w-6 text-sm text-muted-foreground">{shownUnit}</span></span>
          </div>
        ))}
      </div>
      {bad ? <p role="alert" className="text-sm text-destructive">Results need to be numbers above zero.</p> : null}
      <Button className="min-h-11 w-full" disabled={saving || bad || written.length === 0 || !day || (!preset && !name.trim())} onClick={() => void save(() => saveTests(day, preset?.name ?? name.trim(), shownUnit, Object.fromEntries(written.map(([id, value]) => [id, Number(value)]))), 'Results saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : `Save ${written.length || ''} ${written.length === 1 ? 'result' : 'results'}`}</Button>
    </Sheet>
  );
}

interface Data {
  players: AcademyPlayer[];
  tests: TestRow[];
  ages: AgeRow[];
  growth: GrowthRow[];
}
function TestsView({ data }: { data: Data }) {
  const { squad, picker, team } = useSquad(data.players);
  const names = [...new Set(data.tests.map((row) => row.test_name))].sort();
  const [chosen, setChosen] = useState('');
  const [adding, setAdding] = useState(false);
  const test = chosen || (names[0] ?? '');
  const lower = lowerIsBetter(test);
  const age = new Map(data.ages.map((row) => [row.player_id, row.age]));
  const history = new Map<string, TestRow[]>();
  for (const row of data.tests) if (row.test_name === test) history.set(row.player_id, [...(history.get(row.player_id) ?? []), row]);
  const everyone: Tested[] = data.players.filter((player) => history.has(player.id)).map((player) => ({ id: player.id, value: history.get(player.id)!.at(-1)!.value, band: summarise(data.growth.filter((row) => row.player_id === player.id))?.band ?? null, age: age.get(player.id) ?? null }));
  const shown = everyone.filter((entry) => squad.some((player) => player.id === entry.id));
  const unit = data.tests.find((row) => row.test_name === test)?.unit ?? '';
  const beside = (place: ReturnType<typeof comparisons>['age'], size: number) => (place ? <>{placeLabel[place]}<span className="block text-xs text-muted-foreground">of {size} players</span></> : <span className="text-muted-foreground">Too few to compare</span>);
  return (
    <>
      <PageTitle title="Fitness tests" detail="Each result beside players at the same growth stage as well as the same age, so a smaller player isn't marked down for growing later." action={<Button className="min-h-11" disabled={squad.length === 0} onClick={() => setAdding(true)}>Record a test</Button>} />
      <Panel>
        <div className="mb-4 flex flex-wrap gap-3">
          {names.length ? <div className="w-full max-w-xs"><label htmlFor="which-test" className="sr-only">Test</label><Choice id="which-test" value={test} onChange={setChosen} options={names.map((value) => ({ value, label: value }))} /></div> : null}
          {picker}
        </div>
        {shown.length === 0 ? <Empty>No results yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-muted-foreground"><tr><th scope="col" className="py-2 pr-4 font-medium">Player</th><th scope="col" className="py-2 pr-4 font-medium">Latest</th><th scope="col" className="py-2 pr-4 font-medium">Since last time</th><th scope="col" className="py-2 pr-4 font-medium">Same growth stage</th><th scope="col" className="py-2 font-medium">Same age</th></tr></thead>
              <tbody>
                {shown.map((entry) => {
                  const rows = history.get(entry.id)!;
                  const last = rows.at(-1)!;
                  const before = rows.at(-2);
                  const change = before ? Math.round((last.value - before.value) * 100) / 100 : null;
                  const better = change !== null && change !== 0 && change < 0 === lower;
                  const place = comparisons(entry, everyone, lower);
                  return (
                    <tr key={entry.id} className="border-t border-border align-top">
                      <th scope="row" className="py-3 pr-4 text-left font-semibold">{shownName(data.players.find((player) => player.id === entry.id))}<span className="block text-xs font-normal text-muted-foreground">{entry.band ? bandLabel[entry.band] : 'Growth not measured'}</span></th>
                      <td className="py-3 pr-4 tabular-nums">{last.value} {unit}<span className="block text-xs text-muted-foreground">{dayText(last.test_date)}</span></td>
                      <td className={`py-3 pr-4 tabular-nums ${better ? 'text-emerald-300' : ''}`}>{change === null ? 'First result' : change === 0 ? 'No change' : `${Math.abs(change)} ${unit} ${better ? 'better' : lower ? 'slower' : 'lower'}`}</td>
                      <td className="py-3 pr-4">{beside(place.stage, place.stageSize)}</td>
                      <td className="py-3">{beside(place.age, place.ageSize)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 max-w-2xl text-xs text-muted-foreground">Compared across the academy squads you can see, with at least {SMALLEST_GROUP} players in a group. Same age means within half a year. Families see only their own child's results.</p>
      </Panel>
      {adding ? <TestSheet key={team} squad={squad} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function TestsBody({ academy }: AcademyContext) {
  const read = useQuery({
    queryKey: ['academy', academy.id, 'tests'],
    queryFn: async (): Promise<Data> => {
      const [players, tests, ages, growth] = await Promise.all([loadPlayers(academy.id), loadTests(academy.id), loadAges(academy.id), academy.growth_enabled ? loadGrowth(academy.id) : []]);
      return { players, tests, ages, growth };
    },
  });
  return <Loaded read={read}>{(data) => <TestsView data={data} />}</Loaded>;
}

export default function Tests() {
  return <AcademyShell area="tests">{(context) => <TestsBody {...context} />}</AcademyShell>;
}
