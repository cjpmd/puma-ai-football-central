import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Loaded, PageTitle, Panel, Tag } from '@/components/academy/parts';
import { dayText, localDay, reviewState } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadPlayers, loadReviews } from '@/services/academyService';

function PlayersBody({ academy, access }: AcademyContext) {
  const [team, setTeam] = useState('');
  const today = localDay();
  const seesReviews = access.coach || access.physio;
  const read = useQuery({
    queryKey: ['academy', academy.id, 'players', seesReviews],
    queryFn: async () => {
      const players = await loadPlayers(academy.id);
      return { players, reviews: seesReviews ? await loadReviews(players.map((player) => player.id)) : [] };
    },
  });
  return (
    <Loaded read={read}>
      {({ players, reviews }) => {
        const teams = [...new Map(players.map((player) => [player.team_id, player.teamName]))];
        const due = new Map(reviews.filter((review) => !review.coach_signed_at).map((review) => [review.player_id, review.due_on]));
        const shown = players.filter((player) => !team || player.team_id === team);
        return (
          <>
            <PageTitle title="Players" detail={`${players.length} in ${teams.length === 1 ? 'one squad' : `${teams.length} squads`}`} />
            <Panel>
              {teams.length > 1 ? (
                <div className="mb-4 max-w-xs">
                  <label htmlFor="squad" className="sr-only">Squad</label>
                  <Choice id="squad" value={team} onChange={setTeam} placeholder="Every squad" options={teams.map(([value, label]) => ({ value, label }))} />
                </div>
              ) : null}
              {shown.length === 0 ? (
                <Empty>No players here yet.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {shown.map((player) => {
                    const state = reviewState(due.get(player.id), today);
                    return (
                      <li key={player.id}>
                        <Link to={`/academy/${academy.id}/players/${player.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 py-2.5 hover:bg-accent">
                          <span className="w-8 text-right font-semibold tabular-nums text-muted-foreground">{player.squadNumber}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium">{shownName(player)}</span>
                            <span className="block text-xs text-muted-foreground">{player.teamName}</span>
                          </span>
                          {player.change ? <Tag tone="warn">Changed training</Tag> : null}
                          {player.availability === 'red' ? <Tag tone="bad">Not available</Tag> : player.availability === 'amber' ? <Tag tone="warn">Doubtful</Tag> : null}
                          {seesReviews ? (
                            state === 'overdue' ? <Tag tone="bad">Review overdue</Tag> : state === 'none' ? <Tag tone="warn">No review planned</Tag> : <Tag>Review {dayText(due.get(player.id))}</Tag>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>
          </>
        );
      }}
    </Loaded>
  );
}

export default function Players() {
  return <AcademyShell area="players">{(context) => <PlayersBody {...context} />}</AcademyShell>;
}
