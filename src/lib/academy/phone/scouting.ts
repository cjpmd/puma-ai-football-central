import { z } from 'zod/v4';
import type { Prospect, ScoutReport } from '../db/core';
import type { Visit } from '../db/scouting';
import { addDays, adviceLabel, dayText, stageLabel, type Advice, type Stage } from '../rules';
import {
  agesFor, balanceOf, BALANCE_NEEDS, behaviours, behaviourText, checksFor, clubLetter, compareReports, feedbackLetter, foundLabel, hostLetter, isEarly, lateHalf, letterLabel, matchLimit, mayContact, momentText, needsAgreement, needsSchool, nextFor, noChecks, noticeRule, notReadyText, parentsLetter, registeredLabel, schoolLetter, scoutChecks, scoutMissing,
  seenHowLabel, seenLabel, sessionLabel, sizeLabel, talentChoices, talentText, tellFamilyBy, trialBlocks, trialEnd, trialLastDay, ukMoment, underText, visitLabel, visitManners, visitState, type Rulebook, type SeenHow, type VisitKind,
} from '../scouting';
import { act, amount, count, dayAsked, id, ids, oneOf, perhaps, perhapsAmount, perhapsDay, perhapsOneOf, perhapsTime, refuse, said, ticked, type Phone } from './kit';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, words, type Field, type Row, type Screen, type ScreenName } from './screen';

type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;
const ageOptions = (book: Rulebook, early: boolean): Field['options'] => agesFor(book, early).map((value) => ({ value, label: underText(value) }));
/** The kinds of club whose agreement comes first. */
const agreers = (book: Rulebook): string[] => Object.keys(registeredLabel).filter((kind) => needsAgreement(kind, book));
const notChosen = { value: '', label: 'Not known yet' };

/** A scout reads this before anything else when they may not scout. */
async function ownChecks(phone: Phone): Promise<string[]> {
  if (phone.access.head) return [];
  const mine = (await phone.db.loadScouts(phone.academy.id))[0];
  return mine?.cleared ? [] : scoutMissing(mine ?? noChecks, phone.today, phone.academy.book);
}

// Players ------------------------------------------------------------------
function playerRow(phone: Phone, entry: Prospect, reports: ScoutReport[], played: number): Row {
  const { academy, access, today } = phone;
  const next = nextFor(entry, reports, today, academy.book);
  const limit = matchLimit(academy, academy.book, entry.age_group);
  const tellBy = tellFamilyBy(entry);
  return row(entry.id, entry.name, {
    lines: [words(underText(entry.age_group), entry.position, entry.current_club), access.head ? next.text : count(reports.length, 'report from you', 'reports from you'), entry.decision_on && `Decide by ${dayText(entry.decision_on)}`],
    tags: [
      entry.stage === 'trial' ? tag(`Trial, ${played}${limit === null ? '' : ` of ${limit}`} matches`, limit !== null && played >= limit - 1 ? 'warn' : 'plain') : tag(stageLabel[entry.stage as Stage]),
      access.head && tellBy !== null && tellBy <= addDays(today, 7) && tag(`Tell the family by ${dayText(tellBy)}`, tellBy < today ? 'bad' : 'warn'),
    ],
    buttons: [go('Open', 'prospect', entry.id)],
  });
}
async function recruitment(phone: Phone): Promise<Screen> {
  const { academy, access, db } = phone;
  const { book } = academy;
  const [{ prospects, reports, matches }, missing] = await Promise.all([db.loadProspects(academy.id), ownChecks(phone)]);
  const early = academy.early_years_enabled;
  const shown = (wanted: (entry: Prospect) => boolean) =>
    prospects.filter(wanted).map((entry) => playerRow(phone, entry, reports.filter((report) => report.prospect_id === entry.id), matches.filter((match) => match.prospect_id === entry.id && match.kind === 'match').length));
  const active = (entry: Prospect) => entry.stage !== 'not_now' && !isEarly(entry.age_group, book);
  return screen('Recruitment', [
    missing.length > 0 && section("You can't scout yet", [], { empty: `Still needed: ${missing.join(', ')}. Speak to the head of academy.` }),
    section(null, [
      row('visits', 'Visits', { lines: ['Who is watching which match, and whether the host knows'], buttons: [go('Open', 'visits')] }),
      row('needs', 'Squad needs', { lines: ['What each age group is looking for'], buttons: [go('Open', 'needs')] }),
      ...(access.head ? [
        row('early', 'Early years', { lines: ['Open sessions, before anyone can register'], buttons: [go('Open', 'early')] }),
        row('scouts', 'Scouts', { lines: ['Checks, courses and ID cards'], buttons: [go('Open', 'scouts')] }),
        row('balance', 'Who are we missing?', { lines: ['Birth months, and how players are found'], buttons: [go('Open', 'balance')] }),
      ] : []),
    ]),
    section('Players', shown(active), { empty: 'Nobody here yet.' }),
    prospects.some((entry) => entry.stage === 'not_now') && section('Not now', shown((entry) => entry.stage === 'not_now')),
  ], {
    detail: access.head ? (book.academy_consent ? "Never contact another academy's player without its written consent." : 'Never contact a player registered with another academy.') : "You see the players you added, reported on or were sent to watch. You don't see other scouts' reports.",
    buttons: [missing.length === 0 && form('Add a player', 'add_prospect', 'Add a player to follow', [
      ask('text', 'name', 'Name', { max: 120 }), pick('age', 'Age group', ageOptions(book, early)), maybe('date', 'birth', 'Date of birth, if you already know it', { hint: "Never ask a child or parent for it." }), maybe('text', 'position', 'Position', { max: 80 }), maybe('text', 'club', 'Current club', { max: 120 }),
      pick('registered', 'Registered with', [notChosen, ...from(registeredLabel)], { needed: false }), pick('found', 'How you found them', from(foundLabel), { value: 'match' }),
      ...(early ? [
        maybe('date', 'parents', 'Day a parent agreed', { when: { key: 'age', is: agesFor(book, true).filter((age) => isEarly(age, book)) }, hint: "Needed before a young child's name is kept." }),
        maybe('date', 'agreedOn', 'Day their club agreed', { when: { key: 'registered', is: agreers(book) }, hint: "Needed before a parent is asked." }),
        maybe('text', 'agreedBy', 'Who agreed at their club', { max: 120, when: { key: 'registered', is: agreers(book) } }),
      ] : []),
    ], { note: 'Kept for 12 months, then deleted unless they sign or you keep them longer. The family must be told within a month.', submit: 'Add player', tone: 'main' })],
  });
}

