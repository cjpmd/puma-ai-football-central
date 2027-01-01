import { byCorner, bySeason, byTest, footLabel } from '../passport';
import { z } from 'zod/v4';
import { availabilityLabel, availabilityNote, byAvailability, injuriesKept, injuryHistory, lookAgainText, nextSeason, painUp, type InjuryLine } from '../care';
import { checksToDo } from '../checks';
import { listFor } from '../curriculum';
import type { Goal } from '../db/core';
import type { Action, StaffMember } from '../db/growing';
import { clipLink, clipSeconds, clipTime, goingLabel, helpedLabel, hoursText, kindLabel, milestoneLabel, mindSkill, mindSkills, moments, momentsLabel, positionLabel, positions, practiceKinds, tooMuch, usualFootball, weekTo, type Going, type Helped, type MindSkill } from '../growing';
import { bandLabel, quarterStart, summarise } from '../growth';
import { addDays, audienceLabel, cornerLabel, CORNERS, dayText, GOAL_STATUSES, goalStatusLabel, reviewState, seasonOf, type Corner, type GoalStatus, type NoteAudience } from '../rules';
import { eventName, isPlaying } from '../squads';
import { peopleWith, roleWords } from '../staff';
import { thingsToDo } from '../today';
import { act, amount, count, dayAsked, id, ids, inSquad, nameIn, onePlayer, oneOf, people, perhaps, perhapsAmount, perhapsId, perhapsOneOf, perhapsTime, refuse, said, ticked, type Act, type Named, type Phone } from './kit';
import { viewsSection } from './curriculum';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, visit, words, type Button, type Row, type Screen, type ScreenName } from './screen';

type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;
const works = ({ access }: Phone) => access.coach || access.physio;

// Overview ------------------------------------------------------------------
async function overview(phone: Phone): Promise<Screen> {
  const { academy, access, db, today, userId } = phone;
  const seesPlayers = access.coach || access.physio || access.officer || access.education || access.psychologist;
  const seesReviews = works(phone);
  const seesGrowth = academy.growth_enabled && seesReviews;
  const players = seesPlayers ? await phone.players() : [];
  const everyone = players.map((player) => player.id);
  const [reviews, growth, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, fixtures, callUps, checks, coming, found] = await Promise.all([
    seesReviews ? db.loadReviews(everyone) : [],
    seesGrowth ? db.loadGrowth(academy.id) : [],
    seesGrowth ? db.loadPlayDowns(everyone) : [],
    access.head ? db.loadProspects(academy.id) : null,
    access.head ? db.loadVisits(academy.id) : [],
    access.officer ? db.loadConcerns(academy.id) : null,
    academy.checkins_enabled && (seesReviews || access.officer) ? db.loadCheckins(academy.id) : [],
    (async () => {
      if (!access.physio || !academy.recovery_enabled) return 0;
      const injuries = await db.loadInjuries(everyone);
      const { days } = await db.loadRecovery(injuries.map((injury) => injury.id));
      return injuries.filter((injury) => painUp(days.filter((day) => day.injury_id === injury.id && day.day >= addDays(today, -7)))).length;
    })(),
    access.leads || access.officer ? db.loadAftercare(academy.id) : null,
    access.leads ? db.loadPathway(everyone, nextSeason(today)) : [],
    db.loadOpenActions(everyone),
    access.coach ? db.loadFutures(everyone) : [],
    access.coach ? db.loadCalendar(academy.id, today, addDays(today, 21)).then((events) => events.filter((event) => isPlaying(event.type))) : [],
    access.coach ? db.loadCallUps(academy.id) : [],
    phone.areas.includes('checks') ? db.loadStaffChecks(academy.id) : [],
    access.headInPerson && academy.availability_enabled ? db.loadAvailability(academy.id) : null,
    seesPlayers ? db.loadTeams(academy.id).then(async (squads) => ({ squads, staff: await db.loadTeamPeople(squads.map((team) => team.id)) })) : { squads: [], staff: [] },
  ]);
  // Staff can be put in place before the players are, so every squad shows.
  const teams = [...new Map([...found.squads.map((team): [string, string] => [team.id, team.name]), ...players.map((player): [string, string] => [player.team_id, player.teamName])])];
  const todo = thingsToDo({ academy, access, userId, today, players, reviews, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, callUps: callUps.filter((row) => row.mayAnswer).length, checks: checksToDo(checks, academy.book, today, userId, access.leads) });
  const due = new Map(reviews.filter((review) => !review.coach_signed_at).map((review) => [review.player_id, review.due_on]));
  const measured = new Set(growth.filter((entry) => entry.measured_on >= quarterStart(today)).map((entry) => entry.player_id));
  return screen(todo.length === 0 ? 'Nothing needs you today' : todo.length === 1 ? 'One thing needs you' : `${todo.length} things need you`, [
    todo.length > 0 && section(null, todo.map((item) => row(`${item.area}-${item.text}`, `${item.count} ${item.text}`, { tags: [item.urgent && tag('Now', 'bad')], buttons: [go('Open', item.area)] }))),
    seesPlayers && section('Squads', teams.map(([team, name]) => {
      const squad = players.filter((player) => player.team_id === team);
      const states = squad.map((player) => reviewState(due.get(player.id), today));
      const late = states.filter((state) => state === 'overdue').length;
      const none = states.filter((state) => state === 'none').length;
      const changed = squad.filter((player) => player.change).length;
      const done = squad.filter((player) => measured.has(player.id)).length;
      const staff = peopleWith(found.staff, team);
      return row(team, name, {
        tags: [staff.length === 0 && tag('No staff', 'warn')],
        lines: [
          words(count(squad.length, 'player', 'players'), changed > 0 && `${changed} with changed training`),
          ...staff.map((person) => `${person.name}, ${roleWords(person.roles).toLowerCase()}`),
          seesReviews && squad.length > 0 && `Reviews: ${words(late > 0 && `${late} overdue`, none > 0 && `${none} not planned`) || 'all planned'}`,
          seesGrowth && squad.length > 0 && `Measured this quarter: ${done} of ${squad.length}`,
        ],
      });
    }), { empty: access.head ? 'No squads yet. Add them in Teams.' : 'No players are in your squads yet.', buttons: [phone.areas.includes('staff') && go('All staff', 'staff')] }),
    coming && section('Not fully available', [...coming].sort(byAvailability).flatMap((entry) => {
      const who = players.find((one) => one.id === entry.player_id);
      return who ? [row(who.id, who.shown, { lines: [who.teamName, lookAgainText(entry)], tags: [tag(availabilityLabel[entry.stage], entry.stage === 'not_training' ? 'warn' : 'plain')], buttons: [go('Open', 'player', who.id)] })] : [];
    }), { empty: 'Everyone is fully available.', note: availabilityNote }),
    access.coach && section('Matches in the next three weeks', fixtures.map((event) => row(event.id, eventName(event), {
      lines: [words(event.teamName, dayText(event.date), event.startTime), event.place],
    })), { empty: 'No matches are in the calendar.', buttons: [go('Fixtures', 'fixtures')] }),
  ]);
}

