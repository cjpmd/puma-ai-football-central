import type { Tables } from '@/integrations/supabase/types';
import { addDays, dayText, seasonOf, trialChecks } from './rules';

/** Scouting and recruitment: the words, the dates and the next step, shared by the website, the phone and the tests. The database holds the rules themselves. */

/** One association's numbers, read from the database, which holds the same row its own rules go by. */
export type Rulebook = Tables<'academy_rulebooks'>;
const ageOf = (age: string): number => Number(age.slice(1));
/** Younger than the first age anyone can register at: no trials, no marks and no name without a parent. */
export const isEarly = (age: string, book: Rulebook): boolean => ageOf(age) <= book.early_last;
export const agesFor = (book: Rulebook, early: boolean): string[] => {
  const first = early ? 6 : book.early_last + 1;
  return Array.from({ length: 20 - first }, (_, i) => `U${i + first}`);
};
/** "Under 8s and younger", as this rulebook draws the line. */
export const earlyText = (book: Rulebook): string => `Under ${book.early_last}s and younger`;
/** How many trial matches an age may play, or null when the rulebook doesn't count them. */
export const matchLimit = (academy: { trial_match_limit: number }, book: Rulebook, age: string): number | null => (book.trial_matches_counted && age !== book.trial_match_free_age ? academy.trial_match_limit : null);
/** The day before a trial would be too long, counting its first day. */
export const trialLastDay = (row: { trial_started_on: string | null; trial_extended_on: string | null; age_group: string }, book: Rulebook, today: string, extended = !!row.trial_extended_on): string | null =>
  book.trial_weeks === null ? null : addDays(row.trial_started_on ?? today, 7 * (book.trial_weeks + (extended && ageOf(row.age_group) <= 16 ? (book.trial_extra_weeks ?? 0) : 0)) - 1);
/** Longest journey for a trial at this age, in words, or null when nobody has to check. */
export const travelText = (age: string, book: Rulebook): string | null => {
  const minutes = ageOf(age) > 13 ? null : ageOf(age) <= 11 ? book.travel_young_minutes : book.travel_older_minutes;
  return minutes === null ? null : minutes === 60 ? 'an hour' : minutes === 90 ? 'an hour and a half' : `${minutes} minutes`;
};
export const underText = (age: string): string => age.replace('U', 'Under ');

export const registeredLabel = { grassroots: 'A grassroots club', academy: 'Another academy', school: 'School football only', none: 'Nowhere at the moment' } as const;
export type RegisteredWith = keyof typeof registeredLabel;
export const foundLabel = { match: 'Seen at a match', partner: 'Partner club', open_session: 'Open session', family: 'Family got in touch', staff: 'Our own staff', other: 'Another way' } as const;
export type FoundThrough = keyof typeof foundLabel;

// Reports ------------------------------------------------------------------
export const seenLabel = { rarely: 'Rarely', sometimes: 'Sometimes', often: 'Often' } as const;
export type Seen = keyof typeof seenLabel;
export const seenHowLabel = { match: 'At a match', training: 'At training', video: 'On video' } as const;
export type SeenHow = keyof typeof seenHowLabel;
export const sizeLabel = { smaller: 'Smaller than most', similar: 'About the same', bigger: 'Bigger than most' } as const;
export type Size = keyof typeof sizeLabel;
export const behaviours = ['on_ball', 'decisions', 'movement', 'response', 'with_others'] as const;
export type Behaviour = (typeof behaviours)[number];
const younger: Record<Behaviour, string> = {
  on_ball: 'Wants the ball and tries things with it',
  decisions: 'Looks up before or as they get it',
  movement: 'Moves easily: turns, stops, changes direction',
  response: 'Tries again after it goes wrong',
  with_others: 'Joins in with and helps teammates',
};
const older: Record<Behaviour, string> = {
  on_ball: 'Keeps and uses the ball under pressure',
  decisions: 'Picks a good option at the right time',
  movement: 'Finds useful positions without the ball',
  response: 'Reacts well to a mistake or losing the ball',
  with_others: 'Makes the players around them better',
};
/** What to look for at this age. Things a player does, never a prediction of what they will become. */
export const behaviourText = (age: string): Record<Behaviour, string> => (Number(age.slice(1)) <= 12 ? younger : older);