const reportFields = (age: string, today: string, book: Rulebook): Field[] => [
  ask('date', 'seen', 'Seen on', { value: today }), pick('how', 'How you saw them', from(seenHowLabel), { value: 'match' }),
  ...(isEarly(age, book) ? [ask('long', 'body', 'What did they enjoy? What did they try?', { max: 4000 })] : [
    maybe('number', 'minutes', 'Minutes watched'), maybe('text', 'played', 'Position they played', { max: 80 }), pick('size', 'Size beside the others', [{ value: '', label: "Can't say" }, ...from(sizeLabel)], { needed: false, hint: 'Bigger players often look better for a while. Smaller ones often catch up.' }),
    ...behaviours.map((key) => pick(key, behaviourText(age)[key], [{ value: '', label: "Didn't see" }, ...from(seenLabel)], { needed: false })),
    ask('long', 'body', 'What did you see?', { max: 4000, hint: 'What happened, not what they might become.' }),
  ]),
  pick('advice', 'What next?', from(adviceLabel).filter((entry) => !isEarly(age, book) || entry.value !== 'trial'), { value: 'watch_again' }),
];

async function prospect(phone: Phone, prospectId: string | null): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const [all, missing] = await Promise.all([db.loadProspects(academy.id), ownChecks(phone)]);
  const found = all.prospects.find((entry) => entry.id === prospectId);
  if (!found) throw refuse("You can't open this player, or they have been deleted.");
  const reports = all.reports.filter((report) => report.prospect_id === found.id);
  const trial = all.matches.filter((match) => match.prospect_id === found.id);
  const played = trial.filter((match) => match.kind === 'match').length;
  const { book } = academy;
  const early = isEarly(found.age_group, book);
  const blocks = trialBlocks(found, book, today);
  const ready = blocks.length === 0;
  const limit = matchLimit(academy, book, found.age_group);
  const left = limit === null || played < limit;
  const onTrial = found.stage === 'trial';
  const lastDay = trialLastDay({ ...found, trial_started_on: onTrial ? found.trial_started_on : null }, book, today);
  const open = mayContact(found.registered_with, book);
  const agrees = needsAgreement(found.registered_with, book);
  const school = !early && needsSchool(found.age_group, book);
  const { head } = access;
  const compared = compareReports(reports);
  const does = behaviourText(found.age_group);
  const letter = (kind: 'club' | 'school' | 'parents' | 'feedback') => press(letterLabel[kind], 'prospect_letter', { id: found.id, kind });
  const tellBy = tellFamilyBy(found);
  return screen(found.name, [
    head && section('Next', [row('stage', nextFor(found, reports, today, book).text, { lines: [found.next_step, found.decision_on && `Decide by ${dayText(found.decision_on)}`], tags: [tag(stageLabel[found.stage as Stage])] })], {
      buttons: [form('Change', 'change_prospect', found.name, [
        pick('stage', 'Stage', from(stageLabel).filter((entry) => found.stage === entry.value || (entry.value === 'trial' ? !early && ready : entry.value !== 'signed' || !early)), { value: found.stage, hint: early ? 'No trials or signings at this age.' : ready || onTrial ? null : `Before a trial: ${blocks.join(' ')}` }),
        maybe('text', 'step', 'Next step', { max: 300, value: found.next_step ?? '' }), maybe('date', 'decision', 'Decide by', { value: found.decision_on ?? '' }),
        ...(early ? [] : [
          maybe('date', 'ends', "Trial's last day", { value: onTrial ? (found.trial_ends_on ?? '') : trialEnd(today), when: { key: 'stage', is: ['trial'] }, hint: lastDay && `No later than ${dayText(lastDay, true)}.` }), maybe('text', 'contact', 'Who looks after the family', { max: 120, value: found.trial_contact ?? '', when: { key: 'stage', is: ['trial'] } }),
        ]),
        ...(onTrial && book.trial_extra_weeks && Number(found.age_group.slice(1)) <= 16 ? [maybe('date', 'extended', `Day the league allowed ${book.trial_extra_weeks} more weeks`, { value: found.trial_extended_on ?? '', when: { key: 'stage', is: ['trial'] }, hint: 'Ask at least a week before the trial ends.' })] : []),
        ...(found.stage === 'trial' ? [
          maybe('long', 'feedback', 'Feedback for the family', { max: 2000, value: found.feedback ?? '', when: { key: 'stage', is: ['seen', 'watching', 'not_now'] }, hint: 'What went well, and one or two things to work on.' }), maybe('date', 'given', 'Day you told them', { value: found.feedback_given_on ?? '', when: { key: 'stage', is: ['seen', 'watching', 'not_now'] } }),
        ] : []),
        maybe('date', 'again', 'Look again on', { value: found.look_again_on ?? '', when: { key: 'stage', is: ['not_now'] } }),
      ], { fixed: { id: found.id } })],
    }),
    head && section('Their club and family', [
      row('club', found.registered_with ? registeredLabel[found.registered_with as keyof typeof registeredLabel] : 'Registration not known', { lines: [found.club_asked_on && `${agrees ? 'Club asked' : 'Club given notice'} ${dayText(found.club_asked_on)}`, found.school_told_on && `School given notice ${dayText(found.school_told_on)}`, found.club_agreed_on && `${found.club_agreed_by} agreed on ${dayText(found.club_agreed_on)}`] }),
      row('family', found.family_told_on ? `Family told ${dayText(found.family_told_on)}` : 'Family not told what you keep', { tags: [tellBy !== null && tag(`By ${dayText(tellBy)}`, tellBy < today ? 'bad' : 'warn')] }),
    ], {
      note: agrees ? 'Their club agrees first, in writing. Only then the parents. Never the child.' : book.club_first === 'notice' ? `Speak to the parents, never the child. Club and school need ${book.notice_days} days' written notice before a trial.` : null,
      buttons: [form('Update', 'prospect_club', 'Their club and family', [
        pick('registered', 'Registered with', [notChosen, ...from(registeredLabel)], { needed: false, value: found.registered_with ?? '' }), maybe('date', 'asked', book.club_first === 'notice' ? 'Day you wrote to their club' : 'Day you asked their club', { value: found.club_asked_on ?? '', when: { key: 'registered', is: ['grassroots', ...agreers(book)] } }),
        maybe('date', 'agreedOn', 'Day their club agreed', { value: found.club_agreed_on ?? '', when: { key: 'registered', is: agreers(book) } }), maybe('text', 'agreedBy', 'Who agreed', { max: 120, value: found.club_agreed_by ?? '', when: { key: 'registered', is: agreers(book) } }),
        ...(school ? [maybe('date', 'school', `Day you gave their school ${book.notice_days} days' notice`, { value: found.school_told_on ?? '' })] : []),
        maybe('date', 'told', 'Day the family was told what you keep', { value: found.family_told_on ?? '' }),
      ], { fixed: { id: found.id } }), open && (agrees || found.registered_with === 'grassroots') && letter('club'), open && school && letter('school'), open && !early && letter('parents'), !early && found.stage === 'trial' && letter('feedback')],
    }),
    head && !early && section('Before a trial', checksFor(found.age_group, book).map((check) => row(check.key, check.label, {
      tags: [found[check.key] ? tag(`Done ${dayText(found[check.key])}`, 'good') : tag('To do', 'warn')],
      buttons: [found.stage !== 'trial' && press(found[check.key] ? 'Undo' : 'Mark as done', 'prospect_check', { id: found.id, check: check.key, ...(found[check.key] ? {} : { done: 'yes' }) })],
    }))),
    head && found.stage === 'trial' && section(`Trial: ${played}${limit === null ? '' : ` of ${limit}`} matches, ${trial.length - played} training`, trial.map((entry) => row(entry.id, `${entry.kind === 'match' ? 'Match' : 'Training'}, ${dayText(entry.played_on)}`, { lines: [entry.opponent && `v ${entry.opponent}`, entry.note] })), {
      empty: 'Nothing yet.', note: left ? book.trialists_a_match : 'Every trial match is used. Decide before they play again.',
      buttons: [form('Add a day', 'add_trial_match', 'Trial day', [pick('kind', 'What was it?', [...(left ? [{ value: 'match', label: 'Match' }] : []), { value: 'training', label: 'Training' }]), ask('date', 'day', 'Day', { value: today }), maybe('text', 'opponent', 'Opponent', { max: 120, when: { key: 'kind', is: ['match'] } }), maybe('long', 'note', 'How it went', { max: 1000 })], { fixed: { id: found.id } })],
    }),
    head && compared.length > 0 && section('Side by side', compared.map((entry) => row(entry.behaviour, does[entry.behaviour], { lines: entry.seen.map((seen) => `${seen.who}: ${seenLabel[seen.value].toLowerCase()}`), tags: [entry.differ && tag('Talk about this', 'warn')] })), { note: "Not a score. Where people saw different things, it's worth another look." }),
    section(head ? 'Reports' : 'Your reports', reports.map((report) => row(report.id, report.body, {
      lines: [`${report.author_name}, ${dayText(report.seen_on)}, ${words(seenHowLabel[report.seen_how as SeenHow].toLowerCase(), report.minutes_watched && `${report.minutes_watched} minutes`, report.played_as)}`, report.size_beside && sizeLabel[report.size_beside as keyof typeof sizeLabel], ...behaviours.map((key) => report[key] && `${does[key]}: ${seenLabel[report[key] as keyof typeof seenLabel].toLowerCase()}`)],
      tags: [tag(adviceLabel[report.advice as Advice])],
    })), { empty: 'None yet.', buttons: [missing.length === 0 && form('Add a report', 'add_report', `Report on ${found.name}`, reportFields(found.age_group, today, book), { fixed: { id: found.id }, tone: 'main' })] }),
    head && section('Keeping this record', [], { empty: found.stage === 'signed' ? 'Signed players are kept.' : `Deleted on ${dayText(found.delete_after, true)}.`, buttons: [
      form('Change details', 'change_prospect_details', found.name, [
        ask('text', 'name', 'Name', { max: 120, value: found.name }), pick('age', 'Age group', ageOptions(book, academy.early_years_enabled || early), { value: found.age_group }), maybe('date', 'birth', 'Date of birth', { value: found.birth_date ?? '' }), maybe('text', 'position', 'Position', { max: 80, value: found.position ?? '' }),
        maybe('text', 'club', 'Current club', { max: 120, value: found.current_club ?? '' }), pick('found', 'How you found them', [notChosen, ...from(foundLabel)], { needed: false, value: found.found_through ?? '' }),
      ], { fixed: { id: found.id } }),
      found.stage !== 'signed' && press('Keep for a year from today', 'keep_prospect', { id: found.id }), press('Delete this player', 'remove_prospect', { id: found.id }, { confirm: `Delete ${found.name} and every report for good?`, tone: 'danger' }),
    ] }),
  ], { detail: words(underText(found.age_group), found.position, found.current_club) });
}

