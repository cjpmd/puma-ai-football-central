import { z } from 'zod/v4';
import { listFor, type TrainingSession } from '../curriculum';
import type { Taken } from '../db/weeks';
import { addDays, cornerLabel, dayText, seasonOf, type Corner } from '../rules';
import { DEFAULT_NAME_DISPLAY, formatPlayerName, squadNames } from '@/utils/nameUtils';
import { audiences, audienceWords, injuryText, reachedText, reportCsv, reportLines, startsTicked, stillToHear, weekOf, weeksFrom, weeksOf, whyLabel, whys, type Reached, type Register, type Why } from '../weeks';
import { act, count, dayAsked, id, ids, oneOf, perhaps, refuse, said, ticked, type Act, type Phone } from './kit';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, visit, words, type Row, type Screen, type ScreenName } from './screen';

/** Registers, what each week is for, notices and the report on the phone. Bringing in a squad needs a spreadsheet, so it stays on the website. */
type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;

// Training --------------------------------------------------------------------
/** The register of one session. Reasons come after the names, and only for those left unticked. */
function registerForm(register: Register, label: string) {
  const shown = squadNames(register.players, DEFAULT_NAME_DISPLAY);
  const options = register.players.map((player) => ({ value: player.id, label: words(shown.get(player.id) ?? formatPlayerName(player.name), player.reply === 'not_going' && "said they couldn't make it") }));
  return form(label, 'save_register', `Who came, ${dayText(register.day)}`, [
    maybe('people', 'came', 'Who came', { options, value: register.players.filter(startsTicked).map((player) => player.id).join(',') }),
    ask('number', 'minutes', 'Minutes', { value: String(register.minutes) }),
    ...(register.staff.length ? [maybe('people', 'staff', 'Staff who were there', { options: register.staff.map((person) => ({ value: person.id, label: person.name })), value: register.staff.filter((person) => person.came).map((person) => person.id).join(',') })] : []),
  ], { fixed: { event: register.event }, tone: register.takenBy ? 'plain' : 'main', note: "Everyone is ticked except those who said they couldn't make it. You can add reasons afterwards." });
}
function sessionRow(session: TrainingSession, register: Register | null, taken: Taken | undefined, today: string): Row {
  const away = register?.takenBy ? register.players.filter((player) => player.came === false) : [];
  return row(session.id, words(session.day === today ? 'Today' : dayText(session.day), session.startTime), {
    lines: [taken ? `${taken.came} of ${taken.listed} came, ${taken.minutes} minutes` : session.day > today ? session.title : 'No register yet'],
    buttons: [
      register && registerForm(register, taken ? 'Change the register' : 'Take the register'),
      register && away.length > 0 && form('Reasons', 'save_reasons', "Why they weren't there", away.map((player) => maybe('choice', `w:${player.id}`, formatPlayerName(player.name), { options: [{ value: '', label: 'Not said' }, ...from(whyLabel)], value: player.why ?? '' })), {
        fixed: { event: session.id }, note: 'Keep illness and injury out of it. Those go to the physio.',
      }),
    ],
  });
}
async function training(phone: Phone): Promise<Screen> {
  const { academy, db, today } = phone;
  const first = addDays(weekOf(today), -14);
  const last = addDays(weekOf(today), 27);
  const [topics, squads, sessions, plans, registers] = await Promise.all([db.loadCurriculum(academy.id), db.loadCoachedSquads(academy.id), db.loadTraining(academy.id, first, last), db.loadWeeks(academy.id, first, last), db.loadRegisters(academy.id, first, last)]);
  const squad = squads.find((entry) => entry.id === phone.squad) ?? squads[0];
  if (!squad) return screen('Training', [section(null, [], { empty: 'No squads yet.' })]);
  const mine = sessions.filter((session) => session.teamId === squad.id);
  const taken = new Map(registers.map((entry) => [entry.eventId, entry]));
  // Each form carries its squad's names, so only sessions that have begun are read.
  const open = new Map((await Promise.all(mine.filter((session) => session.day <= today).map((session) => db.loadRegister(session.id)))).map((register) => [register.event, register]));
  const weeks = weeksOf(weeksFrom(first, 6), plans.filter((plan) => plan.teamId === squad.id), mine, today);
  const listed = listFor(topics, squad.age);
  const titleOf = (topic: string) => topics.find((entry) => entry.id === topic)?.title ?? 'Something no longer listed';
  const missing = mine.filter((session) => session.day < today && !taken.has(session.id)).length;
  // This week first, then what is coming, then the last two with the latest first.
  const inOrder = [...weeks.filter((week) => week.weekOn >= weekOf(today)), ...weeks.filter((week) => week.weekOn < weekOf(today)).reverse()];
  return screen('Training', inOrder.map((week) => {
    const over = addDays(week.weekOn, 6) < today;
    const options = [...listed, ...topics.filter((topic) => week.planned.some((entry) => entry.id === topic.id) && !listed.includes(topic))];
    const planned = !!week.focus || week.planned.length > 0;
    return section(week.weekOn === weekOf(today) ? 'This week' : `Week of ${dayText(week.weekOn)}`, [
      row(week.weekOn, week.focus ?? (week.planned.length ? 'Working on' : over ? 'Nothing was planned' : 'Nothing planned yet'), {
        lines: [week.extra.length > 0 && `Also worked on: ${week.extra.map(titleOf).join(', ')}`],
        tags: week.planned.map((entry) => tag(entry.done ? `${titleOf(entry.id)}: worked on` : titleOf(entry.id), entry.done ? 'good' : over ? 'warn' : 'plain')),
        buttons: [form(planned ? 'Change the plan' : 'Plan it', 'save_week', `Week of ${dayText(week.weekOn)}`, [
          maybe('text', 'focus', 'Focus', { max: 200, value: week.focus ?? '', hint: 'For example: playing out from the back' }),
          ...options.map((topic) => maybe('tick', `t:${topic.id}`, `${cornerLabel[topic.corner as Corner]}: ${topic.title}`, { value: week.planned.some((entry) => entry.id === topic.id) ? 'yes' : '' })),
        ], { fixed: { team: squad.id, week: week.weekOn }, note: 'Two or three things is plenty.' })],
      }),
      ...week.sessions.map((session) => sessionRow(session, open.get(session.id) ?? null, taken.get(session.id), today)),
    ]);
  }), {
    detail: missing ? `${count(missing, 'session needs', 'sessions need')} a register.` : 'What each week is for, what you got to, and who came.',
    squads: squads.length > 1 ? { squads: squads.map((entry) => ({ value: entry.id, label: entry.name })), squad: squad.id } : { squads: [], squad: '' },
  });
}

