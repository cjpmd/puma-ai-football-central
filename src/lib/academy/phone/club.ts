import { z } from 'zod/v4';
import { formatPlayerName } from '@/utils/nameUtils';
import { nextSeason, planLabel, type SeasonPlan } from '../care';
import type { Aftercare, AftercareCall } from '../db/care';
import type { StaffMember } from '../db/growing';
import { coachLogKinds, coachLogLabel, milestoneKinds, milestoneLabel, type CoachLogKind, type MilestoneKind } from '../growing';
import { academySwitches, addDays, adviceLabel, dayText, levelLabel, prospectAges, roleLabel, ROLES_TO_GIVE, seasonOf, SQUAD_ROLES, stageLabel, trialChecks, type Advice, type Level, type Stage } from '../rules';
import { standardRows, standardsCsv, stateText } from '../standards';
import { act, count, dayAsked, id, ids, inSquad, nameIn, oneOf, people, perhaps, perhapsAmount, perhapsDay, refuse, said, ticked, type Act, type Phone } from './kit';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, words, type Screen, type ScreenName, type Section } from './screen';

type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;

// Next season, and players who have left ------------------------------------
const leaverRows = (found: { people: Aftercare[]; calls: AftercareCall[] }, today: string): Section => section('Players who have left', found.people.map((person) => {
  const next = found.calls.find((call) => call.aftercare_id === person.id && !call.done_on);
  return row(person.id, person.player_name, {
    lines: [`${person.owner_name} keeps in touch`, person.next_place && `Now at ${person.next_place}`],
    tags: [next ? tag(next.due_on <= today ? `Due ${dayText(next.due_on)}` : `Next ${dayText(next.due_on, true)}`, next.due_on <= today ? 'bad' : 'plain') : tag('All done', 'good')], buttons: [go('Open', 'leaver', person.id)],
  });
}), { empty: 'Nobody yet.', note: 'Someone keeps in touch for three years: after two weeks, three months, six months, then once a year.' });

async function season(phone: Phone): Promise<Screen> {
  const { academy, db, today } = phone;
  const next = nextSeason(today);
  const { squad, squads } = inSquad(phone, await phone.players());
  const [rows, left] = await Promise.all([db.loadPathway(squad.map((player) => player.id), next), db.loadAftercare(academy.id)]);
  const decided = new Map(rows.map((entry) => [entry.player_id, entry]));
  const open = squad.filter((player) => (decided.get(player.id)?.plan ?? 'deciding') === 'deciding').length;
  return screen(`Season ${next}`, [
    section(null, squad.map((player) => {
      const entry = decided.get(player.id);
      const plan = (entry?.plan ?? 'deciding') as SeasonPlan;
      const late = !entry?.told_on && !!entry?.tell_by && entry.tell_by < today;
      const supported = left.people.some((person) => person.player_id === player.id);
      return row(player.id, player.shown, {
        lines: [player.teamName, entry?.next_step, entry?.told_on ? `Told ${dayText(entry.told_on)}` : entry?.tell_by && `${late ? 'Should have been told' : 'Tell the family'} by ${dayText(entry.tell_by)}`],
        tags: [tag(planLabel[plan], plan === 'deciding' ? 'plain' : plan === 'leave' ? 'warn' : 'good'), late && tag('Overdue', 'bad')],
        buttons: [form(entry ? 'Change' : 'Decide', 'save_pathway', `${player.shown}, ${next}`, [
          pick('plan', 'Plan', from(planLabel), { value: plan }), maybe('long', 'step', 'What they need before then', { max: 500, value: entry?.next_step ?? '' }), maybe('date', 'tellBy', 'Tell the family by', { value: entry?.tell_by ?? '' }),
          maybe('date', 'toldOn', 'Told on', { value: entry?.told_on ?? '', when: { key: 'plan', is: ['stay', 'move_up', 'leave'] } }),
          ...(supported ? [] : [
            maybe('text', 'contact', 'Support after leaving: who to contact', { max: 120, when: { key: 'plan', is: ['leave'] }, hint: 'Needed once the family has been told. Agree these details with them.' }),
            maybe('text', 'details', 'Their phone or email', { max: 200, when: { key: 'plan', is: ['leave'] } }), maybe('text', 'owner', 'Who at the club keeps in touch', { max: 120, when: { key: 'plan', is: ['leave'] } }),
          ]),
        ], { fixed: { player: player.id }, note: 'Only you and the academy administrator see this. Tell the family in person, never through the app.' })],
      });
    }), { empty: 'No players are in your squads yet.' }),
    leaverRows(left, today),
  ], { detail: open === 0 ? 'Every player has a decision.' : `${open} of ${count(squad.length, 'player', 'players')} still to decide`, squads });
}

