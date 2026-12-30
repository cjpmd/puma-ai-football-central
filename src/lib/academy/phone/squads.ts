import { z } from 'zod/v4';
import { formatPlayerName } from '@/utils/nameUtils';
import type { CallUpRow, FixtureEntry, TeamRow, YearMovePlayer } from '../db/squads';
import { everyRowFor } from '@/lib/every-row';
import { addDays, dayText } from '../rules';
import { underText } from '../scouting';
import { AGE_GROUPS, ageOf, callUpLabel, clashesWith, eventName, fixtureKinds, GAME_FORMATS, isGame, isPlaying, kindLabel, moveWords, teamRoleLabel, TEAM_ROLES, type FixtureKind } from '../squads';
import { act, count, dayAsked, id, oneOf, perhaps, perhapsDay, perhapsTime, refuse, said, ticked, type Act, type Phone } from './kit';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, words, type Field, type Row, type Screen, type ScreenName } from './screen';

/** Teams, fixtures, call-ups and the end of the year on the phone. */
type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;
const listed = (values: readonly string[]) => values.map((value) => ({ value, label: value }));
const named = (player: { name: string }) => formatPlayerName(player.name);
/** A way to look at one squad, when there is more than one. */
const choose = (phone: Phone, teams: TeamRow[]) => {
  const team = teams.some((entry) => entry.id === phone.squad) ? phone.squad : '';
  return { team, squads: teams.length > 1 ? { squads: [{ value: '', label: 'Every squad' }, ...teams.map((entry) => ({ value: entry.id, label: entry.name }))], squad: team } : { squads: [], squad: '' } };
};
const when = (event: { date: string; startTime: string | null }) => words(dayText(event.date), event.startTime);