// Visits -----------------------------------------------------------------------
async function visits(phone: Phone): Promise<Screen> {
  const { academy, access, db, userId } = phone;
  const [rows, scouts, { prospects }, missing, me] = await Promise.all([db.loadVisits(academy.id), db.loadScouts(academy.id), db.loadProspects(academy.id), ownChecks(phone), phone.myName()]);
  const now = new Date();
  const nameOf = new Map(prospects.map((entry) => [entry.id, entry.name]));
  const draw = (entry: Visit): Row => {
    const state = visitState(entry, now, academy.book);
    return row(entry.id, `${entry.host}${entry.opponent ? ` v ${entry.opponent}` : ''}`, {
      lines: [momentText(entry.starts_at), words(visitLabel[entry.kind as VisitKind], entry.age_group && underText(entry.age_group), entry.place), entry.scout_name, entry.prospectIds.length > 0 && `To watch: ${entry.prospectIds.map((one) => nameOf.get(one) ?? 'a player').join(', ')}`, entry.summary],
      tags: [tag(state.text, state.tone)],
      buttons: [
        access.head && !entry.done_at && entry.kind !== 'club_match' && (entry.kind !== 'academy_match' || academy.book.visit_notice === 'hours') && press(letterLabel.host, 'visit_letter', { id: entry.id }),
        access.head && !entry.done_at && entry.kind === 'academy_match' && !entry.host_told_at && press('Host told now', 'host_told', { id: entry.id }),
        access.head && !entry.done_at && entry.kind !== 'club_match' && !entry.host_agreed_on && press('Host agreed', 'host_agreed', { id: entry.id }),
        !entry.done_at && new Date(entry.starts_at) <= now && form('Write it up', 'finish_visit', 'How was the visit?', [maybe('long', 'summary', 'Anything to tell the head of academy?', { max: 1000, hint: 'Write about players in their own reports.' })], { fixed: { id: entry.id }, tone: 'main' }),
        access.head && press('Remove', 'remove_visit', { id: entry.id }, { confirm: 'Remove this visit?', tone: 'danger' }),
      ],
    });
  };
  const goers = access.head ? [...scouts.filter((entry) => entry.cleared && entry.user_id !== userId).map((entry) => ({ value: entry.user_id, label: entry.person_name })), ...(access.leads || scouts.some((entry) => entry.cleared && entry.user_id === userId) ? [{ value: userId, label: `${me} (you)` }] : [])] : [];
  const watchable = prospects.filter((entry) => !isEarly(entry.age_group, academy.book) && entry.stage !== 'signed').map((entry) => ({ value: entry.id, label: words(entry.name, underText(entry.age_group)) }));
  return screen('Visits', [
    section('To come', rows.filter((entry) => !entry.done_at).reverse().map(draw), { empty: 'No visits planned.' }),
    section('On the day', visitManners.map((line, at) => row(`manner-${at}`, line))),
    rows.some((entry) => entry.done_at) && section('Done', rows.filter((entry) => entry.done_at).slice(0, 50).map(draw)),
  ], {
    detail: `${noticeRule(academy.book)} Training needs their agreement.`,
    buttons: [(access.head ? goers.length > 0 : missing.length === 0) && form('Plan a visit', 'plan_visit', 'Plan a visit', [
      ...(access.head ? [pick('scout', 'Who is going', goers)] : []), pick('kind', 'What is it?', from(visitLabel), { value: 'club_match' }), ask('date', 'day', 'Day', { value: phone.today }), ask('time', 'time', 'Kick-off or start'), ask('text', 'host', 'Host club or school', { max: 160 }), maybe('text', 'opponent', 'Opponent', { max: 160 }),
      maybe('text', 'place', 'Where', { max: 200 }), pick('age', 'Age group', [{ value: '', label: 'Any' }, ...ageOptions(academy.book, false)], { needed: false }),
      ...(watchable.length > 0 ? [maybe('people', 'players', 'Players to watch', { options: watchable, hint: access.head ? "The scout can open these players, but not other people's reports." : null })] : []),
    ], { submit: 'Plan it', tone: 'main' })],
  });
}