type Marks = Partial<Record<Behaviour, string | null>>;
export type ReportRow = Marks & { prospect_id: string; author_id: string | null; author_name: string; advice: string };
/** Where the people who watched saw different things. Shown for talking about, never added up. */
export function compareReports(reports: ReportRow[]): { behaviour: Behaviour; seen: { who: string; value: Seen }[]; differ: boolean }[] {
  return behaviours.flatMap((behaviour) => {
    const seen = reports.flatMap((report) => (report[behaviour] ? [{ who: report.author_name, value: report[behaviour] as Seen }] : []));
    const values = seen.map((entry) => entry.value);
    return seen.length > 1 ? [{ behaviour, seen, differ: values.includes('rarely') && values.includes('often') }] : [];
  });
}
export const watchers = (reports: ReportRow[]): number => new Set(reports.map((report) => report.author_id ?? report.author_name)).size;

// Where a player stands ------------------------------------------------------
export interface ProspectRow {
  school_told_on: string | null;
  league_confirmed_on: string | null;
  travel_checked_on: string | null;
  trial_started_on: string | null;
  trial_extended_on: string | null;
  id: string;
  name: string;
  age_group: string;
  birth_date: string | null;
  current_club: string | null;
  stage: string;
  created_at: string;
  delete_after: string;
  registered_with: string | null;
  found_through: string | null;
  club_asked_on: string | null;
  club_agreed_on: string | null;
  parents_agreed_on: string | null;
  registration_checked_on: string | null;
  medical_received_on: string | null;
  decision_explained_on: string | null;
  family_told_on: string | null;
  look_again_on: string | null;
  trial_ends_on: string | null;
}
/** The last day to tell the family what is kept about their child: one month after the name was written down. */
export function tellFamilyBy(row: Pick<ProspectRow, 'created_at' | 'family_told_on' | 'stage'>): string | null {
  if (row.family_told_on || row.stage === 'signed') return null;
  const [year, month, day] = row.created_at.slice(0, 10).split('-').map(Number) as [number, number, number];
  // The same day next month, or that month's last day.
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0, 10);
}
export type TrialCheck = (typeof trialChecks)[number]['key'] | 'league_confirmed_on' | 'travel_checked_on';
/** What is ticked off before a trial, for this age and rulebook. */
export function checksFor(age: string, book: Rulebook): { key: TrialCheck; label: string }[] {
  const travel = travelText(age, book);
  return [
    ...trialChecks.map((check) => (check.key === 'registration_checked_on' && book.academy_consent ? { key: check.key, label: 'Not registered with another academy, or it has agreed in writing' } : check)),
    ...(travel ? [{ key: 'travel_checked_on' as const, label: `Lives within ${travel} of the academy` }] : []),
    ...(book.league_confirms_trial ? [{ key: 'league_confirmed_on' as const, label: 'The league has confirmed the trial, with its form, photo and proof of address and age' }] : []),
  ];
}
export const needsSchool = (age: string, book: Rulebook): boolean => book.school_notice && ageOf(age) <= 16;
/** Whose agreement comes before a word to the family: the child's club, another academy, or nobody. */
export const needsAgreement = (registered: string | null, book: Rulebook): boolean => (registered === 'academy' ? book.academy_consent : registered === 'grassroots' && book.club_first === 'permission');
export const mayContact = (registered: string | null, book: Rulebook): boolean => registered !== 'academy' || book.academy_consent;
const needsNotice = (row: Pick<ProspectRow, 'registered_with'>, book: Rulebook): boolean => book.club_first === 'notice' && row.registered_with === 'grassroots';
/** The first day a trial may start once everyone has been given notice: null while somebody hasn't. */
export function noticeOver(row: Pick<ProspectRow, 'registered_with' | 'club_asked_on' | 'school_told_on' | 'age_group'>, book: Rulebook): string | null {
  const told = [...(needsNotice(row, book) ? [row.club_asked_on] : []), ...(needsSchool(row.age_group, book) ? [row.school_told_on] : [])];
  if (told.some((day) => !day)) return null;
  return told.length === 0 ? '0000-01-01' : addDays((told as string[]).sort().at(-1)!, book.notice_days);
}
/** What still stops a trial, in the order to do it. Empty when one can start today. */
export function trialBlocks(row: ProspectRow, book: Rulebook, today: string): string[] {
  if (isEarly(row.age_group, book)) return ['No trials at this age.'];
  if (!row.registered_with) return ['Find out where they are registered.'];
  if (!mayContact(row.registered_with, book)) return ['They are registered with another academy.'];
  const over = noticeOver(row, book);
  const left = checksFor(row.age_group, book).filter((check) => !row[check.key]).length;
  return [
    ...(needsAgreement(row.registered_with, book) && !row.club_agreed_on ? [row.registered_with === 'academy' ? 'Their academy has to agree in writing.' : 'Their club has to agree in writing.'] : []),
    ...(over === null ? [`Give ${[needsNotice(row, book) && 'their club', needsSchool(row.age_group, book) && 'their school'].filter(Boolean).join(' and ')} ${book.notice_days} days' written notice.`] : over > today ? [`Notice runs until ${dayText(over)}.`] : []),
    ...(left ? [`Finish the checks: ${left} to do.`] : []),
    ...(book.trial_weeks !== null && row.stage !== 'trial' && row.trial_started_on && row.trial_started_on >= seasonOf(today).from ? ['They have had their trial this season.'] : []),
  ];
}
/** What to do next, in one sentence. */
export function nextFor(row: ProspectRow, reports: ReportRow[], today: string, book: Rulebook): { text: string; tone: 'plain' | 'warn' | 'bad' } {
  const say = (text: string, tone: 'plain' | 'warn' | 'bad' = 'plain') => ({ text, tone });
  if (row.stage === 'signed') return say('Signed. Add them to their squad in Teams.');
  if (row.stage === 'not_now') return row.look_again_on ? say(`Look again ${row.look_again_on <= today ? 'now' : `on ${dayText(row.look_again_on, true)}`}.`, row.look_again_on <= today ? 'warn' : 'plain') : say('Choose a day to look again. Players grow at different times.');
  if (isEarly(row.age_group, book)) return say('Invite them to the next open session. No trials or marks at this age.');
  if (!mayContact(row.registered_with, book)) return say("Registered with another academy. Don't contact them or their family.", 'bad');
  if (!row.registered_with) return say('Find out where they are registered.', 'warn');
  if (row.stage === 'trial') return row.trial_ends_on && row.trial_ends_on < today ? say('The trial is over. Decide, and give the family feedback.', 'bad') : say(`On trial until ${dayText(row.trial_ends_on)}.`);
  if (watchers(reports) < 2) return say(reports.length === 0 ? 'Send a scout to watch them.' : 'Send a second person to watch them, without sharing the first report.');
  if (needsAgreement(row.registered_with, book) && !row.club_agreed_on) {
    const who = row.registered_with === 'academy' ? 'their academy' : 'their club';
    return row.club_asked_on ? say(`Waiting for ${who}, asked ${dayText(row.club_asked_on)}.`) : say(`Write to ${who} before you speak to anyone else.`, row.registered_with === 'academy' ? 'warn' : 'plain');
  }
  if (!row.parents_agreed_on) return say('Speak to their parents or carers.');
  const [first] = trialBlocks(row, book, today);
  return say(first ?? 'Ready for a trial.');
}

