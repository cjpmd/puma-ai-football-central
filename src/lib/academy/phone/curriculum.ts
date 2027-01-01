import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database } from '@/integrations/supabase/types';
import { QUALIFICATIONS_NOTE, qualificationLines } from '@/lib/qualifications';
import { duties, inOrder, staffNote, worksWith } from '../staff';
import { checkLines, checksDue, checksNote, checksSummary, checkTone, type CheckLine } from '../checks';
import { coverageOf, differenceIn, differenceText, listFor, newTitles, viewAnswerLabel, viewAnswers, type TrainingSession, type ViewAnswer } from '../curriculum';
import { curriculumDb, type CurriculumTopic, type StaffCheckRow } from '../db/curriculum';
import { addDays, cornerLabel, CORNERS, dayText, roleLabel, seasonOf, type Corner } from '../rules';
import { underText } from '../scouting';
import { AGE_GROUPS } from '../squads';
import { act, count, id, oneOf, perhaps, perhapsDay, refuse, said, type Act, type Phone } from './kit';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, visit, words, type Row, type Screen, type ScreenName, type Section } from './screen';

type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;
const cornerOf = (topic: { corner: string }) => cornerLabel[topic.corner as Corner];

// Curriculum ----------------------------------------------------------------
/** One training session, what it covers, and the form to say so. A session today may not have happened yet. */
function sessionRow(session: TrainingSession, topics: CurriculumTopic[], listed: CurriculumTopic[], today: string, withDetail = false): Row {
  const when = session.day > today ? 'ahead' : session.day === today ? 'today' : 'past';
  const chosen = topics.filter((topic) => session.topics.includes(topic.id));
  const options = [...listed, ...chosen.filter((topic) => !listed.includes(topic))];
  const none = { ahead: ['Nothing planned yet', 'Plan it'], today: ['Nothing chosen yet', 'Choose'], past: ['Not filled in', 'Fill it in'] }[when] as [string, string];
  const asked = { ahead: 'What will it cover?', today: "What is today's session covering?", past: 'What did it cover?' }[when];
  return row(session.id, words(when === 'today' ? 'Today' : dayText(session.day), session.startTime), {
    lines: chosen.length === 0 ? [none[0]] : withDetail ? chosen.map((topic) => (topic.detail ? `${topic.title}: ${topic.detail}` : topic.title)) : [chosen.map((topic) => topic.title).join(', ')],
    buttons: [options.length > 0 && form(chosen.length ? 'Change' : none[1], 'session_topics', asked, options.map((topic) => maybe('tick', `t:${topic.id}`, `${cornerOf(topic)}: ${topic.title}`, { value: session.topics.includes(topic.id) ? 'yes' : '' })), {
      fixed: { event: session.id }, note: when === 'past' ? 'Tick what players really worked on. Two or three is plenty.' : 'Two or three is plenty. Change it afterwards if the session went another way.',
    })],
  });
}
/** Today's sessions, or the next one, then the last one if nobody has said what it covered. */
export function sessionsToShow(sessions: TrainingSession[], today: string): TrainingSession[] {
  const inOrder = [...sessions].sort((one, two) => one.day.localeCompare(two.day) || (one.startTime ?? '').localeCompare(two.startTime ?? ''));
  const now = inOrder.filter((session) => session.day === today);
  const next = inOrder.find((session) => session.day > today);
  const last = inOrder.filter((session) => session.day < today).at(-1);
  return [...(now.length ? now : next ? [next] : []), ...(last && last.topics.length === 0 ? [last] : [])];
}
/** For a squad's own coaches, above the players on Before training. Null for anyone else, and for an age group with no list. */
export async function trainingSection(supabase: SupabaseClient<Database>, academyId: string, teamId: string, today: string): Promise<Section | null> {
  const db = curriculumDb(supabase);
  try {
    const squad = (await db.loadCoachedSquads(academyId)).find((entry) => entry.id === teamId);
    if (!squad) return null;
    const [topics, sessions] = await Promise.all([db.loadCurriculum(academyId), db.loadTraining(academyId, addDays(today, -14), addDays(today, 14))]);
    const listed = listFor(topics, squad.age);
    const shown = sessionsToShow(sessions.filter((session) => session.teamId === teamId), today);
    if (listed.length === 0 && shown.every((session) => session.topics.length === 0)) return null;
    return section("What you're working on", shown.map((session) => sessionRow(session, topics, listed, today, true)), { empty: 'No training in the calendar for the next two weeks.' });
  } catch (error) {
    // Whose training is changed matters more, so the rest of the page still opens.
    console.error('[academy] session topics not loaded', error);
    return section("What you're working on", [], { empty: "This couldn't be loaded. Open the page again to retry." });
  }
}
async function curriculum(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const since = seasonOf(today).from < addDays(today, -28) ? seasonOf(today).from : addDays(today, -28);
  const [topics, squads, everySession] = await Promise.all([db.loadCurriculum(academy.id), db.loadCoachedSquads(academy.id), db.loadTraining(academy.id, since, addDays(today, 14))]);
  const squad = squads.find((entry) => entry.id === phone.squad) ?? squads[0];
  const listed = listFor(topics, squad?.age ?? null);
  const sessions = everySession.filter((session) => session.teamId === squad?.id);
  const covered = coverageOf(listed, sessions, today);
  const never = covered.filter((entry) => entry.state === 'never').length;
  const recent = sessions.filter((session) => session.day >= addDays(today, -28)).sort((one, two) => two.day.localeCompare(one.day));
  const lists = AGE_GROUPS.map((age) => ({ age, listed: listFor(topics, age) }));
  return screen('Curriculum', [
    squad && section(`${squad.name} this season`, covered.map(({ topic, sessions: times, last, state }) => row(topic.id, topic.title, {
      lines: [cornerOf(topic), last && `${count(times, 'session', 'sessions')}, last on ${dayText(last)}`], tags: [state === 'never' ? tag('Not yet', 'warn') : state === 'a_while' && tag('Over six weeks ago')],
    })), {
      empty: squad.age ? `Nothing is listed for ${underText(squad.age)}s yet.${access.head ? ' Write it under each age group below.' : ' The head of academy writes the list.'}` : "This squad has no age group, so we can't tell which list it uses. Add one in Teams.",
      note: listed.length ? (never ? `${never} of ${listed.length} not worked on yet.` : 'Everything has been worked on at least once.') : null,
    }),
    squad && section('Training sessions', recent.map((session) => sessionRow(session, topics, listed, today)), { empty: 'No training in the calendar for the last four weeks or the next two.' }),
    !squad && section(null, [], { empty: 'No squads yet.' }),
    access.head && section("Each age group's list", lists.filter((entry) => entry.listed.length).map((entry) => row(entry.age, underText(entry.age), { lines: [count(entry.listed.length, 'thing to learn', 'things to learn')], buttons: [go('Open', 'agelist', ageId(entry.age))] })), {
      empty: 'Nothing yet. A dozen things for a season is plenty.', buttons: [addForm(squad?.age ?? 'U11')],
    }),
  ], { detail: 'What each age group is learning, and what your sessions have covered.', squads: squads.length > 1 ? { squads: squads.map((entry) => ({ value: entry.id, label: entry.name })), squad: squad!.id } : { squads: [], squad: '' } });
}
/** The app opens a thing by an id, so an age group is given one that can't be anything else's. */
const ageId = (age: string) => `00000000-0000-4000-8000-${age.slice(1).padStart(12, '0')}`;
const addForm = (age: string) => form('Add to a list', 'add_topics', 'Add to a list', [
  pick('age', 'Age group', AGE_GROUPS.map((value) => ({ value, label: underText(value) })), { value: AGE_GROUPS.includes(age) ? age : 'U11' }), pick('corner', 'Part of the game', from(cornerLabel, CORNERS), { value: 'technical' }),
  ask('long', 'lines', 'One on each line', { max: 8000, hint: 'For example: turning away from pressure' }),
], { note: 'What you want this age group to be learning. Write it the way a coach would say it.', submit: 'Add' });
const topicRow = (topic: CurriculumTopic): Row => row(topic.id, topic.title, {
  lines: [cornerOf(topic), topic.detail],
  buttons: [
    form('Change', 'change_topic', 'Change this', [
      ask('text', 'title', 'What they are learning', { max: 160, value: topic.title }), pick('corner', 'Part of the game', from(cornerLabel, CORNERS), { value: topic.corner }), maybe('long', 'detail', 'What good looks like', { max: 600, value: topic.detail ?? '' }),
    ], { fixed: { id: topic.id } }),
    press('Take it off the list', 'remove_topic', { id: topic.id }, { confirm: 'Take this off the list? Sessions and goals that already use it keep it.', tone: 'danger' }),
  ],
});
async function agelist(phone: Phone, asked: string | null): Promise<Screen> {
  const age = AGE_GROUPS.find((value) => ageId(value) === asked);
  if (!age || !phone.access.head) throw new Error('not_allowed');
  const listed = listFor(await phone.db.loadCurriculum(phone.academy.id), age);
  return screen(`${underText(age)}s`, [section(null, listed.map(topicRow), { empty: 'Nothing yet. A dozen things for a season is plenty.' })], { detail: 'What this age group is learning.', buttons: [addForm(age)] });
}