// Staff meeting -------------------------------------------------------------
const actionRow = (action: Action, today: string, name?: string): Row => row(action.id, name ? `${name}: ${action.body}` : action.body, {
  lines: [action.owner_name],
  tags: [action.due_on < today ? tag(`Was due ${dayText(action.due_on)}`, 'bad') : tag(`By ${dayText(action.due_on)}`)],
  buttons: [press('Mark as done', 'finish_action', { id: action.id })],
});
const addActionButton = (phone: Phone, player: Named, staff: StaffMember[]): Button => form('Add an action', 'add_action', `Action for ${player.shown}`, [
  ask('text', 'body', 'What happens next?', { max: 300, hint: "Every member of staff for this player can read it. Keep health and school details out." }),
  pick('owner', 'Who does it', staff.map((person) => ({ value: person.user_id, label: person.person_name })), { value: staff.some((person) => person.user_id === phone.userId) ? phone.userId : '' }),
  ask('date', 'due', 'By', { value: addDays(phone.today, 14) }),
], { fixed: { player: player.id }, submit: 'Add', tone: 'main' });

async function meeting(phone: Phone): Promise<Screen> {
  const { db, today } = phone;
  const { squad, squads } = inSquad(phone, await phone.players());
  const actions = await db.loadOpenActions(squad.map((player) => player.id));
  return screen('Staff meeting', [
    section('Open actions', actions.map((action) => actionRow(action, today, nameIn(squad)(action.player_id))), { empty: 'None open.' }),
    section('One player at a time', squad.map((player) => {
      const open = actions.filter((action) => action.player_id === player.id).length;
      return row(player.id, player.shown, { lines: [player.teamName, open > 0 && count(open, 'open action', 'open actions')], tags: [player.change && tag('Changed training', 'warn')], buttons: [go('Open', 'player', player.id)] });
    }), { empty: 'No players are in your squads yet.' }),
  ], { detail: 'Where each player is, and who does what next.', squads });
}

// Players -------------------------------------------------------------------
async function players(phone: Phone): Promise<Screen> {
  const { db, today } = phone;
  const { squad, squads } = inSquad(phone, await phone.players());
  const reviews = works(phone) ? await db.loadReviews(squad.map((player) => player.id)) : [];
  const due = new Map(reviews.filter((review) => !review.coach_signed_at).map((review) => [review.player_id, review.due_on]));
  return screen('Players', [section(null, squad.map((player) => {
    const state = reviewState(due.get(player.id), today);
    return row(player.id, player.shown, {
      lines: [`Number ${player.squadNumber}, ${player.teamName}`],
      tags: [
        player.change && tag('Changed training', 'warn'),
        player.availability === 'red' ? tag('Not available', 'bad') : player.availability === 'amber' && tag('Doubtful', 'warn'),
        works(phone) && (state === 'overdue' ? tag('Review overdue', 'bad') : state === 'none' ? tag('No review planned', 'warn') : tag(`Review ${dayText(due.get(player.id))}`)),
      ],
      buttons: [go('Open', 'player', player.id)],
    });
  }), { empty: 'No players here yet.' })], { detail: count(squad.length, 'player', 'players'), squads });
}

const noteButton = (phone: Phone, player: Named, goals: Goal[]): Button => {
  const { access } = phone;
  const choices: NoteAudience[] = access.physio ? ['family', 'staff', 'medical'] : ['family', 'staff'];
  return form('Add a note', 'add_note', `Note about ${player.shown}`, [
    ask('long', 'body', 'What did you see?', { max: 2000 }),
    pick('goal', 'Which goal is it about?', [{ value: '', label: 'Something else' }, ...goals.map((goal) => ({ value: goal.id, label: goal.title }))], { needed: false }),
    pick('audience', 'Who can see it?', from(audienceLabel, choices), { value: access.physio && !access.coach ? 'medical' : 'staff', hint: access.physio ? 'Coaches read "Staff only" notes. Keep injury details to "Physio only".' : null }),
  ], { fixed: { player: player.id }, submit: 'Save note' });
};
const clipFields = (goals: { value: string; label: string }[]) => [
  pick('goal', 'Goal', goals, { value: goals.length === 1 ? goals[0]!.value : '', hint: goals.length ? null : 'Set a goal on their record first' }),
  ask('text', 'title', 'What it shows', { max: 160 }),
  ask('link', 'url', 'Link', { max: 500, hint: 'Starts with https://' }),
  maybe('text', 'start', 'Starts at', { max: 8, hint: 'Like 12:30' }),
  pick('position', 'Position', [{ value: '', label: 'Any' }, ...from(positionLabel)], { needed: false }),
  pick('moment', 'Moment', [{ value: '', label: 'Any' }, ...from(momentsLabel)], { needed: false }),
  pick('audience', 'Who can see it?', from(audienceLabel, ['family', 'staff']), { value: 'family' }),
  maybe('text', 'question', 'A question for the player', { max: 300, hint: 'For example: what did you see before you turned?', when: { key: 'audience', is: ['family'] } }),
];
const clipNote = 'Link to a video that shows the goal. Check that other children in it may be shown to this family.';