// Early years ------------------------------------------------------------------
async function early(phone: Phone): Promise<Screen> {
  if (!phone.access.head) throw new Error('not_allowed');
  const { academy, db, today } = phone;
  const [sessions, { prospects }] = await Promise.all([db.loadOpenSessions(academy.id), db.loadProspects(academy.id)]);
  const young = prospects.filter((entry) => isEarly(entry.age_group, academy.book));
  return screen('Early years', [
    section('Sessions', sessions.map((entry) => row(entry.id, `${sessionLabel[entry.kind as keyof typeof sessionLabel]}, ${dayText(entry.on_date, true)}`, {
      lines: [words(entry.at_time?.slice(0, 5), entry.place, entry.partner), `Ages ${entry.youngest} to ${entry.oldest}`, entry.came !== null && `${count(entry.came, 'child', 'children')} came${entry.born_late !== null ? `, ${entry.born_late} born ${lateHalf(academy.book)}` : ''}`, entry.note],
      buttons: [
        entry.on_date <= today && form(entry.came === null ? 'Say who came' : 'Change the count', 'count_session', 'How many came?', [ask('number', 'came', 'Children who came', { value: entry.came === null ? '' : String(entry.came) }), maybe('number', 'late', `Born ${lateHalf(academy.book)}`, { value: entry.born_late === null ? '' : String(entry.born_late) }), maybe('long', 'note', 'What to do differently next time', { max: 1000, value: entry.note ?? '', hint: "Don't name a child here." })], { fixed: { id: entry.id } }),
        press('Remove', 'remove_session', { id: entry.id }, { confirm: 'Remove this session?', tone: 'danger' }),
      ],
    })), { empty: 'No sessions yet.' }),
    section('Invited back', young.map((entry) => row(entry.id, entry.name, { lines: [words(underText(entry.age_group), entry.current_club), `A parent agreed on ${dayText(entry.parents_agreed_on)}`], buttons: [go('Open', 'prospect', entry.id)] })), {
      empty: academy.early_years_enabled ? 'Nobody yet.' : "Names aren't kept until this is switched on in Settings.", note: 'A name is kept only once a parent has agreed. There are no trials, marks or signings at this age.',
    }),
  ], {
    detail: 'Bring in as many children as you can, as often as you can. Decide about nobody.',
    buttons: [form('Add a session', 'add_session', 'Add a session', [
      pick('kind', 'What is it?', from(sessionLabel), { value: 'open' }), ask('date', 'day', 'Day', { value: today }), maybe('time', 'time', 'Start'), ask('text', 'place', 'Where', { max: 200 }), maybe('text', 'partner', 'Partner club or school', { max: 200 }), ask('number', 'youngest', 'Youngest age', { value: '5' }), ask('number', 'oldest', 'Oldest age', { value: '9' }),
    ], { submit: 'Add it', tone: 'main' })],
  });
}

