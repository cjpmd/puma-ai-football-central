import { readTable } from '@/lib/tracker-file';
import { readDay } from './squads';
import { addDays } from './rules';
import { toCsv } from './standards';
import type { TrainingSession } from './curriculum';

/** Who came, what each week is for, bringing in a squad, notices and the report: the words and sums, free of any screen. */

// Who came ------------------------------------------------------------------
/** General on purpose. An illness or an injury is for the physio, never for a register. */
export const whyLabel = { told_us: 'Let us know', school: 'School', other_team: 'With another team', not_available: 'Not available', no_word: "Didn't hear" } as const;
export type Why = keyof typeof whyLabel;
export const whys = Object.keys(whyLabel) as [Why, ...Why[]];
export interface RegisterPlayer { id: string; name: string; number: number; squad: string; came: boolean | null; why: Why | null; reply: 'going' | 'not_going' | null }
export interface Register {
  event: string; team: string; title: string; day: string; startTime: string | null; minutes: number; takenBy: string | null; takenAt: string | null;
  players: RegisterPlayer[];
  staff: { id: string; name: string; came: boolean }[];
}
/** What the boxes start as: what was saved, or everyone except those who said they couldn't make it. */
export const startsTicked = (player: Pick<RegisterPlayer, 'came' | 'reply'>): boolean => player.came ?? player.reply !== 'not_going';

type Went = { eventId: string; playerId: string };
/** Who was there, from replies and from registers. A register always wins over a reply. */
export function whoWent(replied: Went[], registers: { event_id: string; player_id: string; came: boolean }[]): Went[] {
  const key = (event: string, player: string) => `${event}:${player}`;
  const said = new Set(registers.map((row) => key(row.event_id, row.player_id)));
  return [...replied.filter((row) => !said.has(key(row.eventId, row.playerId))), ...registers.filter((row) => row.came).map((row) => ({ eventId: row.event_id, playerId: row.player_id }))];
}

// What each week is for -------------------------------------------------------
export interface WeekPlan { teamId: string; weekOn: string; focus: string | null; topics: string[] }
/** The Monday of the week a day is in. */
export function weekOf(day: string): string {
  const at = new Date(`${day}T12:00:00`).getDay();
  return addDays(day, -((at + 6) % 7));
}
export const weeksFrom = (first: string, count: number): string[] => Array.from({ length: count }, (_, at) => addDays(weekOf(first), at * 7));
export interface Week<T extends TrainingSession = TrainingSession> {
  weekOn: string;
  focus: string | null;
  /** Planned, and whether a session that has happened covered it. */
  planned: { id: string; done: boolean }[];
  /** Covered without being planned. Nothing is wrong with that. */
  extra: string[];
  sessions: T[];
}
export function weeksOf<T extends TrainingSession>(weeks: string[], plans: WeekPlan[], sessions: T[], today: string): Week<T>[] {
  return weeks.map((weekOn) => {
    const plan = plans.find((entry) => entry.weekOn === weekOn);
    const held = sessions.filter((session) => weekOf(session.day) === weekOn).sort((one, two) => one.day.localeCompare(two.day) || (one.startTime ?? '').localeCompare(two.startTime ?? ''));
    const covered = new Set(held.filter((session) => session.day <= today).flatMap((session) => session.topics));
    const planned = plan?.topics ?? [];
    return { weekOn, focus: plan?.focus ?? null, planned: planned.map((id) => ({ id, done: covered.has(id) })), extra: [...covered].filter((id) => !planned.includes(id)), sessions: held };
  });
}