async function leaver(phone: Phone, personId: string | null): Promise<Screen> {
  const { academy, db, today } = phone;
  const found = await db.loadAftercare(academy.id);
  const person = found.people.find((entry) => entry.id === personId);
  if (!person) throw refuse('This support has ended.');
  const calls = found.calls.filter((call) => call.aftercare_id === person.id);
  const next = calls.find((call) => !call.done_on);
  return screen(person.player_name, [
    section('Next catch-up', next ? [row(next.id, dayText(next.due_on, true), { tags: [next.due_on <= today && tag('Due now', 'bad')], buttons: [form('Record a catch-up', 'record_call', 'Record a catch-up', [
      ask('date', 'on', 'When you spoke', { value: today }), maybe('long', 'note', "How they're doing", { max: 1000, hint: "Keep it short. If you're worried about them, report a concern instead." }),
    ], { fixed: { id: next.id }, tone: 'main' })] })] : [], { empty: 'All done.' }),
    section('Before', calls.filter((call) => call.done_on).map((call) => row(call.id, dayText(call.done_on, true), { lines: [call.done_by_name, call.note] })), { empty: 'No catch-ups yet.' }),
    section('Details', [row('details', person.contact_name, { lines: [person.contact_details, `${person.owner_name} keeps in touch`, person.next_place && `Now at ${person.next_place}`] })], {
      buttons: [
        form('Change the details', 'change_leaver', person.player_name, [
          ask('text', 'contact', 'Who to contact', { max: 120, value: person.contact_name }), ask('text', 'details', 'Phone or email', { max: 200, value: person.contact_details }), ask('text', 'owner', 'Who keeps in touch', { max: 120, value: person.owner_name }), maybe('text', 'place', 'Where they went next', { max: 200, value: person.next_place ?? '' }),
        ], { fixed: { id: person.id } }),
        press('End support early', 'end_leaver', { id: person.id }, { confirm: 'End support and delete this record? This cannot be undone.', tone: 'danger' }),
      ],
    }),
  ], { detail: `Left ${dayText(person.left_on, true)}. Support runs until ${dayText(person.ends_on, true)}.` });
}

// First-team steps ----------------------------------------------------------
const lasting = ['loan', 'dual_registration', 'contract'];
async function steps(phone: Phone): Promise<Screen> {
  const { db, today } = phone;
  const { squad, squads } = inSquad(phone, await phone.players());
  const rows = await db.loadMilestones(squad.map((player) => player.id));
  const nameOf = nameIn(squad);
  const now = seasonOf(today);
  const label = (kind: string) => milestoneLabel[kind as MilestoneKind];
  const counts = milestoneKinds.map((kind) => ({ kind, players: new Set(rows.filter((entry) => entry.kind === kind && entry.happened_on >= now.from).map((entry) => entry.player_id)).size })).filter((entry) => entry.players);
  const away = rows.filter((entry) => (entry.kind === 'loan' || entry.kind === 'dual_registration') && entry.happened_on <= today && (!entry.ends_on || entry.ends_on >= today));
  return screen('First-team steps', [
    away.length > 0 && section('With another club now', away.map((entry) => row(`away-${entry.id}`, nameOf(entry.player_id), { lines: [words(label(entry.kind), entry.detail)], tags: [tag(entry.ends_on ? `Until ${dayText(entry.ends_on, true)}` : 'No end date')] }))),
    counts.length > 0 && section(`Players this season, ${now.label}`, counts.map((entry) => row(entry.kind, label(entry.kind), { lines: [count(entry.players, 'player', 'players')] }))),
    section('Every step', rows.map((entry) => row(entry.id, nameOf(entry.player_id), {
      lines: [label(entry.kind), words(dayText(entry.happened_on, true), entry.detail)], buttons: [press('Remove', 'remove_step', { id: entry.id }, { confirm: "Remove this step? It leaves the player's passport too.", tone: 'danger' })],
    })), { empty: 'None yet. A first session with the squad above is a good place to start.' }),
  ], {
    detail: 'Training up, loans, first-team days and debuts, in one place.', squads,
    buttons: [squad.length > 0 && form('Add a step', 'add_step', 'Add a step', [
      pick('player', 'Player', people(squad)), pick('kind', 'What happened', from(milestoneLabel, milestoneKinds), { value: 'trained_up' }), ask('date', 'day', 'Day', { value: today }), maybe('date', 'until', 'Until', { when: { key: 'kind', is: lasting } }), maybe('text', 'detail', 'Club or details', { max: 200 }),
    ], { note: "The family sees it, and it goes in the player's passport.", submit: 'Add it', tone: 'main' })],
  });
}