// Staff checks --------------------------------------------------------------
const lineRow = (line: CheckLine): Row => row(line.key, line.label, { lines: [(line.state === 'ok' || line.state === 'not_asked') && line.text], tags: [line.state !== 'ok' && line.state !== 'not_asked' && tag(line.text, checkTone[line.state])] });
async function checks(phone: Phone): Promise<Screen> {
  const { academy, access, db, today, userId } = phone;
  const rows = await db.loadStaffChecks(academy.id);
  if (!access.leads) {
    const mine = rows.find((entry) => entry.user_id === userId);
    return screen('Staff checks', [section('Yours', mine ? checkLines(mine, academy.book, today).map(lineRow) : [], { empty: 'Nothing recorded for you.', note: 'Something wrong or out of date? Ask the head of academy or the administrator, who record these.' })], { detail: 'Only you and the academy leaders see them.' });
  }
  const people = rows.map((entry) => ({ entry, lines: checkLines(entry, academy.book, today) })).sort((one, two) => checksDue(two.lines).length - checksDue(one.lines).length);
  const needing = people.filter(({ lines }) => checksDue(lines).length > 0).length;
  const check = academy.book.background_check;
  const record = (entry: StaffCheckRow) => form('Record', 'save_checks', entry.person_name, [
    maybe('date', 'background_on', `${check.charAt(0).toUpperCase()}${check.slice(1)} confirmed`, { value: entry.background_on ?? '', hint: 'The day you confirmed it. Never what it said.' }), maybe('date', 'background_again_on', 'Check it again on', { value: entry.background_again_on ?? '', hint: 'If your club renews it.' }),
    maybe('date', 'references_on', 'References taken up', { value: entry.references_on ?? '' }), maybe('date', 'wellbeing_on', 'Child wellbeing training done', { value: entry.wellbeing_on ?? '' }), maybe('date', 'policy_on', 'Wellbeing policy signed', { value: entry.policy_on ?? '' }),
    maybe('date', 'first_aid_until', 'First aid runs out', { value: entry.first_aid_until ?? '' }), maybe('text', 'licence', 'Coaching licence', { max: 120, value: entry.licence ?? '', hint: 'For example: UEFA C' }), maybe('date', 'licence_until', 'Licence runs out', { value: entry.licence_until ?? '' }),
  ], { fixed: { user: entry.user_id }, note: "Leave a day empty if it hasn't been done." });
  return screen('Staff checks', [section('Everyone who works here', people.map(({ entry, lines }) => {
    const summary = checksSummary(lines);
    return row(entry.user_id, entry.person_name, {
      lines: [entry.roles.map((role) => roleLabel[role] ?? role).join(', '), ...checksDue(lines).map((line) => `${line.label}. ${line.text}`), entry.user_id === userId && 'Someone else who leads the academy records yours'],
      tags: [tag(summary.text, summary.tone)], buttons: [entry.user_id !== userId && record(entry)],
    });
  }), { empty: 'Nobody yet. Add them in Settings.', note: `${checksNote(academy.book)} Scouts' checks are in Recruitment.` })], { detail: needing === 0 ? 'Everyone is up to date.' : `${needing} of ${people.length} staff have something to sort out.` });
}