const injuryRow = (entry: InjuryLine, buttons: Button[] = []): Row => row(entry.id, entry.title, { lines: [entry.when, entry.step, entry.repeat, entry.notes], buttons });
async function player(phone: Phone, playerId: string | null): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const who = await onePlayer(phone, playerId);
  const does = works(phone);
  const only = [who.id];
  const [record, clips, actions, staff, time, playing, growth, exams, futures, mind, curriculum, coached, injuries, coming] = await Promise.all([
    db.loadRecord(who.id), access.coach ? db.loadClips(who.id) : [], db.loadOpenActions(only), db.loadStaff(academy.id), db.loadBallTime(academy.id),
    does ? db.loadPlayingTime(academy.id, seasonOf(today).from) : [], academy.growth_enabled && does ? db.loadGrowth(academy.id) : [], db.loadExams(only, today),
    access.coach ? db.loadFutures(only) : [], access.coach || access.psychologist ? db.loadMind(only) : [],
    access.coach ? db.loadCurriculum(academy.id) : [], access.coach ? db.loadCoachedSquads(academy.id) : [], access.physio ? db.loadInjuryHistory(who.id) : null, access.headInPerson && academy.availability_enabled ? db.loadAvailability(academy.id) : null,
  ]);
  const back = coming?.find((entry) => entry.player_id === who.id);
  const hurt = injuries && injuryHistory(injuries);
  const topics = listFor(curriculum, coached.find((squad) => squad.id === who.team_id)?.age ?? null);
  const { notes, reviews } = record;
  const goals = record.goals.filter((goal) => goal.status !== 'dropped');
  const planned = reviews.find((review) => !review.coach_signed_at);
  const played = playing.find((entry) => entry.player_id === who.id);
  const week = weekTo(time.get(who.id) ?? [], today);
  const grown = summarise(growth.filter((entry) => entry.player_id === who.id));
  const exam = exams[0];
  const skill = mind.find((entry) => !entry.ended_at);
  const now = [
    played && played.possible_minutes > 0 && row('played', 'Playing time', { lines: [`${Math.round((played.squad_minutes / played.possible_minutes) * 100)}% of the squad's minutes, ${count(played.matches, 'match', 'matches')}`] }),
    academy.practice_enabled && row('ball', 'On the ball this week', { lines: [week.days ? `${hoursText(week.football)} on ${count(week.days, 'day', 'days')}` : 'Nothing logged'] }),
    grown?.band && row('growth', 'Growth', { lines: [words(bandLabel[grown.band], grown.cmPerYear !== null && `${grown.cmPerYear} cm a year`)] }),
    exam && row('exam', exam.starts_on <= today ? 'Exams now' : 'Exams', { lines: [`${exam.what}, ${dayText(exam.starts_on)} to ${dayText(exam.ends_on)}`], tags: [exam.starts_on <= addDays(today, 14) && tag('Soon', 'warn')] }),
    skill && row('skill', 'Mind skill', { lines: [mindSkill[skill.skill as MindSkill].label] }),
    futures[0] && row('futures', 'Futures', { lines: [futures[0].support] }),
  ].filter((entry) => !!entry);
  return screen(who.shown, [
    who.change && section(null, [row('change', `Changed training until ${dayText(who.change.until)}`, { lines: [who.change.what], tags: [tag('Now', 'warn')], buttons: [does && press('Back to normal', 'end_change', { player: who.id })] })]),
    hurt && hurt.now.length > 0 && section('Injured now', hurt.now.map((entry) => injuryRow(entry, [go('Open', 'injury', entry.id)]))),
    now.length > 0 && section('Now', now),
    section('Working on', goals.map((goal) => row(goal.id, goal.title, {
      lines: [words(cornerLabel[goal.corner as Corner], count(notes.filter((note) => note.goal_id === goal.id).length, 'note', 'notes'), curriculum.find((topic) => topic.id === goal.topic_id && topic.title !== goal.title)?.title)],
      tags: [tag(goalStatusLabel[goal.status as GoalStatus], goal.status === 'achieved' ? 'good' : 'plain')],
      buttons: [does && (access.coach || goal.corner === 'physical') && form('Change progress', 'goal_status', goal.title, [pick('status', 'How is it going?', from(goalStatusLabel, GOAL_STATUSES), { value: goal.status })], { fixed: { id: goal.id } })],
    })), {
      empty: access.coach ? 'No goals yet. Two or three is plenty.' : 'No goals you can see.',
      buttons: [does && form('Add a goal', 'add_goal', `New goal for ${who.shown}`, [
        ask('text', 'title', 'What are they working on?', { max: 200 }),
        ...(access.coach ? [pick('corner', 'Part of the game', from(cornerLabel, CORNERS), { value: 'technical' })] : []),
        ...(topics.length ? [pick('topic', 'From the curriculum', [{ value: '', label: 'Something of their own' }, ...topics.map((topic) => ({ value: topic.id, label: topic.title }))], { needed: false })] : []),
      ], { fixed: { player: who.id, ...(access.coach ? {} : { corner: 'physical' }) }, note: "The player and family see their goals, so write it the way you'd say it to them.", submit: 'Add goal' })],
    }),
    section('Actions', actions.map((action) => actionRow(action, today)), { empty: 'None open.', buttons: [addActionButton(phone, who, staff)] }),
    does && section('Reviews', reviews.map((review) => row(review.id, dayText(review.due_on, true), {
      tags: [review.coach_signed_at ? tag(review.parent_signed_at ? 'Signed by both' : 'Signed by coach', 'good') : review.due_on < today ? tag('Overdue', 'bad') : tag('Next')],
      buttons: [go('Open', 'review', review.id)],
    })), {
      empty: 'None planned.',
      buttons: [!planned && access.coach && form('Plan a review', 'plan_review', `Plan a review for ${who.shown}`, [
        ask('date', 'due', 'Date', { value: addDays(today, 21) }), maybe('time', 'time', 'Time'), maybe('text', 'place', 'Where', { max: 120 }), maybe('tick', 'parent', 'With a parent or guardian', { value: 'yes' }),
      ], { fixed: { player: who.id }, submit: 'Plan review', tone: 'main' })],
    }),
    access.coach && goals.length > 0 && section('Clips', clips.map((clip) => clipRow(clip, goals.find((goal) => goal.id === clip.goal_id)?.title)), {
      empty: 'Link a video that shows what a goal looks like.',
      buttons: [form('Add a clip', 'add_clip', 'Add a clip', clipFields(goals.map((goal) => ({ value: goal.id, label: goal.title }))), { fixed: { player: who.id }, note: clipNote, submit: 'Add clip' })],
    }),
    hurt
      ? section(hurt.now.length ? 'Past injuries' : 'Injuries', hurt.before.map((entry) => injuryRow(entry)), { empty: hurt.now.length ? 'None before this.' : 'None recorded.', note: 'Coaches never see these.' })
      : coming
        ? section('Availability', [row('ready', back ? availabilityLabel[back.stage] : 'Fully available', { lines: [back ? lookAgainText(back) : 'No injury is open with the physio.'] })], { note: availabilityNote })
        : section('Injuries', [], { empty: injuriesKept }),
    (does || notes.length > 0) && section('Notes', notes.slice(0, 40).map((note) => row(note.id, note.body, {
      lines: [words(note.author_name, dayText(note.created_at), goals.find((goal) => goal.id === note.goal_id)?.title)], tags: [tag(audienceLabel[note.audience as NoteAudience])],
    })), { empty: 'No notes yet.' }),
  ], {
    detail: `${who.teamName}, number ${who.squadNumber}`,
    buttons: [
      does && noteButton(phone, who, goals),
      does && form('Change their training', 'change_training', `Change training for ${who.shown}`, [
        ask('text', 'what', 'What changes?', { max: 300, hint: 'For example: no repeated jumping' }), ask('date', 'until', 'Until', { value: addDays(today, 7) }),
      ], { fixed: { player: who.id }, note: 'Coaches and the family see this. Say what to do differently, not what is wrong.' }),
      access.coach && go('Passport', 'passport', who.id),
    ],
  });
}