// Recruitment ---------------------------------------------------------------
const under = (age: string) => age.replace('U', 'Under ');
async function recruitment(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const { prospects, reports, matches } = await db.loadProspects(academy.id);
  const shown = (stages: Stage[]) => prospects.filter((entry) => stages.includes(entry.stage as Stage)).map((entry) => {
    const played = matches.filter((match) => match.prospect_id === entry.id).length;
    const limited = entry.age_group !== 'U11';
    return row(entry.id, entry.name, {
      lines: [words(under(entry.age_group), entry.position, entry.current_club), count(reports.filter((report) => report.prospect_id === entry.id).length, 'report', 'reports'), entry.decision_on && `Decide by ${dayText(entry.decision_on)}`],
      tags: [entry.stage === 'trial' ? tag(`Trial, ${played}${limited ? ` of ${academy.trial_match_limit}` : ''} matches`, limited && played >= academy.trial_match_limit - 1 ? 'warn' : 'plain') : tag(stageLabel[entry.stage as Stage])], buttons: [go('Open', 'prospect', entry.id)],
    });
  });
  const known = prospects.filter((entry) => entry.birth_date);
  const quarters = ['January to March', 'April to June', 'July to September', 'October to December'].map((label, at) => ({ label, players: known.filter((entry) => Math.floor((Number(entry.birth_date!.slice(5, 7)) - 1) / 3) === at).length }));
  return screen('Recruitment', [
    section(null, shown(['trial', 'watching', 'seen', 'signed']), { empty: 'Nobody here yet.' }),
    prospects.some((entry) => entry.stage === 'not_now') && section('Not now', shown(['not_now'])),
    access.head && section('Are we missing late birthdays?', known.length < 8 ? [] : quarters.map((quarter) => row(quarter.label, quarter.label, { lines: [count(quarter.players, 'player', 'players')], bar: { share: quarter.players / Math.max(1, ...quarters.map((entry) => entry.players)), mark: null } })), {
      empty: `This needs dates of birth for at least eight players. You have ${known.length}.`, note: known.length < 8 ? null : `${quarters[0]!.players + quarters[1]!.players} of the ${known.length} were born in the first half of the year.`,
    }),
  ], {
    detail: access.head ? 'Clubs may not approach a player registered with another academy.' : 'You see the players you added or reported on.',
    buttons: [form('Add a player', 'add_prospect', 'Add a player to follow', [
      ask('text', 'name', 'Name', { max: 120 }), pick('age', 'Age group', prospectAges.map((value) => ({ value, label: under(value) }))), maybe('date', 'birth', 'Date of birth, if known'), maybe('text', 'position', 'Position', { max: 80 }), maybe('text', 'club', 'Current club', { max: 120 }),
    ], { note: 'Kept for 12 months, then deleted unless they sign or you keep them longer.', submit: 'Add player', tone: 'main' })],
  });
}

async function prospect(phone: Phone, prospectId: string | null): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const all = await db.loadProspects(academy.id);
  const found = all.prospects.find((entry) => entry.id === prospectId);
  if (!found) throw refuse("You can't open this player, or they have been deleted.");
  const reports = all.reports.filter((report) => report.prospect_id === found.id);
  const matches = all.matches.filter((match) => match.prospect_id === found.id);
  const ready = trialChecks.every((check) => found[check.key]);
  const noLimit = found.age_group === 'U11';
  const left = noLimit || matches.length < academy.trial_match_limit;
  const head = access.head;
  return screen(found.name, [
    head && section('Next step', [row('stage', stageLabel[found.stage as Stage], { lines: [found.next_step, found.decision_on && `Decide by ${dayText(found.decision_on)}`] })], {
      buttons: [form('Change', 'change_prospect', found.name, [
        pick('stage', 'Stage', from(stageLabel).filter((entry) => entry.value !== 'trial' || ready || found.stage === 'trial'), { value: found.stage, hint: ready ? null : 'A trial can start once all four checks are done.' }), maybe('text', 'step', 'Next step', { max: 300, value: found.next_step ?? '' }), maybe('date', 'decision', 'Decide by', { value: found.decision_on ?? '' }),
      ], { fixed: { id: found.id } })],
    }),
    head && section('Before a trial', trialChecks.map((check) => row(check.key, check.label, {
      tags: [found[check.key] ? tag(`Done ${dayText(found[check.key])}`, 'good') : tag('To do', 'warn')],
      buttons: [found.stage !== 'trial' && press(found[check.key] ? 'Undo' : 'Mark as done', 'prospect_check', { id: found.id, check: check.key, ...(found[check.key] ? {} : { done: 'yes' }) })],
    }))),
    head && found.stage === 'trial' && section(`Trial matches: ${matches.length}${noLimit ? '' : ` of ${academy.trial_match_limit}`}`, matches.map((match) => row(match.id, dayText(match.played_on), { lines: [match.opponent && `v ${match.opponent}`] })), {
      empty: 'None yet.', note: left ? null : 'Every trial match is used. Decide before they play again.', buttons: [left && form("Add today's match", 'add_trial_match', 'Trial match', [maybe('text', 'opponent', 'Opponent', { max: 120 })], { fixed: { id: found.id } })],
    }),
    section('Reports', reports.map((report) => row(report.id, report.body, { lines: [`${report.author_name}, ${dayText(report.seen_on)}`], tags: [tag(adviceLabel[report.advice as Advice])] })), {
      empty: 'None yet.', buttons: [form('Add a report', 'add_report', `Report on ${found.name}`, [ask('long', 'body', 'What did you see?', { max: 4000 }), ask('date', 'seen', 'Seen on', { value: today }), pick('advice', 'Advice', from(adviceLabel), { value: 'watch_again' })], { fixed: { id: found.id }, tone: 'main' })],
    }),
    head && section('Keeping this record', [], { empty: found.stage === 'signed' ? 'Signed players are kept.' : `Deleted on ${dayText(found.delete_after, true)}.`, buttons: [
      found.stage !== 'signed' && press('Keep for a year from today', 'keep_prospect', { id: found.id }), press('Delete this player', 'remove_prospect', { id: found.id }, { confirm: `Delete ${found.name} and every report for good?`, tone: 'danger' }),
    ] }),
  ], { detail: words(under(found.age_group), found.position, found.current_club) });
}