// Staff ----------------------------------------------------------------------
async function staff(phone: Phone): Promise<Screen> {
  const { academy, access, db, squad, today } = phone;
  const [people, added, checked, squads] = await Promise.all([db.loadStaffList(academy.id), db.loadQualifications(academy.id), access.leads ? db.loadStaffChecks(academy.id) : [], db.loadTeams(academy.id)]);
  const team = squads.some((entry) => entry.id === squad) ? squad : '';
  const shown = inOrder(people).filter((person) => !team || worksWith(person, team));
  return screen('Staff', [section(null, shown.map((person) => {
    const checks = checked.find((entry) => entry.user_id === person.id);
    const summary = checks && checksSummary(checkLines(checks, academy.book, today));
    return row(person.id, person.name, {
      lines: [...duties(person).map((duty) => words(duty.what, duty.where)), person.phone, person.email, checks?.licence && `Licence: ${checks.licence}`, ...qualificationLines(added.get(person.id) ?? [], today).map((line) => [line.title, line.when].filter(Boolean).join('. '))],
      buttons: [person.phone && visit('Call', `tel:${person.phone.replace(/[^\d+]/g, '')}`), person.email && visit('Email', `mailto:${person.email}`)],
      tags: [summary && tag(`Checks: ${summary.text.toLowerCase()}`, summary.tone)],
    });
  }), { empty: team ? 'Nobody works with this squad yet.' : 'Nobody yet.', note: `${staffNote(access.head)} Qualifications: ${QUALIFICATIONS_NOTE.charAt(0).toLowerCase()}${QUALIFICATIONS_NOTE.slice(1)}` })], {
    detail: count(people.length, 'person works here', 'people work here'),
    squads: squads.length > 1 ? { squads: [{ value: '', label: 'Every squad' }, ...squads.map((entry) => ({ value: entry.id, label: entry.name }))], squad: team } : { squads: [], squad: '' },
    buttons: [access.head && go('Add or remove people', 'settings')],
  });
}