async function passport(phone: Phone, playerId: string | null): Promise<Screen> {
  const who = await onePlayer(phone, playerId);
  const found = await phone.db.loadPassport(who.id);
  const number = (value: number) => value.toLocaleString('en-GB');
  return screen(`${who.shown}'s development passport`, [
    (found.about || found.likesToPlay) && section('In their own words', [row('about', found.about ?? `Likes to play: ${found.likesToPlay}`, { lines: [found.about && found.likesToPlay && `Likes to play: ${found.likesToPlay}`] })]),
    found.played.length > 0 && section('Matches and minutes', bySeason(found).map((season) => row(`m${season.season}`, season.label, { lines: [season.teams.join(', '), words(count(season.matches, 'match', 'matches'), `${number(season.minutes)} minutes`), season.positions.join(', ')] }))),
    found.goals.length > 0 && section('Development', byCorner(found.goals).map((area) => row(`c${area.corner}`, cornerLabel[area.corner], { lines: [`${area.achieved} of ${count(area.worked, 'goal', 'goals')} achieved`], bar: { share: area.achieved / area.worked, mark: null } }))),
    section('Goals', found.goals.map((goal, at) => row(`g${at}`, goal.title, { lines: [`${cornerLabel[goal.corner as Corner]}, since ${dayText(goal.since, true)}`], tags: [tag(goalStatusLabel[goal.status as GoalStatus])] })), { empty: 'None yet.' }),
    found.tests.length > 0 && section('Fitness tests', byTest(found.tests).map(({ test, unit, points }) => row(`t${test}`, test, { lines: [`${points.at(-1)!.value} ${unit}, ${dayText(points.at(-1)!.day, true)}`, points.length > 1 && `First: ${points[0]!.value} ${unit}, ${dayText(points[0]!.day, true)}`] }))),
    found.milestones.length > 0 && section('Steps', found.milestones.map((step, at) => row(`s${at}`, milestoneLabel[step.kind], { lines: [words(dayText(step.day, true), step.until && `until ${dayText(step.until, true)}`, step.detail)] }))),
    section('Reviews', found.reviews.map((review, at) => row(`r${at}`, dayText(review.on, true), { lines: [review.agreed, review.coach] })), { empty: 'None signed yet.' }),
    section('Notes shared with the family', found.notes.map((note, at) => row(`n${at}`, note.body, { lines: [`${note.author}, ${dayText(note.at, true)}`] })), { empty: 'None yet.' }),
    (found.summary || found.maySum) && section('Closing summary', found.summary ? [row('summary', found.summary, { lines: [words(found.summaryBy, found.summaryAt && dayText(found.summaryAt, true))] })] : [], {
      empty: 'Nothing yet. Write it when the player is moving on, before they leave the squad.',
      buttons: [found.maySum && form(found.summary ? 'Change it' : 'Write it', 'save_passport_summary', `Closing summary for ${who.shown}`, [maybe('long', 'summary', 'What should the next club know?', { value: found.summary ?? '', max: 2000 })],
        { fixed: { player: who.id }, note: 'The family sees it as soon as you save, and can take it to a new club. Leave out injuries, growth and anything private. Empty it to take it away.' })],
    }),
  ], { detail: words(found.teamName, found.clubName, found.foot && footLabel[found.foot].toLowerCase()) || null });
}