// Wellbeing -----------------------------------------------------------------
async function wellbeing(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const sees = academy.checkins_enabled && (access.coach || access.physio || access.officer);
  const [checkins, players, concerns, left] = await Promise.all([sees ? db.loadCheckins(academy.id) : [], sees ? phone.players() : [], academy.concerns_enabled && access.officer ? db.loadConcerns(academy.id) : null, access.officer ? db.loadAftercare(academy.id) : null]);
  const nameOf = nameIn(players);
  const recent = [...new Map(checkins.filter((entry) => entry.sleep !== null && entry.day >= addDays(today, -1)).reverse().map((entry) => [entry.player_id, entry])).values()];
  const lowest = (entry: (typeof recent)[number]) => Math.min(entry.sleep ?? 5, entry.energy ?? 5, entry.body ?? 5, entry.mood ?? 5);
  return screen('Wellbeing', [
    sees && section('Would like a word with you', checkins.filter((entry) => entry.talk_to && !entry.seen_at).map((entry) => row(entry.id, nameOf(entry.player_id), { lines: [`Asked on ${dayText(entry.day)}`], buttons: [press("I'll speak to them", 'saw_checkin', { id: entry.id }, { tone: 'main' })] })), { empty: 'Nobody has asked.' }),
    sees && access.physio && section('How players say they are', recent.sort((a, b) => lowest(a) - lowest(b)).map((entry) => row(entry.id, nameOf(entry.player_id), {
      lines: [`Sleep ${entry.sleep}, energy ${entry.energy}, body ${entry.body}, mood ${entry.mood}, each out of 5`], tags: [lowest(entry) <= 2 && tag('Low today', 'warn')],
    })), { empty: 'No check-ins since yesterday.', note: "Answers run from 1, the hardest, to 5. They start a conversation. They don't predict injury and shouldn't decide who is picked." }),
    concerns && section('Concerns', concerns.concerns.map((entry) => row(entry.id, `Concern ${entry.number}`, {
      lines: [`Reported ${dayText(entry.reported_at, true)}`, entry.received_by_name && `First opened by ${entry.received_by_name}`, entry.comet_reference && `COMET reference ${entry.comet_reference}`],
      tags: [entry.recorded_at ? tag('In COMET', 'good') : entry.received_at ? tag('Not in COMET yet', 'warn') : tag('New', 'bad')],
      buttons: [press('Read it', 'open_concern', { id: entry.id }, { confirm: 'Opening a concern is recorded with your name and the time.' }), !entry.recorded_at && !!entry.received_at && form('Mark as recorded in COMET', 'concern_recorded', `Concern ${entry.number}`, [ask('text', 'reference', 'COMET reference', { max: 80 })], { fixed: { id: entry.id }, note: 'Keep the case notes in COMET. This only marks the concern as recorded there.', submit: 'Mark as recorded' })],
    })), { empty: 'None have been reported.' }),
    concerns && section('Who has opened them', concerns.openings.map((entry, at) => row(`o${at}`, `Concern ${entry.number}`, { lines: [entry.opened_by_name, `${dayText(entry.opened_at, true)}, ${new Date(entry.opened_at).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' })}`] })), { empty: 'Nobody yet.' }),
    academy.concerns_enabled
      ? section('Report a concern', [], { empty: "Worried about a child or something you saw? Only this academy's wellbeing officers can read what you send.", buttons: [go('Report a concern', 'concern', academy.id, 'main')] })
      : section("Concerns aren't taken here yet", [], { empty: "Speak to the academy's wellbeing officer directly. If a child is in immediate danger, call 999.", buttons: [access.head && go('Set this up in Settings', 'settings')] }),
    left && leaverRows(left, today),
  ]);
}