// Notices -----------------------------------------------------------------
async function notices(phone: Phone): Promise<Screen> {
  const { academy, access, db } = phone;
  const [sent, squads] = await Promise.all([db.loadSentNotices(academy.id), db.loadCoachedSquads(academy.id)]);
  const everyone = { value: 'all', label: 'The whole academy' };
  return screen('Notices', [section(null, sent.map((notice) => row(notice.id, notice.title, {
    lines: [dayText(notice.sentAt), words(audienceWords[notice.audience], notice.squads.length ? notice.squads.join(', ') : 'whole academy'), reachedText(notice)], tags: [notice.takenDown && tag('Taken down')], buttons: [go('Open', 'notice', notice.id)],
  })), { empty: 'Nothing sent yet.' })], {
    detail: 'News and documents for families and staff, and who has read them.',
    buttons: [(squads.length > 0 || access.leads) && form('Write a notice', 'send_notice', 'Write a notice', [
      ...(access.leads ? [pick('audience', "Who it's for", from(audienceWords), { value: 'families' })] : []),
      pick('squad', 'Squad', [...(access.leads ? [everyone] : []), ...squads.map((squad) => ({ value: squad.id, label: squad.name }))], { value: access.leads ? 'all' : (squads[0]?.id ?? '') }),
      ask('text', 'title', 'Title', { max: 120 }), ask('long', 'body', 'Notice', { max: 4000, hint: "Everyone it goes to can read it, so don't name a child or say anything about their health." }),
      maybe('link', 'link', 'Link to a document, if there is one', { max: 500, hint: 'It has to start with https://' }), maybe('tick', 'agree', 'Ask each person to say they agree'),
    ], { submit: 'Send', tone: 'main', note: "It goes to a whole squad, never to one child, and shows on people's Home page. No alert is sent to phones yet, so ring anyone who needs to know today." })],
  });
}
const people = (rows: Reached[]) => rows.map((entry) => row(entry.key, entry.squad ? formatPlayerName(entry.name) : entry.name, { lines: [entry.squad] }));
async function notice(phone: Phone, noticeId: string | null): Promise<Screen> {
  const found = (await phone.db.loadSentNotices(phone.academy.id)).find((entry) => entry.id === noticeId);
  if (!found) throw new Error('not_allowed');
  const { waiting, unlinked } = stillToHear(await phone.db.loadReached(found.id), found.agree);
  return screen(found.title, [
    section(null, [row('words', found.from, { lines: found.body.split(/\n+/), buttons: [found.link && visit('Open the document', found.link), !found.takenDown && press('Take it down', 'take_down_notice', { id: found.id }, { confirm: 'Take this down for everyone?', tone: 'danger' })] })]),
    section(found.agree ? 'Still to agree' : 'Still to read it', people(waiting), { empty: 'Nobody.' }),
    unlinked.length > 0 && section('Tell another way', people(unlinked), { note: 'Nobody in these families is on Origin yet.' }),
  ], { detail: words(dayText(found.sentAt, true), reachedText(found)) });
}