// Teams ----------------------------------------------------------------------
const youngest = (value: number) => pick('youngest', 'Who can go up', AGE_GROUPS.map((age) => ({ value: age.slice(1), label: `${underText(age)}s and older` })), { value: String(value), hint: 'Check the youngest age your association allows in adult football.' });
const upNote = 'Its coach can ask for players old enough, by first name and squad. You agree each one, then the family is asked. Check first that everyone coaching that team has the background check your association asks for.';
async function teams(phone: Phone): Promise<Screen> {
  const { academy, access, db } = phone;
  const [found, club, upstairs] = await Promise.all([db.loadTeams(academy.id), access.head ? db.loadSettings(academy) : null, db.loadPathwayTeams(academy.id)]);
  const others = (club?.teams ?? []).filter((team) => !found.some((entry) => entry.id === team.id));
  return screen('Teams', [
    section(null, found.map((team) => row(team.id, team.name, {
      lines: [words(team.ageGroup, team.gameFormat, count(team.players, 'player', 'players')), team.staff.length ? team.staff.map((person) => person.name).join(', ') : null, team.next ? `Next: ${eventName(team.next)}, ${when(team.next)}` : 'No match in the calendar'],
      tags: [team.staff.length === 0 && tag('No coach', 'warn')], buttons: [team.runs && go('Open', 'team', team.id)],
    })), { empty: access.head ? 'No teams yet. Add one for each age group.' : 'You have no teams here yet.' }),
    (access.leads || upstairs.length > 0) && section("Up to the club's teams", upstairs.map((team) => row(team.teamId, team.teamName, {
      lines: [`${underText(`U${team.youngest}`)}s and older`, team.coaches.length ? team.coaches.join(', ') : 'No coach yet'],
      buttons: access.leads ? [
        form('Change', 'set_pathway_team', team.teamName, [youngest(team.youngest)], { fixed: { team: team.teamId, on: 'yes' }, note: upNote }),
        press('Stop', 'set_pathway_team', { team: team.teamId }, { confirm: `Stop players going up to ${team.teamName}? What is already agreed stands.`, tone: 'danger' }),
      ] : [],
    })), {
      empty: "None yet. Add the club's First Team, or another outside the academy, and its coach can ask for players.",
      buttons: [access.leads && others.length > upstairs.length && form('Let players go up to a team', 'set_pathway_team', 'Players going up', [
        pick('team', 'Club team', others.filter((team) => !upstairs.some((entry) => entry.teamId === team.id)).map((team) => ({ value: team.id, label: team.name }))), youngest(16),
      ], { fixed: { on: 'yes' }, note: upNote })],
    }),
  ], { buttons: [
    access.head && form('Add a new team', 'create_team', 'A new team', [
      pick('age', 'Age group', listed(AGE_GROUPS)), pick('format', 'Players a side', listed(GAME_FORMATS)), ask('text', 'name', 'Name', { max: 100, hint: 'Such as U13s' }),
    ], { submit: 'Add the team', tone: 'main', note: 'It joins the club and the academy straight away.' }),
    others.length > 0 && form('Add a team the club has', 'set_squad', 'Add a team', [pick('team', 'Team', others.map((team) => ({ value: team.id, label: `${team.name}, ${team.age_group}` })))], { submit: 'Add', fixed: { on: 'yes' }, note: "Everyone in it stays. Its coaches start to see its players here, and the academy's leaders can run it." }),
  ] });
}
async function oneTeam(phone: Phone, teamId: string | null): Promise<TeamRow> {
  const team = (await phone.db.loadTeams(phone.academy.id)).find((entry) => entry.id === teamId && entry.runs);
  if (!team) throw new Error('not_allowed');
  return team;
}
async function team(phone: Phone, teamId: string | null): Promise<Screen> {
  const { academy, access, db, userId } = phone;
  const here = await oneTeam(phone, teamId);
  const staff = (await db.loadStaff(academy.id)).filter((person) => person.user_id !== userId && !here.staff.some((entry) => entry.userId === person.user_id));
  const role = (value = 'team_coach') => pick('role', 'As', from(teamRoleLabel, TEAM_ROLES), { value });
  return screen(here.name, [
    section('Coaches', here.staff.map((person) => row(person.userId, person.name, {
      lines: [words(teamRoleLabel[person.role], person.userId === userId && 'you')],
      buttons: person.userId === userId || !here.manages ? [] : [
        form('Change', 'set_team_staff', person.name, [role(person.role)], { fixed: { team: here.id, person: person.userId } }),
        press('Remove', 'remove_team_staff', { team: here.id, person: person.userId }, { confirm: `Take ${person.name} off ${here.name}?`, tone: 'danger' }),
      ],
    })), { empty: 'Nobody yet.', note: "They run this team: its fixtures, line-ups and players. The academy's leaders can do the same for every team.",
      buttons: [here.manages && staff.length > 0 && form('Add someone from the academy', 'set_team_staff', `Add to ${here.name}`, [pick('person', 'Who', staff.map((person) => ({ value: person.user_id, label: person.person_name }))), role()], { submit: 'Add', fixed: { team: here.id }, tone: 'main', note: "Someone who isn't here yet can be invited by email from the website." })] }),
    section('Joining', here.joinCode ? [row('code', here.joinCode, { lines: ['Players and parents join with this code'] })] : [], { empty: 'No join code. Make one in the team settings.' }),
  ], { detail: words(here.ageGroup, here.gameFormat, count(here.players, 'player', 'players')), buttons: [
    form('Change the team', 'change_team', here.name, [
      ask('text', 'name', 'Name', { max: 100, value: here.name }), pick('age', 'Age group', listed(AGE_GROUPS.includes(here.ageGroup) ? AGE_GROUPS : [here.ageGroup, ...AGE_GROUPS]), { value: here.ageGroup }),
      pick('format', 'Players a side', listed((GAME_FORMATS as readonly string[]).includes(here.gameFormat) ? GAME_FORMATS : [here.gameFormat, ...GAME_FORMATS]), { value: here.gameFormat }),
    ], { fixed: { team: here.id } }),
    access.head && press('Take out of the academy', 'set_squad', { team: here.id }, { confirm: `Take ${here.name} out of the academy? It stays as an ordinary club team, with everyone in it.`, tone: 'danger' }),
  ] });
}