// Two coaches' views ----------------------------------------------------------
export async function viewsSection(phone: Phone, reviewId: string, name: string, signed: boolean): Promise<Section | null> {
  // A coach who is this child's family takes no part, and the rest of the review still opens for them.
  const found = await phone.db.loadCoachViews(reviewId).catch((error: unknown) => { if (error && typeof error === 'object' && 'code' in error && error.code === '42501') return null; throw error; });
  if (!found || (signed && found.views.length === 0)) return null;
  const { given, others, views } = found;
  const mine = views.find((view) => view.mine);
  return section("Coaches' separate views", [
    ...(views.length > 1 ? CORNERS.map((corner) => {
      const difference = differenceIn(corner, views);
      return row(corner, cornerLabel[corner], { lines: views.map((view) => `${view.mine ? 'You' : view.author}: ${viewAnswerLabel[view.answers[corner]]}`), tags: [difference && tag(differenceText[difference], difference === 'far' ? 'warn' : 'plain')] });
    }) : []),
    ...views.map((view, at) => row(`view-${at}`, view.mine ? 'You' : view.author, { lines: [views.length === 1 && CORNERS.map((corner) => `${cornerLabel[corner]}: ${viewAnswerLabel[view.answers[corner]].toLowerCase()}`).join('. '), view.seen, dayText(view.at)] })),
  ], {
    note: [
      "Each coach answers before seeing anyone else's, then you talk about where you differ. Families never see this.",
      !given && others > 0 && !signed && `${others === 1 ? 'Another coach has given their view.' : `${others} other coaches have given their views.`} You can read ${others === 1 ? 'it' : 'them'} once you have given yours.`,
      given && others === 0 && !signed && `Nobody else has given a view yet. Ask another coach who works with ${name}.`,
    ].filter(Boolean).join(' '),
    buttons: [!signed && !(given && others > 0) && form(given ? 'Change your view' : 'Give your view', 'give_view', `Your view of ${name}`, [
      ...CORNERS.map((corner) => pick(corner, cornerLabel[corner], from(viewAnswerLabel, viewAnswers), { value: mine?.answers[corner] ?? '' })),
      ask('long', 'seen', 'What have you seen that tells you?', { max: 2000, value: mine?.seen ?? '', hint: 'Name a session or a match. Keep health and school details out.' }),
    ], { fixed: { id: reviewId }, note: "Answer from what you have seen yourself. You read other coaches' views once you save. You can change yours until someone else gives theirs." })],
  });
}