// The report ------------------------------------------------------------------
async function report(phone: Phone): Promise<Screen> {
  const found = await phone.db.loadReport(phone.academy.id, seasonOf(phone.today).from, phone.today);
  return screen('Report', [
    ...found.squads.map((squad) => section(squad.name, [row(squad.id, squad.name, { lines: reportLines(squad, found).map(([label, value]) => `${label}: ${value}`) })])),
    section('Injuries', [row('injuries', 'The whole academy', { lines: [injuryText(found)] })]),
  ], { detail: `${dayText(found.from, true)} to ${dayText(found.to, true)}`, buttons: [press('Share as a table', 'share_report', {}, { tone: 'main' })] });
}

export const weekScreens: Screens = { training, notices, notice, report };
const startsWith = (answers: Record<string, string>, mark: string) => Object.entries(answers).filter(([key]) => key.startsWith(mark)).map(([key, value]) => [key.slice(mark.length), value] as const);
export const weekActs = {
  save_register: act(z.object({ event: id, came: ids, staff: ids, minutes: z.string().trim().transform(Number).pipe(z.number().int().min(1).max(300)) }), async ({ db }, input) => {
    // A reason already given stays with anyone still marked as away.
    const before = await db.loadRegister(input.event);
    const why = Object.fromEntries(before.players.flatMap((player) => (player.why && !input.came.includes(player.id) ? [[player.id, player.why]] : []))) as Record<string, Why>;
    await db.saveRegister(input.event, input.minutes, input.came, why, input.staff);
    return 'Register saved';
  }),
  save_reasons: act(z.object({ event: id }).catchall(z.string()), async ({ db }, { event, ...answers }) => {
    const before = await db.loadRegister(event);
    if (!before.takenBy) throw refuse('Take the register first.');
    const why = z.record(id, z.enum(whys)).parse(Object.fromEntries(startsWith(answers, 'w:').filter(([, value]) => value)));
    await db.saveRegister(event, before.minutes, before.players.filter((player) => player.came).map((player) => player.id), why, before.staff.filter((person) => person.came).map((person) => person.id));
    return 'Reasons saved';
  }),
  save_week: act(z.object({ team: id, week: dayAsked, focus: z.string().trim().max(200).default('') }).catchall(z.string()), async ({ db }, { team, week, focus, ...ticks }) => {
    const topics = z.array(id).parse(startsWith(ticks, 't:').filter(([, value]) => value === 'yes').map(([key]) => key));
    if (topics.length > 12) throw refuse('Twelve at most for one week.');
    await db.saveWeek(team, week, focus, topics);
    return 'Week saved';
  }),
  send_notice: act(z.object({ audience: oneOf(audiences).default('families'), squad: z.union([z.literal('all'), id]), title: said(120), body: said(4000), link: perhaps(500), agree: ticked }), async ({ academy, db }, { squad, ...input }) => {
    if (input.link && !/^https:\/\/\S+$/.test(input.link)) throw refuse('A link has to start with https://');
    await db.sendNotice(academy.id, { ...input, squads: squad === 'all' ? [] : [squad] });
    return 'Notice sent';
  }),
  take_down_notice: act(z.object({ id }), async ({ db }, input) => { await db.takeDownNotice(input.id); return 'Taken down'; }),
  share_report: act(z.object({}), async ({ academy, db, today }) => ({ message: 'Ready to share', table: { title: `Academy report ${today}`, csv: reportCsv(await db.loadReport(academy.id, seasonOf(today).from, today)) } })),
} satisfies Record<string, Act>;