// Fixtures -------------------------------------------------------------------
const kinds = from(kindLabel, fixtureKinds);
const games = fixtureKinds.filter(isGame);
const fixtureFields = (event?: FixtureEntry): Field[] => {
  const kind = event ? (event.type === 'match' ? 'fixture' : event.type) : 'fixture';
  return [
    pick('kind', 'What it is', kinds, { value: kind }),
    maybe('text', 'opponent', 'Opponent', { max: 120, value: event?.opponent ?? '', when: { key: 'kind', is: games } }), pick('side', 'Home or away', [{ value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }], { value: event?.home === false ? 'away' : 'home', when: { key: 'kind', is: games } }),
    maybe('text', 'title', 'Name', { max: 120, value: event && !isGame(event.type) ? event.title : '', when: { key: 'kind', is: fixtureKinds.filter((value) => !isGame(value)) } }),
    ask('date', 'day', 'Day', { value: event?.date ?? '' }), maybe('time', 'start', 'Kick-off or start', { value: event?.startTime ?? '' }), maybe('time', 'meet', 'Meet at', { value: event?.meetTime ?? '' }),
    maybe('text', 'place', 'Where', { max: 300, value: event?.place ?? '' }), maybe('long', 'notes', 'Anything families should know', { max: 2000, value: event?.notes ?? '' }),
  ];
};
/** The matches whose team has been picked, in part or whole. Only the squad's own staff are told. */
async function pickedFor(phone: Phone, events: FixtureEntry[]): Promise<Set<string>> {
  const games = events.filter((event) => event.runs && isGame(event.type)).map((event) => event.id);
  const rows = await everyRowFor(games, (some, from, to) => phone.supabase.from('event_selections').select('event_id, player_positions').in('event_id', some).order('id').range(from, to));
  return new Set(rows.filter((entry) => Array.isArray(entry.player_positions) && entry.player_positions.some((spot) => !!spot && typeof spot === 'object' && !Array.isArray(spot) && !!(spot['playerId'] ?? spot['player_id']))).map((entry) => entry.event_id));
}
const pickTeam = (event: FixtureEntry, picked: boolean, tone: 'main' | 'plain' = 'plain') => event.runs && isGame(event.type) && go(picked ? 'Change the team' : 'Pick the team', 'selection', event.id, tone);
async function fixtures(phone: Phone): Promise<Screen> {
  const { academy, db, today } = phone;
  const found = await db.loadTeams(academy.id);
  const { team, squads } = choose(phone, found);
  const events = (await db.loadCalendar(academy.id, today, addDays(today, 395))).filter((event) => isPlaying(event.type) && (!team || event.teamId === team));
  const picked = await pickedFor(phone, events);
  const runs = found.filter((entry) => entry.runs);
  const months = [...new Set(events.map((event) => event.date.slice(0, 7)))];
  return screen('Fixtures', months.length === 0 ? [section(null, [], { empty: 'No matches are in the calendar yet.' })] : months.map((month) => section(
    new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    events.filter((event) => event.date.startsWith(month)).map((event): Row => row(event.id, `${event.teamName}: ${eventName(event)}`, {
      lines: [words(when(event), event.home === null ? null : event.home ? 'home' : 'away'), event.place],
      tags: [event.going !== null && tag(words(`${event.going} going`, event.waiting ? `${event.waiting} to answer` : null), event.waiting ? 'plain' : 'good'), picked.has(event.id) && tag('Team picked', 'good')], buttons: [pickTeam(event, picked.has(event.id)), event.runs && go('Open', 'fixture', event.id)],
    })),
  )), { squads, detail: "A whole season's list can be pasted in on the website.", buttons: [runs.length > 0 && form('Add a fixture', 'add_fixture', 'Add a fixture', [
    pick('team', 'Squad', runs.map((entry) => ({ value: entry.id, label: entry.name })), { value: runs.some((entry) => entry.id === team) ? team : runs.length === 1 ? runs[0]!.id : '' }), ...fixtureFields(),
  ], { submit: 'Add the fixture', tone: 'main', note: "Everyone in the squad is asked if they're going." })] });
}
async function oneFixture(phone: Phone, eventId: string | null): Promise<FixtureEntry> {
  const { academy, db, today } = phone;
  const event = (await db.loadCalendar(academy.id, addDays(today, -1), addDays(today, 395))).find((entry) => entry.id === eventId);
  if (!event || !event.runs) throw new Error('not_allowed');
  return event;
}
async function fixture(phone: Phone, eventId: string | null): Promise<Screen> {
  const event = await oneFixture(phone, eventId);
  const [guests, chosen] = await Promise.all([phone.db.loadCallUpsFor({ eventId: event.id }), pickedFor(phone, [event])]);
  const picked = chosen.has(event.id);
  return screen(`${event.teamName} ${eventName(event)}`, [
    section(null, [row('about', words(dayText(event.date, true), event.startTime), { lines: [words(kindLabel[event.type], event.home === null ? null : event.home ? 'home' : 'away'), event.meetTime && `Meet at ${event.meetTime}`, event.place, event.notes], tags: [event.going !== null && tag(words(`${event.going} going`, event.waiting ? `${event.waiting} to answer` : null))] })]),
    isGame(event.type) && section('The team', [], {
      empty: picked ? 'Picked. You can change it up to the day, and nobody is told when you do.' : 'Not picked yet. Plan it now and change it as replies come in.', buttons: [pickTeam(event, picked, 'main')],
    }),
    section('Players from other squads', guests.map((player) => row(player.id, `${named(player)}, ${player.teamName}`, {
      lines: [player.medical && `Medical: ${player.medical}`, player.answerNote && `"${player.answerNote}"`], tags: [tag(callUpLabel[player.status]!, player.status === 'agreed' ? 'good' : player.status === 'declined' ? 'bad' : 'warn')],
      buttons: [player.status !== 'declined' && press('Call off', 'end_call_up', { id: player.id }, { confirm: `Call off ${named(player)}?`, tone: 'danger' })],
    })), { empty: 'Nobody.', buttons: [go('Call someone up', 'callup', event.id, 'main')] }),
  ], { buttons: [
    form('Change', 'change_fixture', 'Change the fixture', fixtureFields(event), { fixed: { id: event.id }, note: 'Replies stay as they are.' }),
    press('Remove', 'remove_fixture', { id: event.id }, { confirm: "Take this out of every calendar, with its replies and line-up? It can't be brought back, and nobody is told.", tone: 'danger' }),
  ] });
}

