import { addDays, dayText } from './rules';

/** Scouting and recruitment: the words, the dates and the next step, shared by the website, the phone and the tests. The database holds the rules themselves. */

export const EARLY_LAST = 9;
/** Under 9s and younger: before anyone can register, so there are no trials, no marks and no name without a parent. */
export const isEarly = (age: string): boolean => Number(age.slice(1)) <= EARLY_LAST;
export const agesFor = (early: boolean): string[] => Array.from({ length: early ? 14 : 10 }, (_, i) => `U${i + (early ? 6 : 10)}`);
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
/** What to do next, in one sentence. */
export function nextFor(row: ProspectRow, reports: ReportRow[], today: string): { text: string; tone: 'plain' | 'warn' | 'bad' } {
  const say = (text: string, tone: 'plain' | 'warn' | 'bad' = 'plain') => ({ text, tone });
  if (row.stage === 'signed') return say('Signed. Add them to their squad in Teams.');
  if (row.stage === 'not_now') return row.look_again_on ? say(`Look again ${row.look_again_on <= today ? 'now' : `on ${dayText(row.look_again_on, true)}`}.`, row.look_again_on <= today ? 'warn' : 'plain') : say('Choose a day to look again. Players grow at different times.');
  if (isEarly(row.age_group)) return say('Invite them to the next open session. No trials or marks at this age.');
  if (row.registered_with === 'academy') return say("Registered with another academy. Don't contact them or their family.", 'bad');
  if (!row.registered_with) return say('Find out where they are registered.', 'warn');
  if (row.stage === 'trial') return row.trial_ends_on && row.trial_ends_on < today ? say('The trial is over. Decide, and give the family feedback.', 'bad') : say(`On trial until ${dayText(row.trial_ends_on)}.`);
  if (watchers(reports) < 2) return say(reports.length === 0 ? 'Send a scout to watch them.' : 'Send a second person to watch them, without sharing the first report.');
  if (row.registered_with === 'grassroots' && !row.club_agreed_on) return row.club_asked_on ? say(`Waiting for their club, asked ${dayText(row.club_asked_on)}.`) : say('Write to their club before you speak to anyone else.');
  if (!row.parents_agreed_on) return say('Speak to their parents or carers.');
  if (!row.registration_checked_on || !row.medical_received_on || !row.decision_explained_on) return say('Finish the checks before a trial.');
  return say('Ready for a trial.');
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
export const NOTICE_HOURS = 72;
export const tellHostBy = (visit: Pick<VisitRow, 'starts_at'>): Date => new Date(new Date(visit.starts_at).getTime() - NOTICE_HOURS * HOUR);
export const momentText = (moment: string | Date): string =>
  new Date(moment).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Whether a scout may go. `act` is true while the club still has something to do. */
export function visitState(visit: VisitRow, now: Date): { text: string; tone: 'plain' | 'good' | 'warn' | 'bad'; act: boolean } {
  if (visit.done_at) return { text: 'Done', tone: 'plain', act: false };
  if (visit.kind === 'club_match') return { text: 'No notice needed', tone: 'good', act: false };
  if (visit.kind === 'academy_match') {
    const by = tellHostBy(visit);
    if (visit.host_told_at && new Date(visit.host_told_at) <= by) return { text: 'Host told', tone: 'good', act: false };
    if (visit.host_agreed_on) return { text: 'Host agreed', tone: 'good', act: false };
    if (visit.host_told_at) return { text: 'Told late: go only if they agree', tone: 'bad', act: true };
    return now <= by ? { text: `Tell them by ${momentText(by)}`, tone: 'warn', act: true } : { text: 'Too late to give notice', tone: 'bad', act: true };
  }
  return visit.host_agreed_on ? { text: 'Host agreed', tone: 'good', act: false } : { text: 'Needs their agreement first', tone: 'warn', act: true };
}
/** What the Scottish FA expects of a scout on the day. */
export const visitManners = [
  'Wear your photo ID, and introduce yourself to a club official when you arrive.',
  "Don't speak to players or their families, before, during or after.",
  "Don't film or take photos.",
  'If a child or parent speaks to you, be polite, say nothing about the player, and tell the head of academy.',
];

// Scouts -----------------------------------------------------------------------
export const talentIdLabel = { none: 'Not started', working: 'Working towards Level 1', level1: 'Level 1 award', level2: 'Level 2 licence', level3: 'Level 3 advanced licence' } as const;
export type TalentId = keyof typeof talentIdLabel;
export const scoutChecks = [
  { key: 'pvg_on', label: 'PVG membership confirmed', short: 'PVG membership' },
  { key: 'references_on', label: 'Two references taken up', short: 'references' },
  { key: 'wellbeing_on', label: 'Child wellbeing training done', short: 'wellbeing training' },
  { key: 'code_on', label: 'Code of conduct signed', short: 'code of conduct' },
] as const;
export type ScoutCheck = (typeof scoutChecks)[number]['key'];
export type ScoutRow = Record<ScoutCheck, string | null> & { talent_id: string; card_ends_on: string | null };
/** What stops someone scouting. The database works out the same thing for itself. */
export function scoutMissing(scout: ScoutRow, today: string): string[] {
  return [
    ...scoutChecks.filter((check) => !scout[check.key]).map((check) => check.short as string),
    ...(scout.talent_id === 'none' ? ['talent ID course'] : []),
    ...(!scout.card_ends_on ? ['ID card'] : scout.card_ends_on < today ? ['ID card renewal'] : []),
  ];
}

// Early years -----------------------------------------------------------------
export const sessionLabel = { open: 'Open session', school: 'School visit', partner: 'With a partner club', festival: 'Festival', mixed_age: 'Grouped by size, not age' } as const;
export type SessionKind = keyof typeof sessionLabel;

// Balance ---------------------------------------------------------------------
export const quarterLabel = ['January to March', 'April to June', 'July to September', 'October to December'] as const;
const quarterOf = (birth: string): number => Math.floor((Number(birth.slice(5, 7)) - 1) / 3);
export const BALANCE_NEEDS = 8;
/** Who is found and who gets a trial, by birth quarter and by how they were found. Counts of the club's own choices, never of a child. */
export function balanceOf(prospects: ProspectRow[], triedIds: Set<string>): { known: number; quarters: { label: string; found: number; trialled: number }[]; early: number; ways: { label: string; count: number }[] } {
  const known = prospects.filter((row) => row.birth_date);
  const tried = (row: ProspectRow) => row.stage === 'trial' || row.stage === 'signed' || triedIds.has(row.id);
  const quarters = quarterLabel.map((label, at) => {
    const here = known.filter((row) => quarterOf(row.birth_date!) === at);
    return { label, found: here.length, trialled: here.filter(tried).length };
  });
  const ways = (Object.keys(foundLabel) as FoundThrough[]).map((way) => ({ label: foundLabel[way], count: prospects.filter((row) => row.found_through === way).length })).filter((entry) => entry.count);
  return { known: known.length, quarters, early: quarters[0]!.found + quarters[1]!.found, ways };
}

// Letters -----------------------------------------------------------------------
export const letterLabel = { host: 'Notice to the host club', club: 'Letter to their club', parents: 'Letter to the parents', feedback: 'Feedback after a trial' } as const;
export type LetterKind = keyof typeof letterLabel;

export const hostLetter = (academy: string, visit: { kind: string; starts_at: string; host: string; opponent: string | null; age_group: string | null; scout_name: string }): string =>
  [
    'Hello,',
    `We would like to send a scout to your ${[visit.age_group ? underText(visit.age_group).toLowerCase() : null, visit.kind.endsWith('match') ? 'match' : visit.kind === 'school' ? 'football' : 'training'].filter(Boolean).join(' ')}${visit.opponent ? ` against ${visit.opponent}` : ''} on ${momentText(visit.starts_at)}.`,
    `${visit.scout_name} will be there for ${academy}. They will carry photo ID and introduce themselves when they arrive. They won't film, or speak to players or families.`,
    visit.kind === 'academy_match' ? 'Please tell us if the time or place changes.' : "Please let us know whether that's all right. They won't come without your agreement.",
    `Thank you,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');

export const clubLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'age_group' | 'current_club'>): string =>
  [
    `Hello${player.current_club ? ` ${player.current_club}` : ''},`,
    `${player.name}, who plays in your ${underText(player.age_group).toLowerCase()} age group, has caught our eye, and we would like your written permission to speak to the family. You have helped the player get this far, so we are asking you first and haven't contacted them.`,
    'If you agree, please reply with the name of the club official giving permission. Please also let the family know we have been in touch, and that we keep a short record of matches we have watched. They can ask to see it, or have it deleted, at any time.',
    'If you would rather talk it through first, please call me.',
    `Thank you,\n[Your name and phone number]\n${academy}`,
  ].join('\n\n');

export const parentsLetter = (academy: string, player: Pick<ProspectRow, 'name' | 'trial_ends_on' | 'delete_after'> & { trial_contact: string | null }, limit: number | null): string =>
  [
    `Dear parent or carer of ${player.name},`,
    `We have enjoyed watching ${player.name} play and would like to invite them to train with us. It's your family's choice, and there is no harm in saying no.`,
    `What happens: ${player.name} joins in with training${limit ? `, and may play up to ${limit} trial matches` : ' and trial matches'}${player.trial_ends_on ? `, until ${dayText(player.trial_ends_on, true)}` : ''}. ${player.trial_contact ? `${player.trial_contact} will look after them and is the person to ask about anything.` : 'We will give you the name of one person to ask about anything.'}`,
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

/** Six weeks, offered as a starting point for a trial's last day. */
export const trialEnd = (today: string): string => addDays(today, 42);

/** A UK day and clock time as one moment, whatever clock the phone, browser or server runs on. */
export function ukMoment(day: string, time: string): string {
  const asUtc = new Date(`${day}T${time}:00Z`);
  const clock = asUtc.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  return new Date(asUtc.getTime() - (clock === time ? 0 : HOUR)).toISOString();
}