export const curriculumScreens: Screens = { curriculum, agelist, checks, staff };
const answer = oneOf<readonly [ViewAnswer, ...ViewAnswer[]]>(viewAnswers);
export const curriculumActs = {
  add_topics: act(z.object({ age: z.string().refine((value) => AGE_GROUPS.includes(value)), corner: oneOf(CORNERS), lines: said(8000) }), async ({ academy, db }, input) => {
    const titles = newTitles(input.lines, listFor(await db.loadCurriculum(academy.id), input.age));
    if (titles.length === 0) throw refuse("Everything there is already on this age group's list.");
    if (titles.length > 100 || titles.some((title) => title.length > 160)) throw refuse('Keep each line to 160 characters, and add no more than 100 at once.');
    await db.addTopics(academy.id, input.age, titles.map((title) => ({ corner: input.corner, title, detail: null })));
    return titles.length === 1 ? 'Added' : `${titles.length} added`;
  }),
  change_topic: act(z.object({ id, title: said(160), corner: oneOf(CORNERS), detail: perhaps(600) }), async ({ db }, input) => { await db.changeTopic(input.id, { title: input.title, corner: input.corner, detail: input.detail }); return 'Saved'; }),
  remove_topic: act(z.object({ id }), async ({ db }, input) => { await db.changeTopic(input.id, { archived_at: new Date().toISOString() }); return 'Taken off the list'; }),
  session_topics: act(z.object({ event: id }).catchall(z.string()), async ({ db }, { event, ...ticks }) => {
    const topics = z.array(id).parse(Object.entries(ticks).filter(([key, value]) => key.startsWith('t:') && value === 'yes').map(([key]) => key.slice(2)));
    await db.setSessionTopics(event, topics);
    return 'Session saved';
  }),
  save_checks: act(z.object({ user: id, background_on: perhapsDay, background_again_on: perhapsDay, references_on: perhapsDay, wellbeing_on: perhapsDay, policy_on: perhapsDay, first_aid_until: perhapsDay, licence: perhaps(120), licence_until: perhapsDay }), async ({ academy, db }, { user, ...input }) => {
    await db.saveStaffChecks(academy.id, user, input);
    return 'Checks saved';
  }),
  give_view: act(z.object({ id, technical: answer, tactical: answer, physical: answer, psychological: answer, social: answer, seen: said(2000) }), async ({ db }, { id: review, seen, ...answers }) => { await db.giveView(review, answers, seen); return 'Your view is saved'; }),
} satisfies Record<string, Act>;
