import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Empty, Loaded, PageTitle, Panel } from '@/components/academy/parts';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { nextSeason, painUp } from '@/lib/academy/care';
import { quarterStart } from '@/lib/academy/growth';
import { addDays, dayText, localDay, reviewState } from '@/lib/academy/rules';
import { Link } from '@/lib/router-compat';
import { loadAftercare, loadCheckins, loadPathway, loadRecovery } from '@/services/academyCareService';
import { loadFutures, loadOpenActions } from '@/services/academyGrowingService';
import { loadConcerns, loadGrowth, loadInjuries, loadPlayDowns, loadPlayers, loadProspects, loadReviews } from '@/services/academyService';

const MATCHES = ['match', 'fixture', 'friendly', 'tournament', 'festival'] as const;

function OverviewBody({ academy, access }: AcademyContext) {
  const today = localDay();
  const { user } = useAuth();
  const seesPlayers = access.coach || access.physio || access.officer || access.education || access.psychologist;
  const seesGrowth = academy.growth_enabled && (access.head || access.coach || access.physio);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'overview', access],
    queryFn: async () => {
      const players = seesPlayers ? await loadPlayers(academy.id) : [];
      const ids = players.map((player) => player.id);
      const teamIds = [...new Set(players.map((player) => player.team_id))];
      const [reviews, growth, playDowns, prospects, concerns, checkins, sore, leavers, season, actions, futures, fixtures] = await Promise.all([
        access.coach || access.physio ? loadReviews(ids) : [],
        seesGrowth ? loadGrowth(academy.id) : [],
        seesGrowth ? loadPlayDowns(ids) : [],
        access.head ? loadProspects(academy.id) : null,
        access.officer ? loadConcerns(academy.id) : null,
        academy.checkins_enabled && (access.coach || access.physio || access.officer) ? loadCheckins(academy.id) : [],
        (async () => {
          if (!access.physio || !academy.recovery_enabled) return 0;
          const injuries = await loadInjuries(ids);
          const { days } = await loadRecovery(injuries.map((injury) => injury.id));
          return injuries.filter((injury) => painUp(days.filter((day) => day.injury_id === injury.id && day.day >= addDays(today, -7)))).length;
        })(),
        access.leads || access.officer ? loadAftercare(academy.id) : null,
        access.leads ? loadPathway(ids, nextSeason(today)) : [],
        loadOpenActions(ids),
        access.coach ? loadFutures(ids) : [],
        (async () => {
          if (teamIds.length === 0 || !access.coach) return [];
          const found = await supabase.from('events').select('id, team_id, title, opponent, date, start_time, location, event_type').in('team_id', teamIds).in('event_type', [...MATCHES]).gte('date', today).lte('date', addDays(today, 21)).order('date').order('start_time').limit(12);
          if (found.error) throw found.error;
          return found.data;
        })(),
      ]);
      return { players, reviews, growth, playDowns, prospects, concerns, checkins, sore, leavers, season, actions, futures, fixtures };
    },
  });

  return (
    <Loaded read={read}>
      {({ players, reviews, growth, playDowns, prospects, concerns, checkins, sore, leavers, season, actions, futures, fixtures }) => {
        const open = new Map(reviews.filter((review) => !review.coach_signed_at).map((review) => [review.player_id, review.due_on]));
        const state = (id: string) => reviewState(open.get(id), today);
        const measured = new Set(growth.filter((row) => row.measured_on >= quarterStart(today)).map((row) => row.player_id));
        const overdue = players.filter((player) => state(player.id) === 'overdue');
        const ending = playDowns.filter((row) => row.expires_on && row.expires_on >= today && row.expires_on <= addDays(today, 42));
        const nearLimit = (prospects?.prospects ?? []).filter(
          (row) => row.stage === 'trial' && row.age_group !== 'U11' && (prospects?.matches ?? []).filter((match) => match.prospect_id === row.id).length >= academy.trial_match_limit - 1,
        );
        const waiting = (concerns?.concerns ?? []).filter((row) => !row.recorded_at);
        const seesReviews = access.coach || access.physio;
        const asking = checkins.filter((row) => row.talk_to && !row.seen_at).length;
        const callsDue = (leavers?.calls ?? []).filter((call) => !call.done_on && call.due_on <= today).length;
        const toTell = season.filter((row) => !row.told_on && row.tell_by && row.tell_by <= addDays(today, 14)).length;
        const mine = actions.filter((row) => row.owner_id === user?.id && row.due_on <= addDays(today, 7)).length;
        const wait = futures.filter((row) => row.review_on <= today).length;
        const items = [
          asking ? { count: asking, text: asking === 1 ? 'player would like a word with you' : 'players would like a word with you', to: areaPath(academy.id, 'wellbeing'), urgent: true } : null,
          sore ? { count: sore, text: sore === 1 ? 'injured player says pain is up' : 'injured players say pain is up', to: areaPath(academy.id, 'injuries'), urgent: true } : null,
          toTell ? { count: toTell, text: toTell === 1 ? 'family to tell about next season' : 'families to tell about next season', to: areaPath(academy.id, 'season'), urgent: false } : null,
          callsDue ? { count: callsDue, text: callsDue === 1 ? 'catch-up due with a player who left' : 'catch-ups due with players who left', to: areaPath(academy.id, access.leads ? 'season' : 'wellbeing'), urgent: false } : null,
          mine ? { count: mine, text: mine === 1 ? 'action of yours due this week' : 'actions of yours due this week', to: areaPath(academy.id, 'meeting'), urgent: false } : null,
          wait ? { count: wait, text: wait === 1 ? 'player on Futures to look at again' : 'players on Futures to look at again', to: areaPath(academy.id, 'late'), urgent: false } : null,
          waiting.length ? { count: waiting.length, text: waiting.length === 1 ? 'concern to deal with' : 'concerns to deal with', to: areaPath(academy.id, 'wellbeing'), urgent: true } : null,
          overdue.length ? { count: overdue.length, text: overdue.length === 1 ? 'player review overdue' : 'player reviews overdue', to: areaPath(academy.id, 'players'), urgent: true } : null,
          ending.length ? { count: ending.length, text: ending.length === 1 ? 'play-down approval ending' : 'play-down approvals ending', to: areaPath(academy.id, 'growth'), urgent: false } : null,
          nearLimit.length ? { count: nearLimit.length, text: nearLimit.length === 1 ? 'trialist close to the match limit' : 'trialists close to the match limit', to: areaPath(academy.id, 'recruitment'), urgent: false } : null,
        ].filter((item) => item !== null);
        const teams = [...new Map(players.map((player) => [player.team_id, player.teamName]))];
        const total = items.length;
        return (
          <>
            <PageTitle title={total === 0 ? 'Nothing needs you today' : `${total === 1 ? 'One thing needs' : `${total} things need`} you`} detail={dayText(today, true)} />
            {items.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((item) => (
                  <Link key={item.text} to={item.to} className={`rounded-xl p-5 ${item.urgent ? 'bg-red-500/20' : 'bg-card'} hover:ring-2 hover:ring-ring`}>
                    <span className="block text-4xl font-bold tabular-nums">{item.count}</span>
                    <span className="mt-1 block font-medium">{item.text}</span>
                  </Link>
                ))}
              </div>
            ) : null}

            {seesPlayers ? (
              <Panel title="Squads">
                {teams.length === 0 ? (
                  <Empty>{access.head ? 'No squads yet. Choose them in Settings.' : 'No players are in your squads yet.'}</Empty>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm sm:min-w-[520px]">
                      <thead className="text-left text-muted-foreground">
                        <tr>
                          <th scope="col" className="py-2 pr-4 font-medium">Squad</th>
                          <th scope="col" className="py-2 pr-4 font-medium">Players</th>
                          <th scope="col" className="hidden py-2 pr-4 font-medium sm:table-cell">Changed training</th>
                          {seesReviews ? <th scope="col" className="py-2 pr-4 font-medium">Reviews</th> : null}
                          {seesGrowth ? <th scope="col" className="py-2 font-medium">Measured<span className="hidden sm:inline"> this quarter</span></th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {teams.map(([teamId, teamName]) => {
                          const squad = players.filter((player) => player.team_id === teamId);
                          const late = squad.filter((player) => state(player.id) === 'overdue').length;
                          const unplanned = squad.filter((player) => state(player.id) === 'none').length;
                          const done = squad.filter((player) => measured.has(player.id)).length;
                          return (
                            <tr key={teamId} className="border-t border-border">
                              <th scope="row" className="py-3 pr-4 text-left font-semibold">{teamName}</th>
                              <td className="py-3 pr-4 tabular-nums">{squad.length}</td>
                              <td className="hidden py-3 pr-4 tabular-nums sm:table-cell">{squad.filter((player) => player.change).length || 'None'}</td>
                              {seesReviews ? (
                                <td className={`py-3 pr-4 ${late ? 'font-semibold text-red-300' : unplanned ? 'text-amber-300' : ''}`}>
                                  {[late ? `${late} overdue` : null, unplanned ? `${unplanned} not planned` : null].filter(Boolean).join(', ') || 'All planned'}
                                </td>
                              ) : null}
                              {seesGrowth ? <td className={`py-3 ${done < squad.length ? 'text-amber-300' : ''}`}>{done === squad.length ? `All ${done}` : `${done} of ${squad.length}`}</td> : null}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            ) : null}

            {access.coach ? (
              <Panel title="Matches in the next three weeks">
                {fixtures.length === 0 ? (
                  <Empty>No matches are in the calendar.</Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {fixtures.map((event) => (
                      <li key={event.id} className="flex flex-wrap items-baseline gap-x-4 py-3 text-sm">
                        <span className="w-28 font-semibold">{dayText(event.date)}</span>
                        <span className="min-w-0 flex-1">
                          {teams.find(([teamId]) => teamId === event.team_id)?.[1]}: {event.opponent ? `v ${event.opponent}` : event.title}
                        </span>
                        <span className="text-muted-foreground">{[event.start_time?.slice(0, 5), event.location].filter(Boolean).join(', ')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            ) : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Overview() {
  return <AcademyShell area="overview">{(context) => <OverviewBody {...context} />}</AcademyShell>;
}
