import { Fragment } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Empty, Loaded, PageTitle, Panel } from '@/components/academy/parts';
import { useAuth } from '@/contexts/AuthContext';
import { checksToDo } from '@/lib/academy/checks';
import { availabilityLabel, availabilityNote, byAvailability, lookAgainText, nextSeason, painUp } from '@/lib/academy/care';
import { quarterStart } from '@/lib/academy/growth';
import { eventName, isPlaying } from '@/lib/academy/squads';
import { peopleWith, roleWords, type TeamPerson } from '@/lib/academy/staff';
import { thingsToDo } from '@/lib/academy/today';
import { addDays, areasFor, dayText, localDay, reviewState } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadAftercare, loadAvailability, loadCheckins, loadPathway, loadRecovery } from '@/services/academyCareService';
import { loadStaffChecks } from '@/services/academyCurriculumService';
import { loadFutures, loadOpenActions } from '@/services/academyGrowingService';
import { loadConcerns, loadGrowth, loadInjuries, loadPlayDowns, loadPlayers, loadProspects, loadReviews } from '@/services/academyService';
import { loadCalendar, loadCallUps, loadTeamPeople, loadTeams } from '@/services/academySquadsService';
import { loadVisits } from '@/services/academyScoutingService';

/** Everyone who works with one squad, under its row. */
function SquadStaff({ people }: { people: TeamPerson[] }) {
  if (people.length === 0) return <p className="text-sm font-medium text-warning">No staff yet</p>;
  return (
    <ul aria-label="Staff" className="flex flex-wrap gap-x-6 gap-y-2">
      {people.map((person) => <li key={person.id} className="max-w-full sm:max-w-xs"><span className="block font-medium">{person.name}</span><span className="block text-xs text-muted-foreground">{roleWords(person.roles)}</span></li>)}
    </ul>
  );
}