// Visits ---------------------------------------------------------------------
export const visitLabel = { academy_match: 'Academy match', academy_training: 'Academy training', club_match: 'Grassroots match', club_training: 'Grassroots training', school: 'School football' } as const;
export type VisitKind = keyof typeof visitLabel;
export interface VisitRow {
  kind: string;
  starts_at: string;
  host_told_at: string | null;
  host_agreed_on: string | null;
  done_at: string | null;
}
const HOUR = 3_600_000;
/** The last moment to give an academy notice of a scout. */
export function tellHostBy(visit: Pick<VisitRow, 'starts_at'>, book: Rulebook): Date {
  const starts = new Date(visit.starts_at);
  if (book.visit_notice === 'hours') return new Date(starts.getTime() - (book.visit_notice_hours ?? 72) * HOUR);
  let day = addDays(starts.toLocaleDateString('en-CA', { timeZone: 'Europe/London' }), -1);
  while (!isWorkingDay(day)) day = addDays(day, -1);
  return new Date(ukMoment(day, '12:00'));
}
export const noticeRule = (book: Rulebook): string =>
  book.visit_notice === 'hours' ? `Academies need ${book.visit_notice_hours ?? 72} hours' notice of a scout at a match, from a club email address.` : "Tell both clubs by noon on the last working day before an academy match, through the league's Football Intelligence Platform.";
export const momentText = (moment: string | Date): string =>
  new Date(moment).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Whether a scout may go. `act` is true while the club still has something to do. */