// Reviews -------------------------------------------------------------------
const voiceLabel: Record<string, string> = { player: 'Player', parent: 'Parent or guardian', coach: 'Coach', physio: 'Physio', staff: 'Staff' };
async function review(phone: Phone, reviewId: string | null): Promise<Screen> {
  const { academy, access, db, today, userId } = phone;
  const { review: found, goals, voices } = await db.loadReview(reviewId ?? '');
  const who = await onePlayer(phone, found.player_id);
  const separate = access.coach ? await viewsSection(phone, found.id, who.shown, found.coach_signed_at !== null) : null;
  const signed = found.coach_signed_at !== null;
  const mine = voices.find((voice) => voice.author_id === userId);
  const agreedHelper = academy.ai_drafts_enabled ? { label: 'Draft from goals and notes', note: 'It can be wrong. Read every word and change it before you sign.', action: 'draft_review', into: 'agreed' } : null;
  return screen(`Review for ${who.shown}`, [
    section('Views before the meeting', voices.map((voice) => row(voice.id, voice.body, { lines: [words(voiceLabel[voice.voice], voice.voice !== 'player' && voice.author_name)] })), {
      empty: 'Nobody has added anything yet.',
      buttons: [!signed && form(mine ? 'Change your view' : 'Add your view', 'review_view', 'Your view', [ask('long', 'body', 'Your view', { max: 2000, value: mine?.body ?? '' })], { fixed: { id: found.id }, note: 'Staff read this. The family sees only what is agreed.' })],
    }),
    section('Goals', goals.map((goal) => row(goal.id, goal.title, {
      lines: [cornerLabel[goal.corner as Corner]], tags: [tag(goalStatusLabel[goal.status as GoalStatus], goal.status === 'achieved' ? 'good' : 'plain')],
      buttons: [!signed && (access.coach || goal.corner === 'physical') && form('Change progress', 'goal_status', goal.title, [pick('status', 'How is it going?', from(goalStatusLabel, ['started', 'improving', 'on_track', 'achieved']), { value: goal.status })], { fixed: { id: goal.id } })],
    })), { empty: "No goals set yet. Add them on the player's page." }),
    separate,
    section('What we agreed', found.agreed ? [row('agreed', found.agreed)] : [], {
      empty: access.coach ? 'Nothing written yet.' : 'The coach writes this.',
      note: signed ? null : "Once you sign, the words can't be changed.",
      buttons: signed || !access.coach ? [] : [
        form(found.agreed ? 'Change the words' : 'Write what was agreed', 'review_words', 'What we agreed', [ask('long', 'agreed', `Write this so ${who.shown} would understand it`, { max: 4000, value: found.agreed ?? '' })], { fixed: { id: found.id }, submit: 'Save draft', note: 'The family sees nothing until you sign.', helper: agreedHelper }),
        form('Sign and share with the family', 'review_sign', 'Sign and share', [
          ask('long', 'agreed', 'What we agreed', { max: 4000, value: found.agreed ?? '' }), ask('date', 'next', 'Next review', { value: addDays(today, 84) }), maybe('tick', 'parent', 'With a parent or guardian', { value: 'yes' }),
        ], { fixed: { id: found.id }, tone: 'main', submit: 'Sign and share', note: "Read it through once more. After you sign, the words can't be changed.", helper: agreedHelper }),
      ],
    }),
  ], {
    detail: signed
      ? `Signed by ${found.coach_name} on ${dayText(found.coach_signed_at, true)}. ${found.parent_signed_at ? `Signed by ${found.parent_name} on ${dayText(found.parent_signed_at, true)}.` : 'Waiting for a parent to sign.'}`
      : words(`${found.due_on < today ? 'Was due' : 'Due'} ${dayText(found.due_on, true)}`, found.meeting_time?.slice(0, 5), found.place, found.with_parent && (found.parent_coming_at ? 'a parent is coming' : 'no parent has replied yet')),
  });
}

