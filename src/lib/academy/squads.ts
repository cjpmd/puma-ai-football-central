import { readTable } from '@/lib/tracker-file';
import { addDays, dayText } from './rules';

/** Teams, fixtures, call-ups and the end of the year: the words and sums, free of any screen, for the website and the phone alike. */

export const GAME_FORMATS = ['4-a-side', '5-a-side', '7-a-side', '9-a-side', '11-a-side'] as const;
export const AGE_GROUPS = Array.from({ length: 17 }, (_, at) => `U${at + 5}`);
export const teamRoleLabel: Record<string, string> = { team_manager: 'Manager', team_assistant_manager: 'Assistant manager', team_coach: 'Coach' };
export const TEAM_ROLES = ['team_manager', 'team_assistant_manager', 'team_coach'] as const;
export const ageOf = (group: string | null | undefined): number | null => {
  const found = /\d{1,2}/.exec(group ?? '');
  return found ? Number(found[0]) : null;
};

export const fixtureKinds = ['fixture', 'friendly', 'tournament', 'festival', 'training', 'social', 'fundraising'] as const;
export type FixtureKind = (typeof fixtureKinds)[number];
export const kindLabel: Record<string, string> = { fixture: 'Match', match: 'Match', friendly: 'Friendly', tournament: 'Tournament', festival: 'Festival', training: 'Training', social: 'Social', fundraising: 'Fundraising', trip: 'Trip' };
export const isGame = (kind: string): boolean => ['fixture', 'match', 'friendly'].includes(kind);
/** Everything but training, socials and fundraisers counts as playing. */
export const isPlaying = (kind: string): boolean => !['training', 'social', 'fundraising', 'trip'].includes(kind);

interface Told { type: string; title: string; opponent: string | null }
/** "v Rovers", or what a training session or festival is called. */
export const eventName = ({ type, title, opponent }: Told): string => (isGame(type) && opponent ? `v ${opponent}` : title || kindLabel[type] || 'Event');
/** The title saved with it, as the calendar's own form writes one. */
export const titleFor = (kind: FixtureKind, opponent: string | null, title: string | null): string => title?.trim() || (isGame(kind) ? (opponent?.trim() ? `vs ${opponent.trim()}` : 'Match') : kindLabel[kind]!);

export interface Commitment extends Told { team: string; date: string; startTime: string | null; endTime: string | null }
interface Moment { date: string; type: string; startTime: string | null; endTime: string | null }
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const span = (event: Moment): [number, number] | null => {
  if (!event.startTime) return null;
  const from = minutes(event.startTime);
  const to = event.endTime ? minutes(event.endTime) : 0;
  return [from, to > from ? to : from + (isPlaying(event.type) ? 120 : 90)];
};
/** What a coach should know before asking for a player: something at the same time, or playing the day before or after. Said, never blocked. */
export function clashesWith(event: Moment, commitments: Commitment[]): { text: string; sameTime: boolean }[] {
  const here = span(event);
  return commitments.flatMap((other) => {
    const what = `${other.team} ${eventName(other)}`;
    if (event.type === 'trip') return [{ text: `${what} on ${dayText(other.date)}`, sameTime: false }];
    if (other.date === event.date) {
      const there = span(other);
      const over = !here || !there || (here[0] < there[1] && there[0] < here[1]);
      return [{ text: `${what} ${over ? 'at the same time' : 'the same day'}${other.startTime ? `, ${other.startTime}` : ''}`, sameTime: over && !!here && !!there }];
    }
    if (!isPlaying(event.type) || !isPlaying(other.type)) return [];
    if (other.date === addDays(event.date, -1)) return [{ text: `${what} the day before`, sameTime: false }];
    if (other.date === addDays(event.date, 1)) return [{ text: `${what} the day after`, sameTime: false }];
    return [];
  });
}

export const callUpLabel: Record<string, string> = { asked: 'Waiting for an answer', agreed: 'Agreed', declined: 'Not this time' };