// Squad needs --------------------------------------------------------------------
async function needs(phone: Phone): Promise<Screen> {
  const { academy, access, db } = phone;
  const [rows, { prospects }] = await Promise.all([db.loadNeeds(academy.id), db.loadProspects(academy.id)]);
  const draw = (entry: (typeof rows)[number]) => row(entry.id, `${underText(entry.age_group)}: ${entry.position}`, {
    lines: [count(entry.places, 'place', 'places'), entry.why, entry.by_date && `By ${dayText(entry.by_date, true)}`, access.head && `${count(prospects.filter((one) => one.age_group === entry.age_group && one.stage !== 'not_now' && one.stage !== 'signed').length, 'player', 'players')} followed at this age`],
    buttons: access.head ? [press(entry.met_on ? 'Open again' : 'Filled', 'meet_need', { id: entry.id, ...(entry.met_on ? {} : { done: 'yes' }) }), press('Remove', 'remove_need', { id: entry.id }, { confirm: 'Remove this?', tone: 'danger' })] : [],
  });
  return screen('Squad needs', [section(null, rows.filter((entry) => !entry.met_on).map(draw), { empty: 'Nothing needed at the moment.' }), rows.some((entry) => entry.met_on) && section('Filled', rows.filter((entry) => entry.met_on).map(draw))], {
    detail: 'Check the players you have first, including those on Futures.',
    buttons: [access.head && form('Add a need', 'add_need', 'What is needed?', [pick('age', 'Age group', ageOptions(academy.book, false)), ask('text', 'position', 'Position or kind of player', { max: 80 }), ask('number', 'places', 'Places', { value: '1' }), maybe('text', 'why', 'Why', { max: 500 }), maybe('date', 'by', 'By')], { tone: 'main' })],
  });
}