// Playing time --------------------------------------------------------------
async function playing(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const { squad, squads, team, teamName } = inSquad(phone, await phone.players(), false);
  const season = seasonOf(today);
  const [time, minutes, ages] = await Promise.all([db.loadBallTime(academy.id), db.loadPlayingTime(academy.id, season.from), db.loadAges(academy.id)]);
  const age = new Map(ages.map((entry) => [entry.player_id, entry.age]));
  const weeks = squad.map((entry) => ({ entry, week: weekTo(time.get(entry.id) ?? [], today), usual: usualFootball(time.get(entry.id) ?? [], today) })).sort((a, b) => a.week.football - b.week.football);
  const most = Math.max(1, ...weeks.map(({ week }) => week.football));
  const played = new Map(minutes.map((entry) => [entry.player_id, entry]));
  const share = (entry: Named) => { const found = played.get(entry.id); return found && found.possible_minutes > 0 ? found.squad_minutes / found.possible_minutes : null; };
  return screen('Playing time', [
    section('Time on the ball, last seven days', academy.practice_enabled ? weeks.map(({ entry, week, usual }) => row(entry.id, entry.shown, {
      lines: [`${hoursText(week.football)} on ${count(week.days, 'day', 'days')}, usually ${hoursText(usual)}`, practiceKinds.filter((kind) => week.byKind[kind]).map((kind) => `${kindLabel[kind]} ${hoursText(week.byKind[kind]!)}`).join(', ')],
      tags: [tooMuch(week, age.get(entry.id) ?? null) && tag('More hours of organised sport than their age', 'warn'), week.active === 7 && tag('No day off', 'warn')],
      bar: { share: week.football / most, mark: null },
    })) : [], {
      empty: academy.practice_enabled ? 'No players here yet.' : access.head ? 'Switch on time on the ball in Settings, once the data protection assessment covers it.' : "The academy hasn't switched this on yet.",
      note: academy.practice_enabled ? "Families add practice outside the club, so a short bar may only mean nobody has logged it. More hours of organised sport a week than years of age is linked with more overuse injuries: a reason to talk to the family, not a prediction." : null,
      buttons: [academy.practice_enabled && access.coach && squad.length > 0 && form('Add training', 'log_training', `Training, ${teamName || squad[0]!.teamName}`, [
        ask('date', 'day', 'Day', { value: today }), ask('number', 'minutes', 'Minutes', { value: '90' }), ask('people', 'players', 'Who was there', { value: squad.map((entry) => entry.id).join(','), options: people(squad, false) }),
      ], { fixed: { team: team || squad[0]!.team_id }, note: 'Saving the same day again replaces it.', tone: 'main' })],
    }),
    section(`Matches, ${season.label}`, [...squad].sort((a, b) => (share(a) ?? 2) - (share(b) ?? 2)).map((entry) => {
      const found = played.get(entry.id);
      const part = share(entry);
      const total = (found?.positions ?? []).reduce((sum, place) => sum + place.minutes, 0);
      return row(entry.id, entry.shown, {
        lines: [
          part === null ? 'No match minutes yet' : `${Math.round(part * 100)}% of the squad's minutes`,
          found && found.matches > 0 && words(count(found.matches, 'match', 'matches'), `${found.minutes} minutes`, found.other_team_matches > 0 && `${found.other_team_matches} for another team`),
          (found?.positions ?? []).slice(0, 3).map((place) => `${place.position} ${Math.round((place.minutes / total) * 100)}%`).join(', '),
        ],
        tags: [part !== null && part < 0.5 && tag('Under half', 'warn')], bar: part === null ? null : { share: part, mark: 0.5 },
      });
    }), { empty: 'No players here yet.', note: 'The mark is half. Matches missed through injury or absence count too, so check before you act on it.' }),
  ], { squads });
}

// Video ---------------------------------------------------------------------
type ClipLike = Awaited<ReturnType<Phone['db']['loadClips']>>[number];
const clipRow = (clip: ClipLike, goal: string | undefined, name?: string): Row => row(clip.id, name ? `${name}: ${clip.title}` : clip.title, {
  lines: [
    words(goal, clip.position && positionLabel[clip.position as keyof typeof positionLabel], clip.moment && momentsLabel[clip.moment as keyof typeof momentsLabel], clip.starts_at_seconds && `from ${clipTime(clip.starts_at_seconds)}`),
    clip.question, clip.answer && `${clip.answered_by_name}: ${clip.answer}`,
  ],
  tags: [clip.question && !clip.answer && tag('Waiting for an answer', 'warn'), clip.audience === 'staff' && tag('Staff only')],
  buttons: [visit('Watch', clipLink(clip.url, clip.starts_at_seconds)), press('Remove', 'remove_clip', { id: clip.id }, { confirm: 'Remove this clip and any answer to it?', tone: 'danger' })],
});
async function video(phone: Phone): Promise<Screen> {
  const { db } = phone;
  const { squad, squads } = inSquad(phone, await phone.players());
  const everyone = squad.map((entry) => entry.id);
  const [goals, clips] = await Promise.all([db.loadGoals(everyone), db.loadAllClips(everyone)]);
  const nameOf = nameIn(squad);
  const waiting = clips.filter((clip) => clip.question && !clip.answer);
  const rest = clips.filter((clip) => !waiting.includes(clip));
  const show = (clip: (typeof clips)[number]) => clipRow(clip, clip.academy_goals.title, nameOf(clip.player_id));
  // A goal belongs to one player, so choosing the goal chooses the player.
  const choices = goals.map((goal) => ({ value: goal.id, label: `${nameOf(goal.player_id)}: ${goal.title}` })).sort((a, b) => a.label.localeCompare(b.label));
  return screen('Video', [
    waiting.length > 0 && section('Waiting for an answer', waiting.map(show)),
    section(waiting.length ? 'Other clips' : null, rest.map(show), { empty: choices.length ? 'No clips yet.' : 'A clip belongs to a goal. Add a goal to a player first.' }),
  ], {
    detail: "Clips linked to players' goals. Ask a question and the player answers in the app.", squads,
    buttons: [choices.length > 0 && form('Add a clip', 'add_clip', 'Add a clip', clipFields(choices), { note: clipNote, submit: 'Add clip', tone: 'main' })],
  });
}