// Call-ups -------------------------------------------------------------------
async function callup(phone: Phone, eventId: string | null): Promise<Screen> {
  const event = await oneFixture(phone, eventId);
  const players = await phone.db.loadCallUpChoices({ eventId: event.id });
  const line = (player: (typeof players)[number]) => {
    const clashes = clashesWith(event, player.commitments);
    return row(player.playerId, named(player), {
      lines: [player.atOnce && player.teamName, player.goalkeeper && 'Goalkeeper', ...clashes.map((clash) => clash.text)],
      tags: [player.approvalMissing && tag('Needs approval to play down', 'bad'), clashes.some((clash) => clash.sameTime) && tag('Clash', 'bad')],
      buttons: [!player.approvalMissing && (player.atOnce ? press('Call up', 'call_up', { event: event.id, player: player.playerId }, { tone: 'main' }) : form('Ask', 'call_up', `Ask for ${named(player)}`, [maybe('text', 'note', `A word for ${player.teamName}'s coach`, { max: 300 })], { submit: 'Ask', fixed: { event: event.id, player: player.playerId } }))],
    });
  };
  const waiting = players.filter((player) => !player.atOnce);
  return screen('Call someone up', [
    players.some((player) => player.atOnce) && section('Available to this squad', players.filter((player) => player.atOnce).map(line)),
    ...[...new Set(waiting.map((player) => player.teamName))].map((name) => section(name, waiting.filter((player) => player.teamName === name).map(line))),
    players.length === 0 && section(null, [], { empty: 'There is nobody else to call up.' }),
  ], { detail: `${event.teamName} ${eventName(event)}, ${when(event)}. The family is asked if they're going once a call-up is agreed.` });
}
async function callups(phone: Phone): Promise<Screen> {
  const { academy, access, db } = phone;
  const [rows, others, players, teams, upstairs] = await Promise.all([db.loadCallUps(academy.id), db.loadOtherSquads(academy.id), phone.players(), db.loadTeams(academy.id), db.loadPathwayTeams(academy.id)]);
  const found = [...teams, ...upstairs.map((team) => ({ id: team.teamId, name: team.teamName }))];
  const mine = rows.filter((entry) => entry.mayAnswer);
  const about = (entry: CallUpRow) => `${entry.to} ${eventName(entry)}, ${when(entry)}`;
  return screen('Call-ups', [
    mine.length > 0 && section('Waiting for you', mine.map((entry) => row(entry.id, `${named(entry)} for ${entry.to}`, {
      lines: [`${eventName(entry)}, ${when(entry)}`, `Asked by ${entry.askedBy}`, entry.note && `"${entry.note}"`, ...clashesWith({ date: entry.date, type: entry.type, startTime: entry.startTime, endTime: null }, entry.commitments).map((clash) => clash.text)],
      buttons: [form('Agree', 'answer_call_up', `Agree to ${named(entry)}`, [maybe('text', 'note', 'A word for their coach', { max: 300 })], { submit: 'Agree', fixed: { id: entry.id, agree: 'yes' }, tone: 'main', note: 'The family is then asked if they can go.' }), form('Not this time', 'answer_call_up', `${named(entry)} stays`, [maybe('text', 'note', 'A word for their coach', { max: 300 })], { submit: 'Send', fixed: { id: entry.id } })],
    }))),
    section('Coming up', rows.filter((entry) => !entry.mayAnswer).map((entry) => row(entry.id, `${named(entry)}, ${entry.from}`, {
      lines: [about(entry), entry.answerNote && `"${entry.answerNote}"`], tags: [tag(callUpLabel[entry.status]!, entry.status === 'agreed' ? 'good' : entry.status === 'declined' ? 'bad' : 'warn')],
      buttons: [entry.mayEnd && press('Call off', 'end_call_up', { id: entry.id }, { confirm: `Call off ${named(entry)}?`, tone: 'danger' })],
    })), { empty: 'No call-ups. Open a fixture, then call someone up.', buttons: [go('Fixtures', 'fixtures')] }),
    section('Also available to another squad', others.flatMap((entry) => {
      const player = players.find((one) => one.id === entry.playerId);
      return player ? [row(`${entry.playerId}${entry.teamId}`, `${player.shown}, ${player.teamName}`, { lines: [words(`Also ${entry.teamName}`, entry.until && `until ${dayText(entry.until, true)}`)], buttons: [access.head && press('Stop', 'set_other_squad', { player: entry.playerId, team: entry.teamId }, { confirm: `Stop ${player.shown} being available to ${entry.teamName}?` })] })] : [];
    }), { empty: 'Nobody.', note: 'For a player who regularly turns out for two squads. The head of academy decides.', buttons: [access.head && found.length > 1 && form('Make a player available', 'set_other_squad', 'Make a player available', [
      pick('player', 'Player', players.map((player) => ({ value: player.id, label: `${player.shown}, ${player.teamName}` }))), pick('team', 'Also available to', found.map((entry) => ({ value: entry.id, label: entry.name }))), maybe('date', 'until', 'Until', { hint: 'Leave empty for no end date' }),
    ], { fixed: { on: 'yes' }, note: "That squad's coach can then call them up without asking. Their main squad stays the same." })] }),
  ], { detail: 'A player has one main squad, and can play for another for a match, a session or a trip. Going up to a club team, such as the First Team, needs whoever leads the academy to agree.' });
}