// Bringing in a squad ---------------------------------------------------------
export interface SquadRow { line: number; name: string; born: string | null; number: number | null; goalkeeper: boolean; /** Left out until put right. */ problems: string[]; /** Worth a look, and still added. */ notes: string[] }
const heads = { name: /^(full |player('?s)? ?)?name$|^player$/, first: /^(first|fore|given) ?name$/, last: /^(last|sur|family) ?-?name$|^surname$/, born: /birth|^d\.?o\.?b\.?$|^born$/, number: /^(squad |shirt )?(no\.?|number|#)$/, position: /^position|^goalkeeper$|^gk$/ } as const;
export const squadExample = 'Name\tDate of birth\tNumber\tPosition\nAlex Example\t14/03/2014\t1\tGoalkeeper\nSam Sample\t02/09/2014\t7\tMidfield';
const plain = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/** Reads a list of players pasted from a spreadsheet. Every line comes back, with what is wrong with it beside it. */
export function readSquad(text: string, here: { name: string; number: number }[], today: string): { rows: SquadRow[]; problem: string | null } {
  const table = readTable(text);
  const find = (cells: string[]) => Object.fromEntries((Object.keys(heads) as (keyof typeof heads)[]).map((key) => [key, cells.findIndex((cell) => heads[key].test(plain(cell)))])) as Record<keyof typeof heads, number>;
  const top = table.slice(0, 15).findIndex((cells) => { const at = find(cells); return at.born >= 0 && (at.name >= 0 || at.first >= 0); });
  if (top < 0) return { rows: [], problem: 'The first line needs headings: Name and Date of birth, and if you have them Number and Position.' };
  const at = find(table[top]!);
  const taken = new Set(here.map((player) => player.number));
  const names = new Set(here.map((player) => plain(player.name)));
  const seen = new Set<string>();
  const rows = table.slice(top + 1).map((cells, index): SquadRow => {
    const read = (key: keyof typeof heads) => (at[key] < 0 ? '' : (cells[at[key]] ?? '').replace(/\s+/g, ' ').trim());
    const name = read('name') || [read('first'), read('last')].filter(Boolean).join(' ');
    // Without a year readDay would choose the next one, so a birthday has to say it.
    const born = /\d{4}|[/. -]\d{2}$/.test(read('born')) ? readBirthday(read('born'), today) : null;
    const said = /^\d{1,3}$/.test(read('number')) ? Number(read('number')) : null;
    const problems: string[] = [];
    const notes: string[] = [];
    if (!name) problems.push('No name');
    else if (name.length > 120) problems.push('That name is too long');
    if (!born) problems.push(read('born') ? `"${read('born').slice(0, 30)}" isn't a full date of birth` : 'No date of birth');
    else if (born > addDays(today, -3 * 365) || born < addDays(today, -60 * 365)) problems.push('Check the date of birth');
    const key = `${plain(name)}|${born}`;
    if (name && born && seen.has(key)) problems.push('In the list twice');
    seen.add(key);
    if (name && names.has(plain(name))) notes.push('This name is in the squad already. They are added only if the birthday is different');
    const number = said !== null && said >= 1 && !taken.has(said) ? said : null;
    if (number !== null && !problems.length) taken.add(number);
    if (number === null) notes.push(said === null ? 'Gets the next free number' : `Number ${said} is taken, so they get the next free one`);
    return { line: top + index + 2, name, born, number, goalkeeper: /goal ?keeper|^gk$|^g$|^yes$/i.test(read('position')), problems, notes };
  });
  if (rows.length > 60) return { rows: [], problem: 'That is more than 60 players. Add one squad at a time.' };
  return { rows, problem: rows.length === 0 ? 'There is nobody under the headings.' : null };
}
/** "02/09/14" is 2014, never 2114, and a spreadsheet's "02/09/85" is 1985. */
function readBirthday(text: string, today: string): string | null {
  const day = readDay(text, today);
  return day && day > today ? `${Number(day.slice(0, 4)) - 100}${day.slice(4)}` : day;
}

// Notices -----------------------------------------------------------------
export const audienceWords = { families: 'Players and families', staff: 'Staff', everyone: 'Players, families and staff' } as const;
export type NoticeAudience = keyof typeof audienceWords;
export const audiences = Object.keys(audienceWords) as [NoticeAudience, ...NoticeAudience[]];
export interface Notice { id: string; academy: string; title: string; body: string; link: string | null; agree: boolean; from: string; sentAt: string; readAt: string | null; agreedAt: string | null }
export interface SentNotice { id: string; audience: NoticeAudience; title: string; body: string; link: string | null; agree: boolean; from: string; sentAt: string; takenDown: boolean; squads: string[]; people: number; reached: number; agreed: number }
/** Still asks something of this person: to be opened, or for a yes. */
export const noticeWaits = (notice: Pick<Notice, 'readAt' | 'agree' | 'agreedAt'>): boolean => !notice.readAt || (notice.agree && !notice.agreedAt);
export const reachedText = (notice: SentNotice): string => `${notice.reached} of ${notice.people} reached${notice.agree ? `, ${notice.agreed} agreed` : ''}`;
export interface Reached { key: string; name: string; squad: string | null; linked: boolean; read: boolean; agreed: boolean }
/** Who is still to hear, and who can't, because nobody in the family is on Origin. */
export function stillToHear(rows: Reached[], agree: boolean): { waiting: Reached[]; unlinked: Reached[] } {
  return { waiting: rows.filter((row) => row.linked && !(agree ? row.agreed : row.read)), unlinked: rows.filter((row) => !row.linked) };
}

// The report ------------------------------------------------------------------
export interface SquadReport {
  id: string; name: string; age: number | null; players: number; sessions: number; registers: number; came: number; listed: number; training_minutes: number; two_staff: number; matches: number; topics: number; covered: number;
  reviewed: number; reviewed_with_parent: number;
}
export interface Report { from: string; to: string; squads: SquadReport[]; injuries: { injuries: number; daysMissed: number } | null }
export const share = (part: number, whole: number): string => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : 'None yet');
/** Training a week for a squad, from its registers. A session nobody took a register for is not in it, and the page says how many that is. */
export const hoursEach = (squad: SquadReport, from: string, to: string): string => {
  const weeks = Math.max(1, (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1) / 7;
  return squad.registers ? `${(squad.training_minutes / 60 / Math.max(1, weeks)).toFixed(1)} h` : 'None yet';
};
export const reportLines = (squad: SquadReport, { from, to }: Pick<Report, 'from' | 'to'>): [string, string][] => [
  ['Players', String(squad.players)],
  ['Training sessions', String(squad.sessions)],
  ['With a register', `${squad.registers} of ${squad.sessions}`],
  ['Training a week', hoursEach(squad, from, to)],
  ['Attendance', share(squad.came, squad.listed)],
  ['Sessions with two or more staff', squad.registers ? `${squad.two_staff} of ${squad.registers}` : 'None yet'],
  ['Matches', String(squad.matches)],
  ['Curriculum worked on', squad.topics ? `${squad.covered} of ${squad.topics}` : 'No list yet'],
  ['Players reviewed', `${squad.reviewed} of ${squad.players}`],
  ['Reviewed with a parent', `${squad.reviewed_with_parent} of ${squad.players}`],
];
export const injuryText = (report: Report): string =>
  report.injuries ? `${report.injuries.injuries} new injuries, ${report.injuries.daysMissed} days missed across the academy.` : 'Fewer than five players were injured, so no number is shown. It could point to somebody.';
export const reportCsv = (report: Report): string => {
  const labels = report.squads[0] ? reportLines(report.squads[0], report).map(([label]) => label) : [];
  return toCsv([['Squad', ...labels], ...report.squads.map((squad) => [squad.name, ...reportLines(squad, report).map(([, value]) => value)]), [], ['From', report.from], ['To', report.to], ['Injuries', injuryText(report)]]);
};