// Scouts -------------------------------------------------------------------------
async function scouts(phone: Phone): Promise<Screen> {
  const { academy, access, db, today, userId } = phone;
  if (!access.head) throw new Error('not_allowed');
  const rows = await db.loadScouts(academy.id);
  return screen('Scouts', [section(null, rows.map((entry) => {
    const missing = scoutMissing(entry, today, academy.book);
    return row(entry.user_id, entry.person_name, {
      lines: [entry.area, talentText(entry.talent_id), entry.card_ends_on && `ID card until ${dayText(entry.card_ends_on, true)}`, entry.appraisal_on && `Next appraisal ${dayText(entry.appraisal_on, true)}`, missing.length > 0 && `Missing: ${missing.join(', ')}`],
      tags: [entry.cleared ? tag('Can scout', 'good') : tag("Can't scout yet", 'bad')],
      buttons: [entry.user_id !== userId && form('Record checks', 'save_scout', entry.person_name, [
        maybe('text', 'area', 'Area they cover', { max: 200, value: entry.area ?? '' }), pick('talent', 'Talent ID course', from(talentChoices(academy.book)), { value: entry.talent_id }),
        ...scoutChecks(academy.book).map((check) => maybe('date', check.key, check.label, { value: entry[check.key] ?? '', hint: check.key === 'background_on' ? 'The day you confirmed it. Never what it said.' : null })),
        maybe('date', 'card', 'ID card runs out', { value: entry.card_ends_on ?? '', hint: 'A card lasts one season.' }), maybe('date', 'appraisal', 'Next appraisal', { value: entry.appraisal_on ?? '' }),
      ], { fixed: { user: entry.user_id } })],
    });
  }), { empty: 'Nobody has the scout role yet. Add them in Settings.', note: 'Someone with a check missing or out of date can’t add players, write reports or be sent to a match.' })]);
}

// Balance ------------------------------------------------------------------------
async function balance(phone: Phone): Promise<Screen> {
  if (!phone.access.head) throw new Error('not_allowed');
  const { prospects, matches } = await phone.db.loadProspects(phone.academy.id);
  const { known, quarters, early: first, ways } = balanceOf(prospects, new Set(matches.map((match) => match.prospect_id)), phone.academy.book);
  const enough = known >= BALANCE_NEEDS;
  const most = Math.max(1, ...quarters.map((entry) => entry.found));
  return screen('Who are we missing?', [
    section('Birth months', enough ? quarters.map((entry) => row(entry.label, entry.label, { lines: [`${entry.found} followed, ${entry.trialled} given a trial`], bar: { share: entry.found / most, mark: null } })) : [], {
      empty: `This needs dates of birth for at least ${BALANCE_NEEDS} players. You have ${known}.`, note: enough ? `${first} of the ${known} were born in the first half of the age group's year. About half would be even.` : null,
    }),
    section('How you find players', ways.map((entry) => row(entry.label, entry.label, { lines: [count(entry.count, 'player', 'players')] })), { empty: 'Nothing recorded yet.' }),
  ], { detail: 'Children born early in their age group are often picked because they are older, not because they are better.' });
}

/** Every screen stays shut where the nation's rules aren't in. */
const ifReady = (draw: (phone: Phone, id: string | null) => Promise<Screen>) => async (phone: Phone, thing: string | null): Promise<Screen> =>
  phone.academy.book.recruitment_ready ? draw(phone, thing) : screen('Recruitment', [section(null, [], { empty: notReadyText(phone.academy.book) })]);
export const scoutingScreens: Screens = Object.fromEntries(Object.entries({ recruitment, prospect, visits, early, needs, scouts, balance }).map(([name, draw]) => [name, ifReady(draw)]));