// The end of the year ---------------------------------------------------------
async function yearmove(phone: Phone): Promise<Screen> {
  const { academy, db, today } = phone;
  const [move, found] = await Promise.all([db.loadYearMove(academy.id), db.loadTeams(academy.id)]);
  const { open, last } = move;
  const nameOf = (teamId: string | null) => found.find((team) => team.id === teamId)?.name ?? 'another squad';
  const undo = last && section(null, [row('last', `Moved on ${dayText(last.day)}`, { lines: [`${last.moved} moved and ${last.left} left`, `You can undo it until ${dayText(last.undoUntil)}`], buttons: [press('Undo it', 'undo_year_move', { id: last.id }, { confirm: 'Put everyone back in the squad they had, with their families? Anyone you have moved by hand since stays.', tone: 'danger' })] })]);
  if (!open) {
    return screen('End of year', [undo, section('Plan the move', [], {
      empty: `Each player gets a suggestion from the year they were born in and what you've decided in Next season. You change anyone you like, and nothing happens until you confirm.`,
      note: move.fromRules ? `${academy.book.name} changes age groups on ${dayText(move.suggested)}.` : `Suggested day: ${dayText(move.suggested, true)}, when your squads' season starts.`, buttons: [found.length > 0 && press('Plan the move', 'start_year_move', {}, { tone: 'main' })],
    })], { detail: 'Everyone moves up together on one day.' });
  }
  const said = (player: YearMovePlayer) => (player.what === 'move' ? `Moves to ${nameOf(player.to)}` : player.what === 'stay' ? 'Stays' : player.what === 'leave' ? 'Leaves the academy' : 'Not decided');
  const undecided = open.players.filter((player) => player.what === 'choose').length;
  const line = (player: YearMovePlayer): Row => row(player.id, named(player), {
    lines: [said(player), player.age ? `Under ${player.age} then${player.what === 'choose' ? ', and there is no squad for that age' : ''}` : null], tags: [player.what === 'choose' ? tag('Decide', 'bad') : player.changed && tag('Your choice')],
    buttons: [form(player.what === 'choose' ? 'Decide' : 'Change', 'decide_year_move', named(player), [pick('to', 'Next year', [{ value: 'stay', label: `Stay in ${nameOf(player.from)}` }, ...found.filter((team) => team.id !== player.from).map((team) => ({ value: team.id, label: `Move to ${team.name}` })), { value: 'leave', label: 'Leave the academy' }], { value: player.what === 'choose' ? '' : player.what === 'move' ? player.to! : player.what })], { fixed: { move: open.id, player: player.id } })],
  });
  return screen('End of year', [undo, ...found.map((team) => open.players.some((player) => player.from === team.id) && section(team.name, open.players.filter((player) => player.from === team.id).map(line)))], {
    detail: `${moveWords(open.players)}. ${open.status === 'set' ? `Confirmed for ${dayText(open.day, true)}. You can still change anyone before then.` : `Planned for ${dayText(open.day, true)}.${undecided ? ' Somebody still needs a decision before you can confirm.' : ''}`}`,
    buttons: [
      open.status === 'draft' && undecided === 0 && open.players.length > 0 && press(open.day <= today ? 'Move everyone now' : 'Confirm the move', 'confirm_year_move', { id: open.id }, { tone: 'main', confirm: `${moveWords(open.players)}, ${open.day <= today ? 'now' : `on ${dayText(open.day, true)}`}. Families move with their children, and no alert is sent, so tell them first. You can undo it for four weeks.` }),
      form('Change the day', 'change_year_move_day', 'Everyone moves on', [ask('date', 'day', 'Day', { value: open.day })], { fixed: { id: open.id } }),
      press(open.status === 'set' ? 'Cancel the move' : 'Throw the plan away', 'cancel_year_move', { id: open.id }, { confirm: 'Everyone stays where they are, and your choices here are lost.', tone: 'danger' }),
    ],
  });
}