// Coaches -------------------------------------------------------------------
async function coachWork(phone: Phone) {
  const now = seasonOf(phone.today);
  const [staff, work] = await Promise.all([phone.db.loadStaff(phone.academy.id), phone.db.loadCoachWork(phone.academy.id, now)]);
  return { now, staff, ...work };
}
function coachSections(phone: Phone, person: StaffMember, work: Awaited<ReturnType<typeof coachWork>>): Section[] {
  const { today, userId } = phone;
  const mine = person.user_id === userId;
  const plan = work.plans.find((entry) => entry.user_id === person.user_id);
  const log = work.log.filter((entry) => entry.user_id === person.user_id);
  const hours = log.reduce((sum, entry) => sum + Number(entry.hours ?? 0), 0);
  const kinds = coachLogKinds.filter((kind) => kind !== 'observed');
  return [
    section(`${mine ? 'Your plan' : 'Plan'}, ${work.now.label}`, plan ? [row('plan', plan.working_on, { lines: [plan.support && `Support: ${plan.support}`, plan.review_on && `Talk again ${dayText(plan.review_on)}`, `Last changed by ${plan.updated_by_name}, ${dayText(plan.updated_at)}`] })] : [], {
      empty: 'No plan yet.', buttons: [form(plan ? 'Change the plan' : 'Write a plan', 'save_coach_plan', `${mine ? 'Your' : `${person.person_name}'s`} plan, ${work.now.label}`, [
        ask('long', 'working', 'Working on', { max: 2000, value: plan?.working_on ?? '', hint: 'Two or three things at most' }), maybe('long', 'support', 'Support needed', { max: 1000, value: plan?.support ?? '' }), maybe('date', 'review', 'Talk about it again on', { value: plan?.review_on ?? '' }),
      ], { fixed: { person: person.user_id }, note: 'Between the coach and the head of academy.' })],
    }),
    section(`This season${hours ? `, ${hours} ${hours === 1 ? 'hour' : 'hours'}` : ''}`, log.map((entry) => row(entry.id, entry.title, {
      lines: [words(coachLogLabel[entry.kind as CoachLogKind], dayText(entry.on_day), entry.hours && `${entry.hours} h`, entry.kind === 'observed' && `by ${entry.added_by_name}`), entry.learned],
      buttons: [entry.added_by === userId && press('Remove', 'remove_coach_log', { id: entry.id }, { confirm: `Remove "${entry.title}"?`, tone: 'danger' })],
    })), { empty: 'Nothing logged.', buttons: [form(mine ? 'Add to your log' : 'Write up an observation', 'add_coach_log', mine ? 'Add to your log' : `Observing ${person.person_name}`, [
      ...(mine ? [pick('kind', 'What was it?', from(coachLogLabel, kinds), { value: 'reflection' })] : []), ask('text', 'title', mine ? 'Title' : 'Which session?', { max: 160 }), ask('date', 'day', 'Day', { value: today }), maybe('number', 'hours', 'Hours'), maybe('long', 'learned', mine ? 'What did you learn?' : 'What you saw, and what to try next', { max: 2000 }),
    ], { fixed: { person: person.user_id, ...(mine ? {} : { kind: 'observed' }) }, note: mine ? 'You and the head of academy can read this.' : `${person.person_name} can read this. Write what you saw and agree what to try next.`, tone: 'main', submit: 'Add' })] }),
  ];
}
async function coaches(phone: Phone): Promise<Screen> {
  const { access, userId } = phone;
  const work = await coachWork(phone);
  const others = access.leads ? work.staff.filter((person) => person.coaches && person.user_id !== userId) : [];
  const myself = work.staff.find((person) => person.user_id === userId);
  return screen('Coaches', [
    access.leads && section('Every coach', others.map((person) => {
      const seen = work.log.filter((entry) => entry.user_id === person.user_id && entry.kind === 'observed');
      return row(person.user_id, person.person_name, {
        lines: [person.roles.map((role) => roleLabel[role] ?? role).join(', '), seen.length ? `Observed ${dayText(seen[0]!.on_day)}` : 'Not observed this season'],
        tags: [work.plans.some((entry) => entry.user_id === person.user_id) ? tag('Has a plan', 'good') : tag('No plan yet', 'warn')], buttons: [go('Open', 'coach', person.user_id)],
      });
    }), { empty: 'No coaches yet. Add them in Settings.' }),
    ...(myself && access.onStaff ? coachSections(phone, myself, work) : []),
  ], { detail: access.leads ? 'What each coach is working on, and how you help. Only the coach and academy leaders see it.' : 'What you are working on. Only you and the academy leaders see it.' });
}
async function coach(phone: Phone, personId: string | null): Promise<Screen> {
  const work = await coachWork(phone);
  const person = work.staff.find((entry) => entry.user_id === personId);
  if (!person || !phone.access.leads) throw new Error('not_allowed');
  return screen(person.person_name, coachSections(phone, person, work), { detail: person.roles.map((role) => roleLabel[role] ?? role).join(', ') });
}