export function visitState(visit: VisitRow, now: Date, book: Rulebook): { text: string; tone: 'plain' | 'good' | 'warn' | 'bad'; act: boolean } {
  if (visit.done_at) return { text: 'Done', tone: 'plain', act: false };
  if (visit.kind === 'club_match') return { text: 'No notice needed', tone: 'good', act: false };
  if (visit.kind === 'academy_match') {
    const by = tellHostBy(visit, book);
    if (visit.host_told_at && new Date(visit.host_told_at) <= by) return { text: 'Host told', tone: 'good', act: false };
    if (visit.host_agreed_on) return { text: 'Host agreed', tone: 'good', act: false };
    if (visit.host_told_at) return { text: 'Told late: go only if they agree', tone: 'bad', act: true };
    return now <= by ? { text: `Tell them by ${momentText(by)}`, tone: 'warn', act: true } : { text: 'Too late to give notice', tone: 'bad', act: true };
  }
  return visit.host_agreed_on ? { text: 'Host agreed', tone: 'good', act: false } : { text: 'Needs their agreement first', tone: 'warn', act: true };
}
/** On the day. These are the Scottish FA's, and safe anywhere. */
export const visitManners = [
  'Wear your photo ID, and introduce yourself to a club official when you arrive.',
  "Don't speak to players or their families, before, during or after.",
  "Don't film or take photos.",
  'If a child or parent speaks to you, be polite, say nothing about the player, and tell the head of academy.',
];

// Scouts -----------------------------------------------------------------------
const talentWords = { none: 'Not started', working: 'Working towards it', level1: 'Level 1 award', level2: 'Level 2 licence', level3: 'Level 3 advanced licence', held: 'Holds the scouting qualification the league asks for' } as const;
export type TalentId = keyof typeof talentWords;
export const talentText = (value: string): string => talentWords[value as TalentId] ?? talentWords.none;
/** The course steps this rulebook knows, always with "not started" and "working towards it". */
export const talentChoices = (book: Rulebook): Record<string, string> => Object.fromEntries((Object.keys(talentWords) as TalentId[]).filter((key) => key === 'none' || key === 'working' || book.talent_ok.includes(key)).map((key) => [key, talentWords[key]]));
export const scoutCheckKeys = ['background_on', 'references_on', 'wellbeing_on', 'code_on', 'league_on'] as const;
export type ScoutCheck = (typeof scoutCheckKeys)[number];
const sentence = (words: string) => words[0]!.toUpperCase() + words.slice(1);
export const scoutChecks = (book: Rulebook): { key: ScoutCheck; label: string; short: string }[] => [
  { key: 'background_on', label: `${sentence(book.background_check)} confirmed`, short: book.background_check },
  { key: 'references_on', label: 'Two references taken up', short: 'references' },
  { key: 'wellbeing_on', label: 'Child wellbeing training done', short: 'wellbeing training' },
  { key: 'code_on', label: 'Code of conduct signed', short: 'code of conduct' },
  ...(book.scout_with_league ? [{ key: 'league_on' as const, label: 'Registered with the league', short: 'registration with the league' }] : []),
];
export type ScoutRow = Record<ScoutCheck, string | null> & { talent_id: string; card_ends_on: string | null };
/** What stops someone scouting. The database works out the same thing for itself. */
export function scoutMissing(scout: ScoutRow, today: string, book: Rulebook): string[] {
  return [
    ...scoutChecks(book).filter((check) => !scout[check.key]).map((check) => check.short),
    ...(book.talent_ok.includes(scout.talent_id) ? [] : [book.talent_ok.includes('working') ? 'talent ID course' : 'scouting qualification']),
    ...(!scout.card_ends_on ? ['ID card'] : scout.card_ends_on < today ? ['ID card renewal'] : []),
  ];
}
export const noChecks: ScoutRow = { talent_id: 'none', card_ends_on: null, background_on: null, references_on: null, wellbeing_on: null, code_on: null, league_on: null };

// Early years -----------------------------------------------------------------
export const sessionLabel = { open: 'Open session', school: 'School visit', partner: 'With a partner club', festival: 'Festival', mixed_age: 'Grouped by size, not age' } as const;
export type SessionKind = keyof typeof sessionLabel;