const checkKeys = ['registration_checked_on', 'parents_agreed_on', 'medical_received_on', 'decision_explained_on', 'league_confirmed_on', 'travel_checked_on'] as const;
const choices = <T extends string>(labels: Record<T, string>) => Object.keys(labels) as [T, ...T[]];
const ages = z.string().regex(/^U([6-9]|1\d)$/);
const talents = ['none', 'working', 'level1', 'level2', 'level3', 'held'] as const;
const seen = perhapsOneOf(choices(seenLabel));
const whole = (most: number) => amount.pipe(z.number().int().max(most));
const oneProspect = async (phone: Phone, which: string): Promise<Prospect> => {
  const found = (await phone.db.loadProspects(phone.academy.id)).prospects.find((entry) => entry.id === which);
  if (!found) throw new Error('not_allowed');
  return found;
};
export const scoutingActs = {
  add_prospect: act(z.object({ name: said(120), age: ages, birth: perhapsDay, position: perhaps(80), club: perhaps(120), registered: perhapsOneOf(choices(registeredLabel)), found: perhapsOneOf(choices(foundLabel)), parents: perhapsDay, agreedOn: perhapsDay, agreedBy: perhaps(120) }), async ({ academy, db }, input) => {
    await db.addProspect({
      academy_id: academy.id, name: input.name, age_group: input.age, birth_date: input.birth, position: input.position, current_club: input.club, registered_with: input.registered, found_through: input.found,
      parents_agreed_on: isEarly(input.age, academy.book) ? input.parents : null, club_agreed_on: needsAgreement(input.registered, academy.book) ? input.agreedOn : null, club_agreed_by: needsAgreement(input.registered, academy.book) ? input.agreedBy : null,
    });
    return 'Player added';
  }),
  change_prospect_details: act(z.object({ id, name: said(120), age: ages, birth: perhapsDay, position: perhaps(80), club: perhaps(120), found: perhapsOneOf(choices(foundLabel)) }), async ({ db }, input) => {
    await db.changeProspect(input.id, { name: input.name, age_group: input.age, birth_date: input.birth, position: input.position, current_club: input.club, found_through: input.found });
    return 'Saved';
  }),
  change_prospect: act(z.object({ id, stage: oneOf(choices(stageLabel)), step: perhaps(300), decision: perhapsDay, ends: perhapsDay, contact: perhaps(120), extended: perhapsDay, feedback: perhaps(2000), given: perhapsDay, again: perhapsDay }), async (phone, input) => {
    const now = await oneProspect(phone, input.id);
    const ending = now.stage === 'trial' && input.stage !== 'trial' && input.stage !== 'signed';
    await phone.db.changeProspect(input.id, {
      stage: input.stage, next_step: input.step, decision_on: input.decision,
      ...(input.stage === 'trial' ? { trial_ends_on: input.ends, trial_contact: input.contact, ...(now.stage === 'trial' ? { trial_extended_on: input.extended } : {}) } : {}), ...(ending ? { feedback: input.feedback, feedback_given_on: input.given } : {}), ...(input.stage === 'not_now' ? { look_again_on: input.again } : {}),
    });
    return 'Saved';
  }),
  prospect_club: act(z.object({ id, registered: perhapsOneOf(choices(registeredLabel)), asked: perhapsDay, agreedOn: perhapsDay, agreedBy: perhaps(120), school: perhapsDay, told: perhapsDay }), async ({ academy, db }, input) => {
    const agrees = needsAgreement(input.registered, academy.book);
    const club = agrees || input.registered === 'grassroots';
    await db.changeProspect(input.id, { registered_with: input.registered, club_asked_on: club ? input.asked : null, club_agreed_on: agrees ? input.agreedOn : null, club_agreed_by: agrees ? input.agreedBy : null, school_told_on: input.school, family_told_on: input.told });
    return 'Saved';
  }),
  prospect_letter: act(z.object({ id, kind: oneOf(['club', 'school', 'parents', 'feedback']) }), async (phone, input) => {
    const player = await oneProspect(phone, input.id);
    const { name, book } = phone.academy;
    const about = [name, player] as const;
    const body = input.kind === 'club' ? clubLetter(...about, book) : input.kind === 'school' ? schoolLetter(...about, book) : input.kind === 'parents' ? parentsLetter(...about, matchLimit(phone.academy, book, player.age_group), book) : feedbackLetter(...about);
    return { message: 'A draft to put in your own words', show: { title: letterLabel[input.kind], lines: ['Send it from a club email address.'], body } };
  }),
  prospect_check: act(z.object({ id, check: oneOf(checkKeys), done: ticked }), async ({ db, today }, input) => { await db.changeProspect(input.id, { [input.check]: input.done ? today : null }); return 'Check saved'; }),
  add_trial_match: act(z.object({ id, kind: oneOf(['match', 'training']), day: dayAsked, opponent: perhaps(120), note: perhaps(1000) }), async ({ db }, input) => {
    await db.addTrialMatch({ prospect_id: input.id, kind: input.kind, played_on: input.day, opponent: input.kind === 'match' ? input.opponent : null, note: input.note });
    return 'Added';
  }),
  add_report: act(z.object({
    id, body: said(4000), seen: dayAsked, how: oneOf(choices(seenHowLabel)), advice: oneOf(choices(adviceLabel)), minutes: perhapsAmount, played: perhaps(80), size: perhapsOneOf(choices(sizeLabel)),
    on_ball: seen, decisions: seen, movement: seen, response: seen, with_others: seen,
  }), async ({ db }, input) => {
    if (input.minutes !== null && (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > 200)) throw refuse('Give the minutes watched as a whole number up to 200.');
    await db.addReport({
      prospect_id: input.id, seen_on: input.seen, seen_how: input.how, body: input.body, advice: input.advice, minutes_watched: input.minutes, played_as: input.played, size_beside: input.size,
      on_ball: input.on_ball, decisions: input.decisions, movement: input.movement, response: input.response, with_others: input.with_others,
    });
    return 'Report saved';
  }),
  keep_prospect: act(z.object({ id }), async ({ db, today }, input) => { await db.changeProspect(input.id, { delete_after: addDays(today, 365) }); return 'Kept for another year'; }),
  remove_prospect: act(z.object({ id }), async ({ db }, input) => { await db.removeProspect(input.id); return { message: 'Player deleted', go: { screen: 'recruitment' as const, id: '' } }; }),
  plan_visit: act(z.object({ scout: z.union([z.literal(''), id]).default(''), kind: oneOf(choices(visitLabel)), day: dayAsked, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), host: said(160), opponent: perhaps(160), place: perhaps(200), age: perhaps(4), players: ids }), async ({ academy, db, userId }, input) => {
    await db.planVisit(academy.id, { scoutId: input.scout || userId, kind: input.kind, startsAt: ukMoment(input.day, input.time), host: input.host, opponent: input.opponent, place: input.place, age: input.age, prospectIds: input.players });
    return 'Visit planned';
  }),
  visit_letter: act(z.object({ id }), async ({ academy, db }, input) => {
    const found = (await db.loadVisits(academy.id)).find((entry) => entry.id === input.id);
    if (!found) throw new Error('not_allowed');
    return { message: 'A draft to put in your own words', show: { title: letterLabel.host, lines: ['Send it from a club email address, then press “Host told now”.'], body: hostLetter(academy.name, found) } };
  }),
  host_told: act(z.object({ id }), async ({ db }, input) => { await db.changeVisit(input.id, { host_told_at: new Date().toISOString() }); return 'Saved'; }),
  host_agreed: act(z.object({ id }), async ({ db, today }, input) => { await db.changeVisit(input.id, { host_agreed_on: today }); return 'Saved'; }),
  finish_visit: act(z.object({ id, summary: perhaps(1000) }), async ({ db }, input) => { await db.finishVisit(input.id, input.summary ?? ''); return 'Visit written up'; }),
  remove_visit: act(z.object({ id }), async ({ db }, input) => { await db.removeVisit(input.id); return 'Removed'; }),
  add_session: act(z.object({ kind: oneOf(choices(sessionLabel)), day: dayAsked, time: perhapsTime, place: said(200), partner: perhaps(200), youngest: whole(18), oldest: whole(18) }), async ({ academy, db }, input) => {
    await db.addOpenSession({ academy_id: academy.id, kind: input.kind, on_date: input.day, at_time: input.time, place: input.place, partner: input.partner, youngest: input.youngest, oldest: input.oldest });
    return 'Session added';
  }),
  count_session: act(z.object({ id, came: perhapsAmount, late: perhapsAmount, note: perhaps(1000) }), async ({ db }, input) => {
    if (input.came === null || !Number.isInteger(input.came) || (input.late !== null && !Number.isInteger(input.late))) throw refuse('Give whole numbers.');
    await db.countOpenSession(input.id, input.came, input.late, input.note);
    return 'Saved';
  }),
  remove_session: act(z.object({ id }), async ({ db }, input) => { await db.removeOpenSession(input.id); return 'Removed'; }),
  add_need: act(z.object({ age: ages, position: said(80), places: whole(20), why: perhaps(500), by: perhapsDay }), async ({ academy, db }, input) => { await db.addNeed({ academy_id: academy.id, age_group: input.age, position: input.position, places: input.places, why: input.why, by_date: input.by }); return 'Added'; }),
  meet_need: act(z.object({ id, done: ticked }), async ({ db, today }, input) => { await db.meetNeed(input.id, input.done ? today : null); return 'Saved'; }),
  remove_need: act(z.object({ id }), async ({ db }, input) => { await db.removeNeed(input.id); return 'Removed'; }),
  save_scout: act(z.object({ user: id, area: perhaps(200), talent: oneOf(talents), background_on: perhapsDay, references_on: perhapsDay, wellbeing_on: perhapsDay, code_on: perhapsDay, league_on: perhapsDay, card: perhapsDay, appraisal: perhapsDay }), async ({ academy, db }, input) => {
    await db.saveScout(academy.id, input.user, { area: input.area, talent_id: input.talent, background_on: input.background_on, references_on: input.references_on, wellbeing_on: input.wellbeing_on, code_on: input.code_on, league_on: input.league_on, card_ends_on: input.card, appraisal_on: input.appraisal });
    return 'Checks saved';
  }),
};