// Mind skills ---------------------------------------------------------------
async function mind(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  if (!academy.mind_enabled) return screen('Mind skills', [section(null, [], { empty: access.head ? 'Switched off. Turn it on in Settings, once the data protection assessment covers it.' : "The academy hasn't switched this on yet." })]);
  const { squad, squads } = inSquad(phone, await phone.players());
  const rows = await db.loadMind(squad.map((entry) => entry.id));
  return screen('Mind skills', [section(null, squad.map((entry) => {
    const theirs = rows.filter((found) => found.player_id === entry.id);
    const now = theirs.find((found) => !found.ended_at);
    const before = [...new Set(theirs.filter((found) => found.ended_at).map((found) => mindSkill[found.skill as MindSkill].label.toLowerCase()))];
    const tries = (now?.academy_mind_tries ?? []).filter((found) => found.day >= addDays(today, -13)).sort((a, b) => b.day.localeCompare(a.day));
    return row(entry.id, entry.shown, {
      lines: [
        now ? `${mindSkill[now.skill as MindSkill].label}: ${now.practice}` : 'Nothing set',
        now && (tries.length ? `Tried on ${count(tries.length, 'day', 'days')} in two weeks. Last time: ${helpedLabel[tries[0]!.helped as Helped].toLowerCase()}` : 'Not tried in the last two weeks'),
        before.length > 0 && `Before: ${before.join(', ')}`,
      ],
      buttons: [now ? press('Finish it', 'end_mind', { id: now.id }, { confirm: `Finish this skill for ${entry.shown}?` }) : form('Set a skill', 'set_mind', `A mind skill for ${entry.shown}`, [
        pick('skill', 'Skill', mindSkills.map((value) => ({ value, label: mindSkill[value].label })), { value: 'goal' }),
        maybe('long', 'practice', 'What to practise', { max: 500, hint: 'In words this player would use. Leave it empty to use ours.' }),
      ], { fixed: { player: entry.id }, note: 'The player and family see it. One at a time, for a few weeks, works better than several.', submit: 'Set it' })],
    });
  }), { empty: 'No players are in your squads yet.' })], { detail: 'Practised like any other skill. If a player is struggling, speak to the wellbeing officer instead of setting one.', squads });
}

// School and life -----------------------------------------------------------
async function school(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const { squad, squads } = inSquad(phone, await phone.players());
  const everyone = squad.map((entry) => entry.id);
  const reads = academy.school_enabled && (access.leads || access.officer || access.education);
  const [notes, exams, workshops, time] = await Promise.all([reads ? db.loadSchoolNotes(everyone) : [], db.loadExams(everyone, today), db.loadWorkshops(academy.id), db.loadBallTime(academy.id)]);
  const nameOf = nameIn(squad);
  const latest = new Map([...notes].reverse().map((note) => [note.player_id, note]));
  const order: Record<string, number> = { needs_help: 0, some_help: 1, well: 2 };
  const need = (playerId: string) => order[latest.get(playerId)?.going ?? ''] ?? 3;
  const been = new Set(workshops.flatMap((shop) => shop.academy_workshop_players.map((entry) => entry.player_id)));
  const never = squad.filter((entry) => !been.has(entry.id));
  return screen('School and life', [
    section('Exams coming up', exams.map((exam) => {
      const week = weekTo(time.get(exam.player_id) ?? [], today);
      return row(exam.id, nameOf(exam.player_id), {
        lines: [`${exam.what}, ${dayText(exam.starts_on)} to ${dayText(exam.ends_on)}`, academy.practice_enabled && week.active > 0 && `${hoursText(week.football + week.otherSport)} of sport in the last seven days`],
        tags: [exam.starts_on <= today ? tag('On now', 'warn') : exam.starts_on <= addDays(today, 14) && tag('Within two weeks', 'warn')],
        buttons: [reads && press('Remove', 'remove_exam', { id: exam.id }, { confirm: 'Remove these exam dates?', tone: 'danger' })],
      });
    }), {
      empty: academy.school_enabled ? 'None added. Families can add them in the app.' : access.head ? 'Exams and school notes are switched off. Turn them on in Settings, once the data protection assessment covers them.' : "The academy hasn't switched on exams and school notes yet.",
      buttons: [reads && form('Add exams', 'add_exam', 'Add exams', [pick('player', 'Player', people(squad)), ask('text', 'what', 'What', { max: 120, hint: 'For example: National 5 prelims' }), ask('date', 'from', 'First day', { value: today }), ask('date', 'to', 'Last day', { value: today })], { note: 'Coaches see these dates, so they can ease training.' })],
    }),
    reads && section('How school is going', [...squad].sort((a, b) => need(a.id) - need(b.id)).map((entry) => {
      const note = latest.get(entry.id);
      return row(entry.id, entry.shown, {
        lines: note ? [words(note.attendance !== null && `${note.attendance}% attendance`, dayText(note.noted_on), note.author_name), note.note] : ['No note yet'],
        tags: [note && tag(goingLabel[note.going as Going], note.going === 'needs_help' ? 'bad' : note.going === 'some_help' ? 'warn' : 'good')],
        buttons: [form('Add a note', 'add_school_note', `School note, ${entry.shown}`, [
          pick('going', 'How is school?', from(goingLabel), { value: 'well' }), maybe('number', 'attendance', 'Attendance, %'), maybe('long', 'note', 'Anything to add', { max: 1000, hint: 'Anything about safety goes through a wellbeing concern, not here.' }),
        ], { fixed: { player: entry.id }, note: "Read by you, the head of academy and the wellbeing officers. Coaches and families don't see it. Deleted after a year." })],
      });
    })),
    section('Workshops', workshops.map((shop) => row(shop.id, shop.title, { lines: [words(shop.led_by, dayText(shop.held_on, true)), `${count(shop.academy_workshop_players.length, 'of your players was there', 'of your players were there')}`] })), {
      empty: 'None recorded. Think online safety, money, nutrition, or what happens after football.',
      note: workshops.length && never.length ? `Not been to any yet: ${never.map((entry) => entry.shown).join(', ')}` : null,
      buttons: [squad.length > 0 && form('Record a workshop', 'add_workshop', 'Record a workshop', [
        ask('text', 'title', 'What was it about?', { max: 160 }), maybe('text', 'ledBy', 'Led by', { max: 120 }), ask('date', 'day', 'Day', { value: today }), ask('people', 'players', 'Who was there', { value: everyone.join(','), options: people(squad) }),
      ], { note: 'Families see its name and the day.' })],
    }),
  ], { squads });
}

export const developmentScreens: Screens = { overview, meeting, players, player, passport, review, playing, video, mind, school };