function OverviewBody({ academy, access }: AcademyContext) {
  const today = localDay();
  const { user } = useAuth();
  const seesPlayers = access.coach || access.physio || access.officer || access.education || access.psychologist;
  const seesGrowth = academy.growth_enabled && (access.head || access.coach || access.physio);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'overview', access, academy.availability_enabled],
    queryFn: async () => {
      const players = seesPlayers ? await loadPlayers(academy.id) : [];
      const ids = players.map((player) => player.id);
      const [reviews, growth, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, fixtures, callUps, checks, coming, squads] = await Promise.all([
        access.coach || access.physio ? loadReviews(ids) : [],
        seesGrowth ? loadGrowth(academy.id) : [],
        seesGrowth ? loadPlayDowns(ids) : [],
        access.head ? loadProspects(academy.id) : null,
        access.head ? loadVisits(academy.id) : [],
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
        access.coach ? loadCalendar(academy.id, today, addDays(today, 21)).then((events) => events.filter((event) => isPlaying(event.type))) : [],
        access.coach ? loadCallUps(academy.id) : [],
        areasFor(access).includes('checks') ? loadStaffChecks(academy.id) : [],
        access.headInPerson && academy.availability_enabled ? loadAvailability(academy.id) : null,
        seesPlayers ? loadTeams(academy.id).then(async (found) => ({ teams: found, people: await loadTeamPeople(found.map((team) => team.id)) })) : { teams: [], people: [] },
      ]);
      return { players, reviews, growth, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, fixtures, callUps, checks, coming, squads };
    },
  });

  return (
    <Loaded read={read}>
      {({ players, reviews, growth, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, fixtures, callUps, checks, coming, squads }) => {
        const open = new Map(reviews.filter((review) => !review.coach_signed_at).map((review) => [review.player_id, review.due_on]));
        const state = (id: string) => reviewState(open.get(id), today);
        const measured = new Set(growth.filter((row) => row.measured_on >= quarterStart(today)).map((row) => row.player_id));
        const items = thingsToDo({ academy, access, userId: user?.id ?? '', today, players, reviews, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, callUps: callUps.filter((row) => row.mayAnswer).length, checks: checksToDo(checks, academy.book, today, user?.id ?? '', access.leads) });
        const seesReviews = access.coach || access.physio;
        // Staff can be put in place before the players are, so every squad shows.
        const teams = [...new Map([...squads.teams.map((team): [string, string] => [team.id, team.name]), ...players.map((player): [string, string] => [player.team_id, player.teamName])])];
        const columns = 2 + Number(seesReviews) + Number(seesGrowth);
        const total = items.length;
        return (
          <>
            <PageTitle title={total === 0 ? 'Nothing needs you today' : `${total === 1 ? 'One thing needs' : `${total} things need`} you`} detail={dayText(today, true)} />
            {items.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((item) => (
                  <Link key={item.text} to={areaPath(academy.id, item.area)} className={`rounded-xl p-5 ${item.urgent ? 'bg-red-500/20' : 'bg-card'} hover:ring-2 hover:ring-ring`}>
                    <span className="block text-4xl font-bold tabular-nums">{item.count}</span>
                    <span className="mt-1 block font-medium">{item.text}</span>
                  </Link>
                ))}
              </div>
            ) : null}

            {seesPlayers ? (
              <Panel title="Squads" action={areasFor(access).includes('staff') ? <Link to={areaPath(academy.id, 'staff')} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">All staff</Link> : null}>
                {teams.length === 0 ? (
                  <Empty>{access.head ? 'No squads yet. Add them in Teams.' : 'No players are in your squads yet.'}</Empty>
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
                          const staff = peopleWith(squads.people, teamId);
                          return (
                            <Fragment key={teamId}>
                            <tr className="border-t border-border">
                              <th scope="row" className="py-3 pr-4 text-left font-semibold">{teamName}</th>
                              <td className="py-3 pr-4 tabular-nums">{squad.length}</td>
                              <td className="hidden py-3 pr-4 tabular-nums sm:table-cell">{squad.filter((player) => player.change).length || 'None'}</td>
                              {seesReviews ? (
                                <td className={`py-3 pr-4 ${late ? 'font-semibold text-red-300' : unplanned ? 'text-amber-300' : ''}`}>
                                  {squad.length === 0 ? '' : [late ? `${late} overdue` : null, unplanned ? `${unplanned} not planned` : null].filter(Boolean).join(', ') || 'All planned'}
                                </td>
                              ) : null}
                              {seesGrowth ? <td className={`py-3 ${done < squad.length ? 'text-amber-300' : ''}`}>{squad.length === 0 ? '' : done === squad.length ? `All ${done}` : `${done} of ${squad.length}`}</td> : null}
                            </tr>
                            <tr>
                              <td colSpan={columns + 1} className="pb-4"><SquadStaff people={staff} /></td>
                            </tr>
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            ) : null}

            {coming ? (
              <Panel title="Not fully available">
                {coming.length === 0 ? (
                  <Empty>Everyone is fully available.</Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {[...coming].sort(byAvailability).map((entry) => {
                      const player = players.find((one) => one.id === entry.player_id);
                      return player ? (
                        <li key={entry.player_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                          <Link to={`${areaPath(academy.id, 'players')}/${player.id}`} className="inline-flex min-h-11 min-w-0 flex-1 basis-40 items-center font-semibold underline underline-offset-4">{shownName(player)}, {player.teamName}</Link>
                          <span className="min-w-0 flex-1 basis-52"><span className="block font-medium">{availabilityLabel[entry.stage]}</span><span className="block text-muted-foreground">{lookAgainText(entry)}</span></span>
                        </li>
                      ) : null;
                    })}
                  </ul>
                )}
                <p className="mt-4 text-xs text-muted-foreground">{availabilityNote}</p>
              </Panel>
            ) : null}

            {access.coach ? (
              <Panel title="Matches in the next three weeks" action={<Link to={areaPath(academy.id, 'fixtures')} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Every fixture</Link>}>
                {fixtures.length === 0 ? (
                  <Empty>No matches are in the calendar.</Empty>
                ) : (
                  <ul className="divide-y divide-border">
                    {fixtures.map((event) => (
                      <li key={event.id} className="flex flex-wrap items-baseline gap-x-4 py-3 text-sm">
                        <span className="w-28 font-semibold">{dayText(event.date)}</span>
                        <span className="min-w-0 flex-1">
                          {event.teamName}: {eventName(event)}
                        </span>
                        <span className="text-muted-foreground">{[event.startTime, event.place].filter(Boolean).join(', ')}</span>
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
