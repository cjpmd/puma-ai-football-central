import { useQuery } from '@tanstack/react-query';

import { ResultsSummary } from '@/components/analytics/ResultsSummary';
import { EmptyNote, PageHeader, SectionHeading, Stat } from '@/components/layout/PageHeader';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { TeamSelect } from '@/components/layout/TeamSelect';
import { Crest } from '@/components/layout/TeamPicker';
import { useChosenTeam } from '@/hooks/useChosenTeam';
import { useRunsTeam } from '@/hooks/useRunsTeam';
import { shownName } from '@/lib/playerNames';
import { playersService } from '@/services/playersService';
import type { Player } from '@/types';

type Totals = NonNullable<Player['matchStats']>;
const total = (player: Player, key: keyof Totals) => Number(player.matchStats?.[key] ?? 0);

/** The five players with the most of something, each with a bar against the first. Nothing when nobody has any. */
function Leaders({ title, unit, players, value }: { title: string; unit: string; players: Player[]; value: (player: Player) => number }) {
  const top = players.map((player) => ({ player, count: value(player) })).filter((row) => row.count > 0).sort((a, b) => b.count - a.count || (a.player.squadNumber ?? 0) - (b.player.squadNumber ?? 0)).slice(0, 5);
  if (top.length === 0) return null;
  return (
    <div className="rounded-lg bg-card p-4">
      <h3 className="flex items-baseline justify-between font-display text-xl font-bold uppercase leading-6">{title}<span className="font-sans text-[13px] font-normal normal-case text-muted-foreground">{unit}</span></h3>
      <ol className="mt-3 space-y-2.5">
        {top.map(({ player, count }) => (
          <li key={player.id} className="flex items-center gap-3">
            <Crest name={shownName(player)} src={player.photoUrl} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold leading-5">{shownName(player)}</span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-accent"><span className="block h-full rounded-full bg-primary" style={{ width: `${(100 * count) / top[0]!.count}%` }} /></span>
            </span>
            <span className="w-14 text-right font-display text-2xl font-bold leading-7 tabular-nums">{count}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SquadNumbers({ teamId }: { teamId: string }) {
  const { data: players = [] } = useQuery({ queryKey: ['active-players', teamId], queryFn: () => playersService.getActivePlayersByTeamId(teamId) });
  const sum = (key: keyof Totals) => players.reduce((all, player) => all + total(player, key), 0);
  if (players.length === 0) return null;
  const yellow = sum('yellowCards'), red = sum('redCards');
  const trainingOnly = players.filter((player) => player.subscriptionType === 'training').length;
  return (
    <section aria-label="Squad this season">
      <SectionHeading>Squad this season</SectionHeading>
      <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
        <Stat label={trainingOnly ? `Players, ${trainingOnly} training only` : 'Players'} value={players.length} />
        <Stat label="Goals" value={sum('totalGoals')} />
        <Stat label="Assists" value={sum('totalAssists')} />
        <Stat label="Saves" value={sum('totalSaves')} />
        <Stat label="Yellow cards" value={yellow} {...(yellow ? { tone: 'warn' as const } : {})} />
        <Stat label="Red cards" value={red} {...(red ? { tone: 'bad' as const } : {})} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Leaders title="Playing time" unit="minutes" players={players} value={(player) => total(player, 'totalMinutes')} />
        <Leaders title="Appearances" unit="games" players={players} value={(player) => total(player, 'totalGames')} />
        <Leaders title="Goals" unit="scored" players={players} value={(player) => total(player, 'totalGoals')} />
        <Leaders title="Assists" unit="made" players={players} value={(player) => total(player, 'totalAssists')} />
        <Leaders title="Saves" unit="made" players={players} value={(player) => total(player, 'totalSaves')} />
        <Leaders title="Captain" unit="games" players={players} value={(player) => total(player, 'captainGames')} />
        <Leaders title="Player of the match" unit="times" players={players} value={(player) => total(player, 'playerOfTheMatchCount')} />
        <Leaders title="Cards" unit="yellow and red" players={players} value={(player) => total(player, 'yellowCards') + total(player, 'redCards')} />
      </div>
    </section>
  );
}

const Analytics = () => {
  const { team, teams, choose } = useChosenTeam();
  const runsTeam = useRunsTeam(team?.id);
  return (
    <SafeDashboardLayout>
      <div className="space-y-8">
        <PageHeader title="Team analytics" detail={team ? `${team.name} · this season` : null} actions={<TeamSelect team={team} teams={teams} onChoose={choose} />} />
        {team ? (
          <>
            <ResultsSummary key={team.id} selectedTeamId={team.id} />
            {/* A family's own child is on their page; the squad's numbers are for its staff. */}
            {runsTeam === false ? <p className="text-[15px] text-muted-foreground">Squad numbers are for the team's staff. Your own child's are on their page.</p> : null}
            {runsTeam ? <SquadNumbers teamId={team.id} /> : null}
          </>
        ) : <EmptyNote title="No team yet">Results and squad numbers appear here once you're in a team.</EmptyNote>}
      </div>
    </SafeDashboardLayout>
  );
};

export default Analytics;