// Standards -----------------------------------------------------------------
async function readStandards(phone: Phone) {
  const { academy, db, today } = phone;
  const [found, players] = await Promise.all([db.loadStandards(academy), phone.players()]);
  const everyone = players.map((player) => player.id);
  const [reviews, growth] = await Promise.all([db.loadReviews(everyone), academy.growth_enabled ? db.loadGrowth(academy.id) : []]);
  return standardRows({ academy, ...found, ids: everyone, reviews, growth, today });
}
async function standards(phone: Phone): Promise<Screen> {
  const { academy } = phone;
  if (academy.framework !== 'cas' || !academy.level) {
    return screen('Standards', [section(null, [], { empty: academy.framework === 'cas' ? "Choose the academy's Club Academy Scotland level to see its standards." : 'The EPPP standards have not been added yet.', buttons: [go('Go to Settings', 'settings')] })]);
  }
  const rows = await readStandards(phone);
  const needing = rows.filter((entry) => entry.state === 'action' || entry.state === 'none').length;
  return screen(needing === 0 ? 'Every standard has evidence' : `${needing} of ${rows.length} standards need attention`, [
    section(null, rows.map(({ standard, written, counted, state }) => row(standard.id, `${standard.code} ${standard.title}`, {
      lines: [counted?.text, written?.summary, !counted && !written && 'Nothing recorded', words(written?.owner_name, written?.current_until && `good until ${dayText(written.current_until, true)}`)], tags: [tag(stateText[state].label, stateText[state].tone)],
      buttons: [form(written ? 'Change' : 'Add evidence', 'save_evidence', standard.title, [
        ask('long', 'summary', 'Evidence', { max: 1000, value: written?.summary ?? '', hint: 'What shows this is met, and where the document is kept' }), maybe('text', 'owner', 'Who looks after it', { max: 120, value: written?.owner_name ?? '' }), maybe('date', 'until', 'Good until', { value: written?.current_until ?? '' }),
      ], { fixed: { id: standard.id } })],
    })), { empty: 'No standards are listed for this level and season yet.', note: `Written in our own words from the Scottish FA's ${academy.standards_season} minimum criteria, and not every criterion is here. Check the published document before a submission.` }),
  ], { detail: `${levelLabel[academy.level as Level]}, ${academy.standards_season} criteria`, buttons: [rows.length > 0 && press('Send the evidence as a table', 'share_standards', {})] });
}

// Settings ------------------------------------------------------------------
async function settings(phone: Phone): Promise<Screen> {
  const { academy, db } = phone;
  const { people: staff, squadIds, teams } = await db.loadSettings(academy);
  const signed = academy.dpia_signed_on !== null && !!academy.dpia_signed_by;
  const squads = teams.filter((team) => squadIds.includes(team.id));
  return screen('Settings', [
    section('Academy', [row('academy', academy.name, { lines: [academy.level ? levelLabel[academy.level as Level] : 'No Club Academy Scotland level chosen'] })], { buttons: [form('Change', 'change_academy', 'Academy', [
      ask('text', 'name', 'Name', { max: 120, value: academy.name }), pick('level', 'Club Academy Scotland level', [{ value: '', label: 'Not chosen' }, ...from(levelLabel)], { value: academy.level ?? '', needed: false, hint: 'Sets which standards are shown' }),
    ])] }),
    section('Data protection', [
      row('signed', signed ? 'Assessment signed' : 'No signed assessment yet', { lines: [signed && `By ${academy.dpia_signed_by}, ${dayText(academy.dpia_signed_on, true)}`], tags: [signed ? tag('Recorded', 'good') : tag('Needed first', 'warn')], buttons: [form(signed ? 'Change' : 'Record assessment', 'record_assessment', 'Data protection assessment', [
        ask('text', 'by', 'Signed by', { max: 120, value: academy.dpia_signed_by ?? '' }), ask('date', 'on', 'On', { value: academy.dpia_signed_on ?? phone.today }),
      ])] }),
      ...academySwitches.map(({ key, label, detail }) => row(key, label, { lines: [detail], tags: [academy[key] ? tag('On', 'good') : tag('Off')], buttons: [
        (signed || academy[key]) && press(academy[key] ? 'Switch off' : 'Switch on', 'switch_feature', { key, ...(academy[key] ? {} : { on: 'yes' }) }, { confirm: academy[key] ? `Switch off ${label.toLowerCase()}?` : `Does the signed assessment cover ${label.toLowerCase()}?` }),
      ] })),
    ], { note: 'These hold sensitive information about children. The club needs a signed data protection impact assessment that covers each one before it is switched on.' }),
    section('Squads', teams.map((team) => {
      const inside = squadIds.includes(team.id);
      return row(team.id, team.name, { lines: [team.age_group], tags: [inside && tag('In the academy', 'good')], buttons: [press(inside ? 'Take out' : 'Add', 'set_squad', { team: team.id, ...(inside ? {} : { on: 'yes' }) }, inside ? { confirm: `Take ${team.name} out of the academy? Academy staff will no longer reach its players.`, tone: 'danger' } : {})] });
    }), { empty: 'The club has no teams yet.', note: 'Academy staff reach players only through the squads chosen here.' }),
    section('People', staff.map((person) => row(person.membership_id, person.person_name, {
      lines: [person.person_email, words(roleLabel[person.role] ?? person.role, (person.team_ids as string[] | null)?.length ? teams.filter((team) => person.team_ids.includes(team.id)).map((team) => team.name).join(', ') : 'every squad', (person.ends_on as string | null) && `until ${dayText(person.ends_on, true)}`)],
      buttons: [press('Remove', 'remove_person', { id: person.membership_id }, { confirm: `Remove ${person.person_name} as ${(roleLabel[person.role] ?? person.role).toLowerCase()}?`, tone: 'danger' })],
    })), { empty: 'Nobody yet.', buttons: [form('Add someone', 'add_person', 'Add someone', [
      ask('email', 'email', 'Email', { max: 200, hint: 'They need an Origin Sports account first' }), pick('role', 'Role', from(roleLabel, ROLES_TO_GIVE)),
      ...(squads.length > 1 ? [maybe('people', 'teams', 'Squads', { options: squads.map((team) => ({ value: team.id, label: team.name })), hint: 'Leave all unticked for every squad.', when: { key: 'role', is: SQUAD_ROLES } })] : []),
    ], { submit: 'Add person', tone: 'main' })] }),
  ]);
}