// A season's list ---------------------------------------------------------------
export interface SquadChoice { id: string; name: string; ageGroup: string | null }
export interface FixtureRow {
  line: number;
  teamId: string | null;
  kind: FixtureKind;
  opponent: string | null;
  title: string | null;
  date: string | null;
  startTime: string | null;
  meetTime: string | null;
  place: string | null;
  home: boolean | null;
  problems: string[];
}
const headings = {
  squad: /^(squad|team|age ?group|age|our team|side)$/,
  date: /^(match |fixture )?(date|day)$/,
  time: /^(ko|k\.?o\.?|kick ?-?off( time)?|(start |match )?time|start)$/,
  meet: /^(meet|meeting|arrival|arrive)( time)?$/,
  opponent: /^(opponent|opponents|opposition|against|versus|vs?\.?|fixture|match|away team)$/,
  home: /^(home ?(\/|or) ?away|h ?\/ ?a|home|ha)$/,
  place: /^(venue|place|location|ground|pitch|where)$/,
  kind: /^(type|competition|kind|event)$/,
} as const;
type Heading = keyof typeof headings;
const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A date as people in Britain write one: the day first. Without a year it is the next one to come. */
export function readDay(cell: string, today: string): string | null {
  const text = cell.toLowerCase().replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b\.?,?/g, '').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  let year: number | null = null, month: number, day: number;
  let found = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (found) [year, month, day] = [Number(found[1]), Number(found[2]), Number(found[3])];
  else if ((found = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(text))) [day, month, year] = [Number(found[1]), Number(found[2]), found[3] ? Number(found[3]) : null];
  else if ((found = /^(\d{1,2})[ -]([a-z]{3})[a-z]*\.?(?:[ -](\d{2}|\d{4}))?$/.exec(text))) [day, month, year] = [Number(found[1]), months.indexOf(found[2]!) + 1, found[3] ? Number(found[3]) : null];
  else return null;
  if (year !== null && year < 100) year += 2000;
  const write = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (year === null) {
    year = Number(today.slice(0, 4));
    if (write(year) < today) year += 1;
  }
  const real = new Date(Date.UTC(year, month - 1, day));
  return real.getUTCMonth() === month - 1 && real.getUTCDate() === day ? write(year) : null;
}
export function readTime(cell: string): string | null {
  const found = /^(\d{1,2})(?:[:.h](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/.exec(cell.toLowerCase().trim());
  if (!found || (!found[2] && !found[3])) return null;
  let hour = Number(found[1]);
  if (found[3]?.startsWith('p') && hour < 12) hour += 12;
  if (found[3]?.startsWith('a') && hour === 12) hour = 0;
  const minute = Number(found[2] ?? 0);
  return hour < 24 && minute < 60 ? `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` : null;
}
const kindIn = (text: string): FixtureKind => {
  const said = text.toLowerCase();
  return /friendly/.test(said) ? 'friendly' : /tournament|cup day/.test(said) ? 'tournament' : /festival/.test(said) ? 'festival' : /training|session/.test(said) ? 'training' : /social/.test(said) ? 'social' : /fundrais/.test(said) ? 'fundraising' : 'fixture';
};
const same = (a: string, b: string) => a.toLowerCase().replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The squad a line is for, by its name and then by its age when only one squad has it. */
function squadIn(cell: string, squads: SquadChoice[]): string | null {
  const named = squads.find((squad) => same(squad.name, cell));
  if (named) return named.id;
  const age = ageOf(cell);
  const aged = squads.filter((squad) => age !== null && ageOf(squad.ageGroup ?? squad.name) === age);
  return aged.length === 1 ? aged[0]!.id : null;
}

/** Reads a list pasted from a spreadsheet, or saved from one. Every line comes back, with what is wrong with it said beside it. */
export function readFixtures(text: string, squads: SquadChoice[], only: string, today: string): { rows: FixtureRow[]; problem: string | null } {
  const table = readTable(text);
  const plain = (cell: string) => cell.toLowerCase().replace(/\s+/g, ' ').trim();
  const find = (row: string[]) => {
    const at: Partial<Record<Heading, number>> = {};
    row.forEach((cell, index) => {
      for (const key of Object.keys(headings) as Heading[]) if (at[key] === undefined && headings[key].test(plain(cell))) { at[key] = index; break; }
    });
    return at;
  };
  const top = table.slice(0, 15).findIndex((row) => { const at = find(row); return at.date !== undefined && Object.keys(at).length >= 2; });
  if (top < 0) return { rows: [], problem: 'The first line needs headings, such as Squad, Date, Time, Opponent, Home or away, Venue.' };
  const at = find(table[top]!);
  if (!only && at.squad === undefined) return { rows: [], problem: 'Add a Squad column, or choose which squad the list is for.' };
  const rows = table.slice(top + 1).map((cells, index): FixtureRow => {
    const read = (key: Heading) => (at[key] === undefined ? '' : (cells[at[key]!] ?? '').trim());
    const problems: string[] = [];
    let opponent = read('opponent').replace(/^(v|vs|versus)\.?\s+/i, '');
    // "Rovers (A)" says it all in one cell.
    const tail = /\s*\((h|a|home|away)\)$/i.exec(opponent);
    if (tail) opponent = opponent.slice(0, tail.index);
    const side = (read('home') || tail?.[1] || '').toLowerCase();
    const kind = kindIn(`${read('kind')} ${at.kind === undefined ? opponent : ''}`);
    const teamId = only || squadIn(read('squad'), squads);
    const date = readDay(read('date'), today);
    const startTime = read('time') ? readTime(read('time')) : null;
    if (!teamId) problems.push(read('squad') ? `No single squad matches "${read('squad').slice(0, 30)}"` : 'Which squad?');
    if (!date) problems.push(read('date') ? `"${read('date').slice(0, 30)}" isn't a date` : 'No date');
    else if (date < today) problems.push('That day has gone');
    else if (date > addDays(today, 800)) problems.push('That date is more than two years away');
    if (read('time') && !startTime && !/^(tbc|tba|-)$/i.test(read('time'))) problems.push(`"${read('time').slice(0, 20)}" isn't a time`);
    if (isGame(kind) && !opponent) problems.push('No opponent');
    const game = isGame(kind);
    return {
      line: top + index + 2, teamId, kind, opponent: game && opponent ? opponent.slice(0, 120) : null, title: game ? null : opponent.slice(0, 200) || null, date, startTime, meetTime: read('meet') ? readTime(read('meet')) : null,
      place: read('place').slice(0, 300) || null, home: !game ? null : /^h/.test(side) ? true : /^a/.test(side) ? false : null, problems,
    };
  });
  return rows.length > 500 ? { rows: [], problem: 'That is more than 500 lines. Add it in parts.' } : { rows, problem: rows.length === 0 ? 'There is nothing under the headings.' : null };
}
export const fixturesExample = 'Squad\tDate\tTime\tOpponent\tHome or away\tVenue\nU13\t14/08/2027\t10:30\tRovers\tHome\tMain pitch\nU14\t15/08/2027\t11:00\tCity\tAway\tCity Park';

/** "24 moving, 3 staying, 1 leaving, 2 to decide" */
export function moveWords(players: { what: string }[]): string {
  const count = (what: string) => players.filter((player) => player.what === what).length;
  const parts = [[count('move'), 'moving'], [count('stay'), 'staying'], [count('leave'), 'leaving'], [count('choose'), 'to decide']] as const;
  return parts.filter(([n]) => n > 0).map(([n, word]) => `${n} ${word}`).join(', ') || 'No players yet';
}