// Balance ---------------------------------------------------------------------
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthAt = (book: Rulebook, along: number): string => months[(book.year_starts - 1 + along) % 12]!;
/** Quarters of the age group's own year: from January in Scotland, September in England and Wales. */
export const quarterLabels = (book: Rulebook): string[] => [0, 3, 6, 9].map((along) => `${monthAt(book, along)} to ${monthAt(book, along + 2)}`);
/** The months of a year's younger half, who are picked least. */
export const lateHalf = (book: Rulebook): string => `${monthAt(book, 6)} to ${monthAt(book, 11)}`;
const quarterOf = (birth: string, book: Rulebook): number => Math.floor(((Number(birth.slice(5, 7)) - book.year_starts + 12) % 12) / 3);
export const BALANCE_NEEDS = 8;
/** Who is found and who gets a trial, by birth quarter and by how they were found. Counts of the club's own choices, never of a child. */
export function balanceOf(prospects: ProspectRow[], triedIds: Set<string>, book: Rulebook): { known: number; quarters: { label: string; found: number; trialled: number }[]; early: number; ways: { label: string; count: number }[] } {
  const known = prospects.filter((row) => row.birth_date);
  const tried = (row: ProspectRow) => row.stage === 'trial' || row.stage === 'signed' || triedIds.has(row.id);
  const quarters = quarterLabels(book).map((label, at) => {
    const here = known.filter((row) => quarterOf(row.birth_date!, book) === at);
    return { label, found: here.length, trialled: here.filter(tried).length };
  });
  const ways = (Object.keys(foundLabel) as FoundThrough[]).map((way) => ({ label: foundLabel[way], count: prospects.filter((row) => row.found_through === way).length })).filter((entry) => entry.count);
  return { known: known.length, quarters, early: quarters[0]!.found + quarters[1]!.found, ways };
}

// Letters -----------------------------------------------------------------------
export const letterLabel = { host: 'Notice to the host club', club: 'Letter to their club', school: 'Letter to their school', parents: 'Letter to the parents', feedback: 'Feedback after a trial' } as const;
export type LetterKind = keyof typeof letterLabel;