export const squadScreens: Screens = { teams, team, fixtures, fixture, callups, callup, yearmove };

const teamAsked = { name: said(100), age: said(20), format: said(20) };
const fixtureAsked = { kind: oneOf(fixtureKinds), opponent: perhaps(120), side: z.string().default('home'), title: perhaps(120), day: dayAsked, start: perhapsTime, meet: perhapsTime, place: perhaps(300), notes: perhaps(2000) };
const readFixture = (input: { kind: FixtureKind; opponent: string | null; side: string; title: string | null; day: string; start: string | null; meet: string | null; place: string | null; notes: string | null }) => {
  if (isGame(input.kind) && !input.opponent) throw refuse('Add the opponent.');
  return { kind: input.kind, opponent: isGame(input.kind) ? input.opponent : null, title: isGame(input.kind) ? null : input.title, date: input.day, startTime: input.start, meetTime: input.meet, place: input.place, home: isGame(input.kind) ? input.side !== 'away' : null, notes: input.notes };
};
export const squadActs: Record<string, Act> = {
  create_team: act(z.object(teamAsked), async ({ academy, db }, input) => {
    if (ageOf(input.age) === null) throw refuse('Choose an age group.');
    return { message: `${input.name} added`, go: { screen: 'team' as const, id: await db.createTeam(academy.id, input.name, input.age, input.format) } };
  }),
  change_team: act(z.object({ team: id, ...teamAsked }), async ({ db }, input) => { await db.changeTeam(input.team, { name: input.name, age_group: input.age, game_format: input.format }); return 'Saved'; }),
  set_team_staff: act(z.object({ team: id, person: id, role: oneOf(TEAM_ROLES) }), async ({ db }, input) => { await db.setTeamStaff(input.team, input.person, input.role); return 'Saved'; }),
  remove_team_staff: act(z.object({ team: id, person: id }), async ({ db }, input) => { await db.removeTeamStaff(input.team, input.person); return 'Removed'; }),
  add_fixture: act(z.object({ team: id, ...fixtureAsked }), async ({ academy, db }, input) => {
    const { added } = await db.addFixtures(academy.id, [{ teamId: input.team, ...readFixture(input) }]);
    if (added === 0) throw refuse('That one is already in the calendar.');
    return 'Added, and the squad has been asked';
  }),
  change_fixture: act(z.object({ id, ...fixtureAsked }), async ({ db }, input) => { await db.changeFixture(input.id, readFixture(input)); return 'Saved'; }),
  remove_fixture: act(z.object({ id }), async ({ db }, input) => { await db.removeFixture(input.id); return { message: 'Removed', go: { screen: 'fixtures' as const, id: '' } }; }),
  call_up: act(z.object({ event: id, player: id, note: perhaps(300) }), async ({ db }, input) => ((await db.callUp(input.player, { eventId: input.event }, input.note ?? '')) === 'agreed' ? 'Called up. The family has been asked.' : 'Asked. Their coach will answer.')),
  answer_call_up: act(z.object({ id, agree: ticked, note: perhaps(300) }), async ({ db }, input) => { await db.answerCallUp(input.id, input.agree, input.note ?? ''); return input.agree ? 'Agreed. The family will be asked.' : 'Answered'; }),
  end_call_up: act(z.object({ id }), async ({ db }, input) => { await db.endCallUp(input.id); return 'Called off'; }),
  set_other_squad: act(z.object({ player: id, team: id, on: ticked, until: perhapsDay }), async ({ db }, input) => { await db.setOtherSquad(input.player, input.team, input.on, input.until); return input.on ? 'Saved' : 'Stopped'; }),
  set_pathway_team: act(z.object({ team: id, on: ticked, youngest: z.coerce.number().int().min(5).max(21).default(16) }), async ({ academy, db }, input) => { await db.setPathwayTeam(academy.id, input.team, input.on, input.youngest); return input.on ? 'Saved' : 'Stopped'; }),
  start_year_move: act(z.object({}), async ({ academy, db }) => { await db.startYearMove(academy.id); return 'Suggestions are ready'; }),
  change_year_move_day: act(z.object({ id, day: dayAsked }), async ({ db }, input) => { await db.changeYearMoveDay(input.id, input.day); return 'Day changed. Check the suggestions, then confirm.'; }),
  decide_year_move: act(z.object({ move: id, player: id, to: z.union([z.literal('stay'), z.literal('leave'), id]) }), async ({ db }, input) => {
    await (input.to === 'stay' || input.to === 'leave' ? db.decideYearMove(input.move, [input.player], input.to, null) : db.decideYearMove(input.move, [input.player], 'move', input.to));
    return 'Saved';
  }),
  confirm_year_move: act(z.object({ id }), async ({ db }, input) => ((await db.confirmYearMove(input.id)) === 'done' ? 'Everyone has moved' : 'Confirmed')),
  cancel_year_move: act(z.object({ id }), async ({ db }, input) => { await db.cancelYearMove(input.id); return 'Cancelled'; }),
  undo_year_move: act(z.object({ id }), async ({ db }, input) => { await db.undoYearMove(input.id); return 'Everyone is back'; }),
};
