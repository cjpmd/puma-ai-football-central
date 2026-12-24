import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Tag, useSave } from '@/components/academy/parts';
import { useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { hoursText, mindSkill, weekTo, type MindSkill } from '@/lib/academy/growing';
import { bandLabel, summarise } from '@/lib/academy/growth';
import { addDays, dayText, goalStatusLabel, localDay, seasonOf, type GoalStatus } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { addAction, finishAction, loadBallTime, loadExams, loadFutures, loadGoals, loadMind, loadOpenActions, loadPlayingTime, loadStaff, type Action, type StaffMember } from '@/services/academyGrowingService';
import { loadGrowth, loadPlayers, loadReviews, type AcademyPlayer } from '@/services/academyService';

function ActionForm({ player, staff, me }: { player: AcademyPlayer; staff: StaffMember[]; me: string }) {
  const { save, saving } = useSave();
  const [body, setBody] = useState('');
  const [owner, setOwner] = useState(staff.some((person) => person.user_id === me) ? me : '');
  const [due, setDue] = useState(addDays(localDay(), 14));
  return (
    <div className="mt-4 space-y-3 border-t border-border pt-4">
      <Field id="a-body" label="What happens next?" hint="Everyone on the academy's staff for this player can read it. Keep health and school details out."><Input id="a-body" className="h-11 text-base" maxLength={300} value={body} onChange={(event) => setBody(event.target.value)} /></Field>
      <div className="grid gap-3 sm:grid-cols-[1fr_11rem_auto] sm:items-end">
        <Field id="a-owner" label="Who does it"><Choice id="a-owner" value={owner} onChange={setOwner} placeholder="Choose someone" options={staff.map((person) => ({ value: person.user_id, label: person.person_name }))} /></Field>
        <Field id="a-due" label="By"><Input id="a-due" type="date" className="h-11 text-base" value={due} onChange={(event) => setDue(event.target.value)} /></Field>
        <Button className="min-h-11" disabled={saving || !body.trim() || !owner || !due} onClick={() => void save(() => addAction(player.id, body, owner, due), 'Added').then((ok) => ok && setBody(''))}>Add</Button>
      </div>
    </div>
  );
}

function ActionList({ actions, name }: { actions: Action[]; name?: (id: string) => string }) {
  const { save, saving } = useSave();
  const today = localDay();
  return (
    <ul className="divide-y divide-border">
      {actions.map((action) => (
        <li key={action.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
          <span className="min-w-0 flex-1 basis-56">{name ? <span className="font-semibold">{name(action.player_id)}: </span> : null}{action.body}<span className="block text-muted-foreground">{action.owner_name}</span></span>
          <Tag tone={action.due_on < today ? 'bad' : 'plain'}>{action.due_on < today ? `Was due ${dayText(action.due_on)}` : `By ${dayText(action.due_on)}`}</Tag>
          <Button variant="outline" size="sm" className="min-h-11" disabled={saving} aria-label={`Done: ${action.body}`} onClick={() => void save(() => finishAction(action.id), 'Done')}>Done</Button>
        </li>
      ))}
    </ul>
  );
}

function useMeeting({ academy, access }: AcademyContext) {
  return useQuery({
    queryKey: ['academy', academy.id, 'meeting', access],
    queryFn: async () => {
      const today = localDay();
      const players = await loadPlayers(academy.id);
      const ids = players.map((player) => player.id);
      const trains = access.coach || access.physio;
      const [staff, actions, goals, reviews, time, playing, growth, exams, futures, mind] = await Promise.all([
        loadStaff(academy.id), loadOpenActions(ids), trains ? loadGoals(ids) : [], trains ? loadReviews(ids) : [], loadBallTime(academy.id),
        trains ? loadPlayingTime(academy.id, seasonOf(today).from) : [], academy.growth_enabled && trains ? loadGrowth(academy.id) : [], loadExams(ids, today),
        access.coach ? loadFutures(ids) : [], access.coach || access.psychologist ? loadMind(ids) : [],
      ]);
      return { players, staff, actions, goals, reviews, time, playing, growth, exams, futures, mind };
    },
  });
}
type Data = NonNullable<ReturnType<typeof useMeeting>['data']>;

function PlayerPage({ player, data, context }: { player: AcademyPlayer; data: Data; context: AcademyContext }) {
  const { academy, access } = context;
  const { user } = useAuth();
  const today = localDay();
  const mine = <T extends { player_id: string }>(rows: T[]) => rows.filter((row) => row.player_id === player.id);
  const playing = mine(data.playing)[0];
  const week = weekTo(data.time.get(player.id) ?? [], today);
  const growth = summarise(mine(data.growth));
  const exam = mine(data.exams)[0];
  const review = mine(data.reviews).find((row) => !row.coach_signed_at);
  const futures = mine(data.futures)[0];
  const skill = mine(data.mind).find((row) => !row.ended_at);
  const trains = access.coach || access.physio;
  const facts = [
    player.change ? { label: 'Changed training', value: `${player.change.what}, until ${dayText(player.change.until)}`, warn: true } : null,
    playing && playing.possible_minutes > 0 ? { label: 'Playing time', value: `${Math.round((playing.squad_minutes / playing.possible_minutes) * 100)}% of the squad's minutes, ${playing.matches} ${playing.matches === 1 ? 'match' : 'matches'}` } : null,
    academy.practice_enabled ? { label: 'On the ball this week', value: week.days ? `${hoursText(week.football)} on ${week.days} ${week.days === 1 ? 'day' : 'days'}` : 'Nothing logged' } : null,
    growth?.band ? { label: 'Growth', value: `${bandLabel[growth.band]}${growth.cmPerYear === null ? '' : `, ${growth.cmPerYear} cm a year`}`, warn: growth.band === 'during' } : null,
    exam ? { label: exam.starts_on <= today ? 'Exams now' : 'Exams', value: `${exam.what}, ${dayText(exam.starts_on)} to ${dayText(exam.ends_on)}`, warn: exam.starts_on <= addDays(today, 14) } : null,
    skill ? { label: 'Mind skill', value: mindSkill[skill.skill as MindSkill].label } : null,
    futures ? { label: 'Futures', value: futures.support } : null,
    trains ? { label: 'Review', value: review ? `${review.due_on < today ? 'Was due' : 'Due'} ${dayText(review.due_on)}` : 'None planned', warn: !review || review.due_on < today } : null,
  ].filter((fact) => fact !== null);
  const goals = mine(data.goals);
  const actions = mine(data.actions);
  return (
    <>
      <Panel title={shownName(player)} action={trains || access.officer ? <Button asChild variant="outline" size="sm" className="min-h-11"><Link to={`/academy/${academy.id}/players/${player.id}`}>Open full record</Link></Button> : null}>
        <div className="grid gap-6 lg:grid-cols-2">
          <dl className="divide-y divide-border">
            {facts.length === 0 ? <Empty>Nothing to show for this player yet.</Empty> : facts.map((fact) => <div key={fact.label} className="grid grid-cols-[9rem_1fr] gap-3 py-2.5 text-sm"><dt className="text-muted-foreground">{fact.label}</dt><dd className={fact.warn ? 'font-semibold text-amber-300' : ''}>{fact.value}</dd></div>)}
          </dl>
          {trains ? <div><h3 className="mb-2 text-sm font-semibold">Working on</h3>{goals.length === 0 ? <p className="text-sm text-muted-foreground">No goals yet.</p> : <ul className="space-y-2">{goals.map((goal) => <li key={goal.id} className="flex items-baseline justify-between gap-3 text-sm"><span>{goal.title}</span><Tag>{goalStatusLabel[goal.status as GoalStatus]}</Tag></li>)}</ul>}</div> : null}
        </div>
      </Panel>
      <Panel title="Actions">
        {actions.length === 0 ? <Empty>None open.</Empty> : <ActionList actions={actions} />}
        <ActionForm key={player.id} player={player} staff={data.staff} me={user?.id ?? ''} />
      </Panel>
    </>
  );
}

function MeetingView({ data, context }: { data: Data; context: AcademyContext }) {
  const { squad, picker } = useSquad(data.players);
  const [chosen, setChosen] = useState('');
  const index = Math.max(0, squad.findIndex((player) => player.id === chosen));
  const player = squad[index];
  const others = data.actions.filter((action) => squad.some((entry) => entry.id === action.player_id));
  const go = (to: number) => setChosen(squad[to]?.id ?? '');
  return (
    <>
      <PageTitle title="Staff meeting" detail="One player at a time: where they are, and who does what next." action={picker} />
      {!player ? <Panel><Empty>No players in your squads yet.</Empty></Panel> : (
        <>
          <div className="flex items-center gap-2">
            <Button variant="outline" className="min-h-11" disabled={index === 0} onClick={() => go(index - 1)}>Previous</Button>
            <div className="min-w-0 flex-1 sm:max-w-xs"><label htmlFor="meeting-player" className="sr-only">Player</label><Choice id="meeting-player" value={player.id} onChange={setChosen} options={squad.map((entry, at) => ({ value: entry.id, label: `${at + 1}. ${shownName(entry)}` }))} /></div>
            <Button className="min-h-11" disabled={index === squad.length - 1} onClick={() => go(index + 1)}>Next</Button>
          </div>
          <PlayerPage player={player} data={data} context={context} />
        </>
      )}
      {others.length ? <Panel title={`Every open action, ${others.length}`}><ActionList actions={others} name={(id) => shownName(data.players.find((entry) => entry.id === id))} /></Panel> : null}
    </>
  );
}

function MeetingBody(context: AcademyContext) {
  const read = useMeeting(context);
  return <Loaded read={read}>{(data) => <MeetingView data={data} context={context} />}</Loaded>;
}

export default function Meeting() {
  return <AcademyShell area="meeting">{(context) => <MeetingBody {...context} />}</AcademyShell>;
}
