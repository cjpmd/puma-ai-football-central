import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { loadCheckins, sawCheckin } from '@/services/academyCareService';
import { loadPlayers } from '@/services/academyService';
import { Empty, Loaded, Panel, Tag, useSave } from './parts';

/** Who has asked for a word, and for the physio, how players say they are. */
export function CheckinsPanel({ academyId, physio }: { academyId: string; physio: boolean }) {
  const { save, saving } = useSave();
  const today = localDay();
  const read = useQuery({
    queryKey: ['academy', academyId, 'checkins'],
    queryFn: async () => {
      const [rows, players] = await Promise.all([loadCheckins(academyId), loadPlayers(academyId)]);
      return { rows, players };
    },
  });
  return (
    <Loaded read={read}>
      {({ rows, players }) => {
        const nameOf = (id: string) => shownName(players.find((player) => player.id === id));
        const asking = rows.filter((row) => row.talk_to && !row.seen_at);
        const recent = [...new Map(rows.filter((row) => row.sleep !== null && row.day >= addDays(today, -1)).reverse().map((row) => [row.player_id, row])).values()];
        // Lowest first, on the answers as given. No total and no score.
        const lowest = (row: (typeof recent)[number]) => Math.min(row.sleep ?? 5, row.energy ?? 5, row.body ?? 5, row.mood ?? 5);
        return (
          <>
            <Panel title="Would like a word with you">
              {asking.length === 0 ? <Empty>Nobody has asked.</Empty> : (
                <ul className="divide-y divide-border">
                  {asking.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span><span className="font-semibold">{nameOf(row.player_id)}</span><span className="block text-sm text-muted-foreground">Asked on {dayText(row.day)}</span></span>
                      <Button className="min-h-11" disabled={saving} onClick={() => void save(() => sawCheckin(row.id), 'They can see that you know')}>I'll speak to them</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            {physio ? (
              <Panel title="How players say they are">
                {recent.length === 0 ? <Empty>No check-ins since yesterday.</Empty> : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead className="text-left text-muted-foreground"><tr>{['Player', 'Sleep', 'Energy', 'Body', 'Mood'].map((label) => <th key={label} scope="col" className="py-2 pr-4 font-medium">{label}</th>)}</tr></thead>
                      <tbody>
                        {recent.sort((a, b) => lowest(a) - lowest(b)).map((row) => (
                          <tr key={row.id} className="border-t border-border">
                            <th scope="row" className="py-3 pr-4 text-left font-semibold">{nameOf(row.player_id)}</th>
                            {([row.sleep, row.energy, row.body, row.mood] as (number | null)[]).map((value, index) => <td key={index} className="py-3 pr-4 tabular-nums">{(value ?? 5) <= 2 ? <Tag tone="warn">{value} of 5</Tag> : `${value} of 5`}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-3 text-xs text-muted-foreground">Answers run from 1, the hardest, to 5. They start a conversation. They don't predict injury and shouldn't decide who is picked.</p>
              </Panel>
            ) : null}
          </>
        );
      }}
    </Loaded>
  );
}