export const developmentActs = {
  save_passport_summary: act(z.object({ player: id, summary: z.string().trim().max(2000).default('') }), async ({ db }, input) => { await db.savePassportSummary(input.player, input.summary); return input.summary ? 'Saved. The family can see it' : 'Taken away'; }),
  finish_action: act(z.object({ id }), async ({ db }, input) => { await db.finishAction(input.id); return 'Done'; }),
  add_action: act(z.object({ player: id, body: said(300), owner: id, due: dayAsked }), async ({ db }, input) => { await db.addAction(input.player, input.body, input.owner, input.due); return 'Action added'; }),
  add_note: act(z.object({ player: id, body: said(2000), goal: z.string().default(''), audience: oneOf(['family', 'staff', 'medical']) }), async ({ db }, input) => {
    await db.addNote(input.player, input.body, input.audience, input.goal || null);
    return input.audience === 'family' ? 'Note shared with the family' : 'Note saved';
  }),
  add_goal: act(z.object({ player: id, title: said(200), corner: oneOf(CORNERS), topic: perhapsId }), async ({ db }, input) => { await db.addGoal(input.player, input.title, input.corner, input.topic); return 'Goal added'; }),
  goal_status: act(z.object({ id, status: oneOf(GOAL_STATUSES) }), async ({ db }, input) => { await db.setGoalStatus(input.id, input.status); return 'Goal updated'; }),
  change_training: act(z.object({ player: id, what: said(300), until: dayAsked }), async ({ db, today }, input) => {
    if (input.until < today) throw refuse('Choose today or a later day.');
    await db.changeTraining(input.player, input.what, input.until);
    return 'Training changed';
  }),
  end_change: act(z.object({ player: id }), async ({ db }, input) => { await db.endTrainingChanges(input.player); return 'Back to normal training'; }),
  plan_review: act(z.object({ player: id, due: dayAsked, time: perhapsTime, place: perhaps(120), parent: ticked }), async ({ db }, input) => {
    const review = await db.planReview({ playerId: input.player, dueOn: input.due, time: input.time, place: input.place, withParent: input.parent });
    return { message: 'Review planned', go: { screen: 'review' as const, id: review } };
  }),
  review_view: act(z.object({ id, body: said(2000) }), async ({ db }, input) => { await db.saveVoice(input.id, input.body); return 'Your view is saved'; }),
  review_words: act(z.object({ id, agreed: said(4000) }), async ({ db }, input) => { await db.changeReview(input.id, { agreed: input.agreed }); return 'Draft saved'; }),
  review_sign: act(z.object({ id, agreed: said(4000), next: dayAsked, parent: ticked }), async ({ db }, input) => {
    await db.changeReview(input.id, { agreed: input.agreed });
    await db.signReview(input.id, { dueOn: input.next, withParent: input.parent });
    return 'Signed and shared with the family';
  }),
  log_training: act(z.object({ team: id, day: dayAsked, minutes: amount.pipe(z.number().int().max(300)), players: ids }), async ({ db }, input) => { await db.logSquadTraining(input.team, input.day, input.minutes, input.players); return 'Training saved'; }),
  add_clip: act(z.object({ player: z.string().default(''), goal: id, title: said(160), url: z.string().trim().startsWith('https://').max(500), start: z.string().trim().default(''), position: perhapsOneOf(positions), moment: perhapsOneOf(moments), audience: oneOf(['family', 'staff']), question: perhaps(300) }), async (phone, input) => {
    const starts = input.start ? clipSeconds(input.start) : null;
    if (input.start && starts === null) throw refuse('Write the start time like 12:30.');
    const goal = (await phone.db.loadGoals((await phone.players()).map((entry) => entry.id), true)).find((entry) => entry.id === input.goal);
    if (!goal) throw new Error('not_allowed');
    await phone.db.addClip({ goal_id: goal.id, player_id: goal.player_id, title: input.title, url: input.url, audience: input.audience, position: input.position, moment: input.moment, starts_at_seconds: starts, question: input.audience === 'family' ? input.question : null });
    return 'Clip added';
  }),
  remove_clip: act(z.object({ id }), async ({ db }, input) => { await db.removeClip(input.id); return 'Clip removed'; }),
  set_mind: act(z.object({ player: id, skill: oneOf(mindSkills), practice: perhaps(500) }), async ({ db }, input) => { await db.setMindSkill(input.player, input.skill, input.practice ?? mindSkill[input.skill].practice); return 'Skill set'; }),
  end_mind: act(z.object({ id }), async ({ db }, input) => { await db.endMindSkill(input.id); return 'Finished'; }),
  add_exam: act(z.object({ player: id, what: said(120), from: dayAsked, to: dayAsked }), async ({ db }, input) => {
    if (input.to < input.from) throw refuse('The last day needs to be on or after the first.');
    await db.saveExam(input.player, input.what, input.from, input.to);
    return 'Exams added';
  }),
  remove_exam: act(z.object({ id }), async ({ db }, input) => { await db.removeExam(input.id); return 'Removed'; }),
  add_school_note: act(z.object({ player: id, going: oneOf(['well', 'some_help', 'needs_help']), attendance: perhapsAmount.pipe(z.number().int().max(100).nullable()), note: perhaps(1000) }), async ({ db, today }, input) => {
    await db.addSchoolNote({ player_id: input.player, noted_on: today, going: input.going, attendance: input.attendance, note: input.note });
    return 'School note saved';
  }),
  add_workshop: act(z.object({ title: said(160), ledBy: perhaps(120), day: dayAsked, players: ids }), async ({ db, academy }, input) => { await db.saveWorkshop(academy.id, input.day, input.title, input.ledBy ?? '', input.players); return 'Workshop saved'; }),
} satisfies Record<string, Act>;