export const clubScreens: Screens = { season, leaver, steps, recruitment, prospect, wellbeing, coaches, coach, standards, settings };

const checkKeys = trialChecks.map((check) => check.key) as [(typeof trialChecks)[number]['key'], ...(typeof trialChecks)[number]['key'][]];
const switchKeys = academySwitches.map((entry) => entry.key) as [(typeof academySwitches)[number]['key'], ...(typeof academySwitches)[number]['key'][]];
const choices = <T extends string>(labels: Record<T, string>) => Object.keys(labels) as [T, ...T[]];
export const clubActs = {
  save_pathway: act(z.object({ player: id, plan: oneOf(choices(planLabel)), step: perhaps(500), tellBy: perhapsDay, toldOn: perhapsDay, contact: perhaps(120), details: perhaps(200), owner: perhaps(120) }), async ({ academy, db, today }, input) => {
    const next = nextSeason(today);
    const told = input.plan === 'deciding' ? null : input.toldOn;
    const [rows, left] = await Promise.all([db.loadPathway([input.player], next), db.loadAftercare(academy.id)]);
    const support = input.plan === 'leave' && !!told && !left.people.some((person) => person.player_id === input.player);
    if (support) {
      if (!input.contact || !input.details || !input.owner) throw refuse('Add who to contact, how, and who at the club keeps in touch. Support starts the day a player is told they are leaving.');
      // Support first: a player should never be recorded as told they are leaving with nobody looking after them.
      await db.startAftercare(input.player, told, input.contact, input.details, input.owner);
    }
    await db.savePathway(input.player, next, rows.length === 0, { plan: input.plan, next_step: input.step, tell_by: input.tellBy, told_on: told });
    return support ? 'Saved, and support has started' : 'Saved';
  }),
  record_call: act(z.object({ id, on: dayAsked, note: perhaps(1000) }), async (phone, input) => { await phone.db.recordCall(input.id, input.on, input.note ?? '', await phone.myName()); return 'Catch-up recorded'; }),
  change_leaver: act(z.object({ id, contact: said(120), details: said(200), owner: said(120), place: perhaps(200) }), async ({ db }, input) => { await db.changeAftercare(input.id, { contact_name: input.contact, contact_details: input.details, owner_name: input.owner, next_place: input.place }); return 'Details saved'; }),
  end_leaver: act(z.object({ id }), async ({ access, db }, input) => { await db.endAftercare(input.id); return { message: 'Support ended and the record deleted', go: { screen: access.leads ? 'season' as const : 'wellbeing' as const, id: '' } }; }),
  add_step: act(z.object({ player: id, kind: oneOf(milestoneKinds), day: dayAsked, until: perhapsDay, detail: perhaps(200) }), async ({ db }, input) => {
    const until = lasting.includes(input.kind) ? input.until : null;
    if (until && until < input.day) throw refuse('It needs to end on or after the day it starts.');
    await db.addMilestone({ player_id: input.player, kind: input.kind, happened_on: input.day, ends_on: until, detail: input.detail });
    return 'Step added';
  }),
  remove_step: act(z.object({ id }), async ({ db }, input) => { await db.removeMilestone(input.id); return 'Removed'; }),
  add_prospect: act(z.object({ name: said(120), age: oneOf(prospectAges as [string, ...string[]]), birth: perhapsDay, position: perhaps(80), club: perhaps(120) }), async ({ academy, db }, input) => {
    await db.addProspect({ academy_id: academy.id, name: input.name, age_group: input.age, birth_date: input.birth, position: input.position, current_club: input.club });
    return 'Player added';
  }),
  change_prospect: act(z.object({ id, stage: oneOf(choices(stageLabel)), step: perhaps(300), decision: perhapsDay }), async ({ db }, input) => { await db.changeProspect(input.id, { stage: input.stage, next_step: input.step, decision_on: input.decision }); return 'Saved'; }),
  prospect_check: act(z.object({ id, check: oneOf(checkKeys), done: ticked }), async ({ db, today }, input) => { await db.changeProspect(input.id, { [input.check]: input.done ? today : null }); return 'Check saved'; }),
  add_trial_match: act(z.object({ id, opponent: perhaps(120) }), async ({ db, today }, input) => { await db.addTrialMatch(input.id, today, input.opponent); return 'Match added'; }),
  add_report: act(z.object({ id, body: said(4000), seen: dayAsked, advice: oneOf(choices(adviceLabel)) }), async ({ db }, input) => { await db.addReport({ prospect_id: input.id, seen_on: input.seen, body: input.body, advice: input.advice }); return 'Report saved'; }),
  keep_prospect: act(z.object({ id }), async ({ db, today }, input) => { await db.changeProspect(input.id, { delete_after: addDays(today, 365) }); return 'Kept for another year'; }),
  remove_prospect: act(z.object({ id }), async ({ db }, input) => { await db.removeProspect(input.id); return { message: 'Player deleted', go: { screen: 'recruitment' as const, id: '' } }; }),
  saw_checkin: act(z.object({ id }), async ({ db }, input) => { await db.sawCheckin(input.id); return 'They can see that you know'; }),
  open_concern: act(z.object({ id }), async (phone, input) => {
    // Opening is recorded, so this only ever runs on a press.
    const found = await phone.db.openConcern(input.id);
    return { message: 'Your opening of this has been recorded', show: { title: 'Concern', lines: [`About ${found.player_name ? formatPlayerName(found.player_name) : found.about ?? 'somebody not named'}`, `Reported by ${found.reporter_name}, ${dayText(found.reported_at, true)}`], body: found.body } };
  }),
  concern_recorded: act(z.object({ id, reference: said(80) }), async ({ db }, input) => { await db.markRecorded(input.id, input.reference); return 'Marked as recorded in COMET'; }),
  save_coach_plan: act(z.object({ person: id, working: said(2000), support: perhaps(1000), review: perhapsDay }), async ({ academy, db, today }, input) => {
    await db.saveCoachPlan(academy.id, input.person, seasonOf(today).label, { workingOn: input.working, support: input.support ?? '', reviewOn: input.review ?? '' });
    return 'Plan saved';
  }),
  add_coach_log: act(z.object({ person: id, kind: oneOf(coachLogKinds), title: said(160), day: dayAsked, hours: perhapsAmount.pipe(z.number().max(100).nullable()), learned: perhaps(2000) }), async ({ academy, db }, input) => {
    await db.addCoachLog({ academy_id: academy.id, user_id: input.person, on_day: input.day, kind: input.kind, title: input.title, hours: input.hours || null, learned: input.learned });
    return 'Added';
  }),
  remove_coach_log: act(z.object({ id }), async ({ db }, input) => { await db.removeCoachLog(input.id); return 'Removed'; }),
  save_evidence: act(z.object({ id, summary: said(1000), owner: perhaps(120), until: perhapsDay }), async (phone, input) => {
    await phone.db.saveEvidence({ academy_id: phone.academy.id, standard_id: input.id, summary: input.summary, owner_name: input.owner, current_until: input.until }, await phone.myName());
    return 'Evidence saved';
  }),
  share_standards: act(z.object({}), async (phone) => {
    if (!phone.access.head) throw new Error('not_allowed');
    return { message: 'Ready to send', table: { title: `Academy standards ${phone.today}`, csv: standardsCsv(await readStandards(phone)) } };
  }),
  change_academy: act(z.object({ name: said(120), level: z.string().default('') }), async ({ academy, db }, input) => { await db.changeAcademy(academy.id, { name: input.name, level: input.level in levelLabel ? input.level : null }); return 'Saved'; }),
  record_assessment: act(z.object({ by: said(120), on: dayAsked }), async ({ academy, db }, input) => { await db.changeAcademy(academy.id, { dpia_signed_by: input.by, dpia_signed_on: input.on }); return 'Assessment recorded'; }),
  switch_feature: act(z.object({ key: oneOf(switchKeys), on: ticked }), async ({ academy, db }, input) => {
    await db.changeAcademy(academy.id, { [input.key]: input.on });
    return `${academySwitches.find((entry) => entry.key === input.key)!.label} switched ${input.on ? 'on' : 'off'}`;
  }),
  set_squad: act(z.object({ team: id, on: ticked }), async ({ academy, db }, input) => { await db.setSquad(academy.id, input.team, input.on); return input.on ? 'Squad added' : 'Squad removed'; }),
  add_person: act(z.object({ email: z.string().trim().pipe(z.email()), role: oneOf(ROLES_TO_GIVE as [string, ...string[]]), teams: ids }), async ({ academy, db }, input) => {
    if ((await db.addPerson(academy.id, input.email, input.role, SQUAD_ROLES.includes(input.role) ? input.teams : [])) === 'no_account') throw new Error('no_account');
    return 'Person added';
  }),
  remove_person: act(z.object({ id }), async ({ db }, input) => { await db.removePerson(input.id); return 'Role removed'; }),
} satisfies Record<string, Act>;