export const hostLetter = (academy: string, visit: { kind: string; starts_at: string; host: string; opponent: string | null; age_group: string | null; scout_name: string }): string =>
  [
    'Hello,',
    `We would like to send a scout to your ${[visit.age_group ? underText(visit.age_group).toLowerCase() : null, visit.kind.endsWith('match') ? 'match' : visit.kind === 'school' ? 'football' : 'training'].filter(Boolean).join(' ')}${visit.opponent ? ` against ${visit.opponent}` : ''} on ${momentText(visit.starts_at)}.`,
    `${visit.scout_name} will be there for ${academy}. They will carry photo ID and introduce themselves when they arrive. They won't film, or speak to players or families.`,
    visit.kind === 'academy_match' ? 'Please tell us if the time or place changes.' : "Please let us know whether that's all right. They won't come without your agreement.",
    `Thank you,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');

const noticeLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'age_group' | 'current_club'>, book: Rulebook, to: 'club' | 'school'): string =>
  [
    to === 'club' && player.current_club ? `Hello ${player.current_club},` : 'Hello,',
    `We would like to offer ${player.name} a trial with us, and are giving you ${book.notice_days} days' written notice, as the league's rules ask. The trial would start on [date] and last up to ${book.trial_weeks ?? '[number of]'} weeks.`,
    to === 'club' ? `Thank you for everything you have done to help ${player.name} enjoy the game. They can keep playing for you during the trial.` : "Sessions are outside school hours: [days and times]. If you think a trial would get in the way of school, please tell us. We'd like to get this right.",
    'If you have any questions or worries, please call me.',
    `Thank you,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');
export const schoolLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'age_group' | 'current_club'>, book: Rulebook): string => noticeLetter(academy, player, book, 'school');
export const clubLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'age_group' | 'current_club' | 'registered_with'>, book: Rulebook): string =>
  book.club_first === 'notice' && player.registered_with !== 'academy' ? noticeLetter(academy, player, book, 'club') :
  [
    `Hello${player.current_club ? ` ${player.current_club}` : ''},`,
    `${player.name}, who plays in your ${underText(player.age_group).toLowerCase()} age group, has caught our eye, and we would like your written permission to speak to the family. You have helped the player get this far, so we are asking you first and haven't contacted them.`,
    'If you agree, please reply with the name of the club official giving permission. Please also let the family know we have been in touch, and that we keep a short record of matches we have watched. They can ask to see it, or have it deleted, at any time.',
    'If you would rather talk it through first, please call me.',
    `Thank you,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');

export const parentsLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'trial_ends_on' | 'delete_after'> & { trial_contact: string | null }, limit: number | null, book: Rulebook): string =>
  [
    `Dear parent or carer of ${player.name},`,
    `We have enjoyed watching ${player.name} play and would like to invite them to train with us. It's your family's choice, and there is no harm in saying no.`,
    `What happens: ${player.name} joins in with training${limit ? `, and may play up to ${limit} trial matches` : ' and trial matches'}${player.trial_ends_on ? `, until ${dayText(player.trial_ends_on, true)}` : book.trial_weeks ? `, for up to ${book.trial_weeks} weeks` : ''}. ${player.trial_contact ? `${player.trial_contact} will look after them and is the person to ask about anything.` : 'We will give you the name of one person to ask about anything.'}`,
    'How we decide: more than one coach watches, on more than one day. We look at how they play, learn and get on with others. We take into account that children grow at different times. We will tell you what we decided and why, in person, whatever the answer. We can\'t promise a place.',
    'Before the first session we need: emergency contacts, anything medical we should know, and your agreement.',
    `What we keep: name, age, position, club and notes from matches and training. Only the people who run our recruitment see all of it. We delete it on ${dayText(player.delete_after, true)} unless ${player.name} joins us or we tell you otherwise. You can ask to see it, correct it or have it deleted.`,
    `Yours,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');

export const feedbackLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'look_again_on'> & { feedback: string | null }): string =>
  [
    `Dear ${player.name} and family,`,
    `Thank you for spending time with us. We aren't offering a place just now. We know that's disappointing, and we wanted to tell you properly.`,
    player.feedback?.trim() || '[What went well, and one or two things to work on]',
    `Players develop at different speeds, and this is only about where things are today.${player.look_again_on ? ` We would like to watch ${player.name} again around ${dayText(player.look_again_on, true)}.` : ''} Please keep playing and enjoying it with your club and your friends.`,
    `If you'd like to talk, or if ${player.name} is finding this hard, please call us.`,
    `Yours,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');

/** Bank holidays in England and Wales, worked out so that notice isn't counted from a day the offices are shut. One-off holidays aren't known. */
export function bankHolidays(year: number): string[] {
  const on = (month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
  const firstMonday = (month: number) => [1, 2, 3, 4, 5, 6, 7].map((day) => on(month, day)).find((day) => weekday(day) === 1)!;
  const lastMonday = (month: number) => [25, 26, 27, 28, 29, 30, 31].map((day) => on(month, day)).find((day) => weekday(day) === 1)!;
  // The next working day when a fixed holiday falls on a weekend.
  const moved = (day: string, taken: string[] = []): string => ([0, 6].includes(weekday(day)) || taken.includes(day) ? moved(addDays(day, 1), taken) : day);
  // Easter Sunday, by the anonymous Gregorian method.
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = on(Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
  // Boxing Day keeps its own day when Christmas moves off a Sunday, so the moved Christmas comes second.
  const boxing = weekday(on(12, 26)) === 0 || weekday(on(12, 26)) === 6 ? on(12, 28) : on(12, 26);
  const christmas = moved(on(12, 25), [boxing]);
  return [moved(on(1, 1)), addDays(easter, -2), addDays(easter, 1), firstMonday(5), lastMonday(5), lastMonday(8), christmas, boxing];
}
const isWorkingDay = (day: string): boolean => ![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()) && !bankHolidays(Number(day.slice(0, 4))).includes(day);

/** Six weeks, offered as a starting point for a trial's last day. */
export const trialEnd = (today: string): string => addDays(today, 42);

/** A UK day and clock time as one moment, whatever clock the phone, browser or server runs on. */
export function ukMoment(day: string, time: string): string {
  const asUtc = new Date(`${day}T${time}:00Z`);
  const clock = asUtc.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  return new Date(asUtc.getTime() - (clock === time ? 0 : HOUR)).toISOString();
}

/** Where a concern's case notes are kept. */
export const caseSystem = (book: Rulebook): string => book.case_system ?? 'your case system';
/** Said on the standards page before there is anything to list. */
export const standardsMissing = (book: Rulebook): string => (book.standards_from ? "Choose the academy's level in Settings to see its standards." : `The standards for ${book.name} haven't been added yet.`);
export const bookLabel = (book: Pick<Rulebook, 'nation' | 'name' | 'recruitment_ready'>): string => `${book.nation}: ${book.name}${book.recruitment_ready ? '' : ', recruitment not open yet'}`;
/** Said in place of the whole area when a nation's rules aren't in. */
export const notReadyText = (book: Rulebook): string => `Recruitment isn't open for ${book.nation} yet. Its rules on trials, notice and contacting players haven't been added, and another nation's would be wrong.`;
