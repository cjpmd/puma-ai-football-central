import { z } from 'zod/v4';
import type { Json } from '@/integrations/supabase/types';
import { id, refuse } from '@/lib/academy/phone/kit';
import { ask, form, maybe, press, row, screen, section, tag, words, type Art, type Done, type Row, type Screen } from '@/lib/academy/phone/screen';
import { addDays, dayText } from '@/lib/academy/rules';
import { apiError } from '@/lib/api-route';
import { addUp, thirds } from '@/lib/ground';
import { comparable, kilometres, mediaProblem, SHORT, usualRange, type TeamMedia } from '@/lib/media';
import { shareButtons, squadOf, to, type Asking, type Squad } from '@/lib/media-phone.server';
import { DEMO_NOTE, isDemo } from '@/lib/playerdata';
import { bringDetail } from '@/lib/playerdata.server';

/**
 * The performance screens: a match report, every player, the team's week, one player, their heat map, players together, two choices side by side, and a family's own page.
 * Described once here, and drawn by the phone (`expo/components/academy/Art.tsx`) and the website (`src/components/media/Art.tsx`) alike.
 * A player is only ever put beside their own usual. Nobody is ranked, and nothing is called good or bad.
 */
const Squares = z.object({ player: z.string(), part: z.number(), squares: z.array(z.number()) });
const Report = z.object({
  id: z.string(), team: z.string(), match: z.boolean(), fromPlayerData: z.boolean(), wanted: z.boolean(), ground: z.enum(['here', 'waiting', 'no_pitch', 'none']), positionsOn: z.boolean(),
  spells: z.array(z.object({ part: z.number(), minutes: z.number() })),
  event: z.object({ opponent: z.string().nullable(), scored: z.string().nullable(), conceded: z.string().nullable(), two: z.boolean().nullable() }).nullable(),
  players: z.array(z.object({ id: z.string(), bands: z.array(z.number()).nullable(), pace: z.array(z.number()).nullable(), mayPosition: z.boolean(), position: z.string().nullable() })),
  squares: z.array(Squares),
  pairs: z.array(z.object({ one: z.string(), two: z.string(), part: z.number(), seconds: z.number(), apart: z.number() })),
  questions: z.array(z.object({ player: z.string(), question: z.string(), askedBy: z.string(), answer: z.string().nullable(), answeredBy: z.string().nullable() })),
});
type Report = z.infer<typeof Report>;
type Session = TeamMedia['sessions'][number];
type Numbers = Session['rows'][number];

const must = <T>({ data, error }: { data: T; error: { message: string; code?: string } | null }): T => { if (error) throw error.message.includes('not_allowed') ? new Error('not_allowed') : mediaProblem(error); return data; };
const uuid = (value: string | undefined): string => { const found = z.uuid().safeParse(value); if (!found.success) throw apiError(404, 'Not found'); return found.data; };

// ---- What is measured ----
const metres = (value: number) => `${Math.round(value).toLocaleString('en-GB')} m`;
interface Measure { key: string; label: string; many: string; of: (row: Partial<Numbers>) => number | null; text: (value: number) => string }
const number = (value: unknown): number | null => (typeof value === 'number' ? value : null);
const DISTANCE: Measure = { key: 'distance', label: 'Distance', many: 'distance', of: (entry) => number(entry.distance), text: kilometres };
const HIGH: Measure = { key: 'highSpeed', label: 'High speed', many: 'high speed', of: (entry) => number(entry.highSpeed), text: metres };
const SPRINTS: Measure = { key: 'sprints', label: 'Sprints', many: 'sprints', of: (entry) => number(entry.sprints), text: (value) => String(Math.round(value)) };
const TOP: Measure = { key: 'topSpeed', label: 'Top speed', many: 'top speed', of: (entry) => number(entry.topSpeed), text: (value) => `${value.toFixed(1)} km/h` };
const MINUTE: Measure = { key: 'minute', label: 'A minute', many: 'distance a minute', of: ({ distance, minutes }) => (typeof distance === 'number' && typeof minutes === 'number' && minutes >= 5 ? distance / minutes : null), text: metres };

const mean = (values: number[]): number | null => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const known = (values: (number | null)[]): number[] => values.filter((value): value is number => value !== null);
type Usual = NonNullable<ReturnType<typeof usualRange>>;
/** Where this time falls on a line whose middle third is the usual. */
function spot(value: number, { from, to: upTo }: Usual): NonNullable<Art['range']> {
  const wide = Math.max(upTo - from, Math.abs(upTo) * 0.02, 0.1);
  return { from: 0.34, to: 0.66, at: Math.round(Math.min(0.96, Math.max(0.03, 0.34 + ((value - from) / wide) * 0.32)) * 1000) / 1000 };
}
/** "6.1 to 7.8 km": a unit both ends share is said once. */
const between = (usual: Usual, { text }: Measure) => { const [from = '', unit = ''] = text(usual.from).split(' '); const upTo = text(usual.to); return `${unit && upTo.endsWith(` ${unit}`) ? from : text(usual.from)} to ${upTo}`; };
/** "Fewer sprints", but "less distance". */
const comparedWords = (said: Usual['words'], measure: Measure) => capital(said === 'less than usual' && measure.key === 'sprints' ? 'fewer sprints than usual' : said.replace(' than', ` ${measure.many} than`));
const demoNote = (team: string) => isDemo(team) && section(null, [], { note: DEMO_NOTE });
const capital = (line: string) => line.charAt(0).toUpperCase() + line.slice(1);
/** A player's own usual, from their other sessions like this one. */
function usualOf(sessions: readonly Session[], session: Session, player: string, { of }: Measure): { value: number | null; usual: Usual | null; short: boolean } {
  const mine = session.rows.find((entry) => entry.player === player);
  const value = mine ? of(mine) : null;
  if (!mine || value === null) return { value, usual: null, short: false };
  const others = sessions.flatMap((other) => { const theirs = other.id !== session.id ? other.rows.find((entry) => entry.player === player) : undefined; return theirs && comparable({ ...other, minutes: theirs.minutes }, { ...session, minutes: mine.minutes }) ? [of(theirs)] : []; });
  return { value, usual: usualRange(value, known(others)), short: typeof mine.minutes === 'number' && mine.minutes < SHORT };
}
/** Outfield players who were on for most of it: the only ones a team's average is fair to. */
function regulars(session: Session): Numbers[] {
  const field = session.rows.filter((entry) => !entry.keeper);
  const most = Math.max(...known(field.map((entry) => number(entry.minutes))), 0);
  return field.filter((entry) => typeof entry.minutes !== 'number' || entry.minutes >= most * 0.75);
}
const average = (session: Session, { of }: Measure): number | null => mean(known(regulars(session).map(of)));
function teamUsual(sessions: readonly Session[], session: Session, measure: Measure) {
  const value = average(session, measure);
  return { value, usual: value === null ? null : usualRange(value, known(sessions.filter((other) => other.id !== session.id && comparable(other, session)).map((other) => average(other, measure)))) };
}

// ---- One session, and the squad it belongs to ----
async function open(asking: Asking, thing: string | undefined) {
  const report = Report.parse(must(await asking.supabase.rpc('open_tracker_report', { p_session: uuid(thing) })));
  const squad = await squadOf(asking, report.team);
  const session = squad.media.sessions.find((entry) => entry.id === report.id);
  if (!session) throw apiError(404, "These numbers aren't here any more");
  const shirt = (player: string) => squad.media.players.find((entry) => entry.id === player)?.number ?? null;
  const order = (a: string, b: string) => (shirt(a) ?? 999) - (shirt(b) ?? 999) || squad.nameOf(a).localeCompare(squad.nameOf(b));
  return { report, squad, session, shirt, rows: [...session.rows].sort((a, b) => order(a.player, b.player)), when: dayText(session.day, true) };
}
type Opened = Awaited<ReturnType<typeof open>>;
const partNames = (parts: number): string[] => (parts === 2 ? ['First half', 'Second half'] : Array.from({ length: parts }, (_, at) => `Part ${at + 1}`));
const partsIn = (squares: readonly { part: number }[]): number => Math.max(0, ...squares.map(({ part }) => part));
/** "Defender Right" is how a position is kept; "right defender" is how it is said. */
const positionText = (position: string | null): string | null => { const [role, ...side] = (position ?? '').toLowerCase().split(' '); return role ? words([...side, role].join(' ').replace('centre striker', 'striker')) : null; };
const playersWithGround = ({ report, rows }: Opened) => rows.map((entry) => entry.player).filter((player) => report.squares.some((one) => one.player === player));

const THIRDS = ['attacking', 'middle', 'defending'];
/** A heat map for the whole match and for each half. */
function heat(title: string, squares: readonly { part: number; squares: number[] }[], name: string, extras: { note?: string; buttons?: Parameters<typeof section>[2] extends infer T ? T extends { buttons?: infer B } ? B : never : never } = {}) {
  const parts = partsIn(squares);
  const names = partNames(parts);
  const draw = (on: number, grids: number[][]): Art => {
    const grid = addUp(grids);
    const share = thirds(grid);
    return { kind: 'heat', on, heat: { squares: grid, thirds: true }, words: `Heat map of a football pitch. ${name} spent ${share.map((part, at) => `${part}% of the time in the ${THIRDS[at]} third`).join(', ')}.` };
  };
  const choices = parts > 1 ? ['Whole match', ...names] : undefined;
  return section(title, [], {
    ...(choices ? { tabs: choices } : {}), note: extras.note ?? null, buttons: extras.buttons ?? [],
    art: [draw(0, squares.map((one) => one.squares)), ...(choices ? names.map((_, at) => draw(at + 1, squares.filter(({ part }) => part === at + 1).map((one) => one.squares))) : [])],
  });
}

// ---- 1. The match report ----
async function reportScreen(asking: Asking, thing: string): Promise<Screen> {
  const opened = await open(asking, thing);
  const { report, squad: { media, name, nameOf }, session, rows } = opened;
  const { value, usual } = teamUsual(media.sessions, session, DISTANCE);
  const many = regulars(session).length;
  const facts = [HIGH, SPRINTS, MINUTE].flatMap((measure) => { const each = average(session, measure); return each === null ? [] : [{ value: measure.text(each), label: measure.key === 'sprints' ? 'Sprints each' : measure.key === 'minute' ? 'Every minute' : measure.label }]; });
  const changed = rows.flatMap((entry) => {
    const found = [HIGH, DISTANCE, SPRINTS].map((measure) => ({ measure, ...usualOf(media.sessions, session, entry.player, measure) })).find(({ usual: range, short }) => range && !short && range.words !== 'about usual');
    return found ? [row(entry.player, nameOf(entry.player), { lines: [`${comparedWords(found.usual!.words, found.measure)}: ${found.measure.text(found.value!)}`], buttons: [to('Open', 'track', `${session.id}:${entry.player}`)] })] : [];
  });
  const everUsual = rows.some((entry) => usualOf(media.sessions, session, entry.player, DISTANCE).usual);
  const score = report.event && !report.event.two && report.event.scored !== null && report.event.conceded !== null ? { us: Number(report.event.scored), them: Number(report.event.conceded) } : null;
  const result = score ? `${score.us > score.them ? 'won' : score.us < score.them ? 'lost' : 'drew'} ${score.us}–${score.them}` : null;
  const withGround = playersWithGround(opened);
  const keepers = new Set(rows.filter((entry) => entry.keeper).map((entry) => entry.player));
  const missing = report.players.some((player) => player.mayPosition && !withGround.includes(player.id));
  return screen(session.label, [
    value !== null && section(null, [], { art: [
      { kind: 'big', big: { value: (value / 1000).toFixed(1), unit: 'km', label: 'Average distance', said: usual ? capital(usual.words) : '' }, ...(usual ? { range: spot(value, usual), note: `This team's usual is ${between(usual, DISTANCE)}` } : { note: `A usual range shows once there are six ${report.match ? 'matches' : 'sessions'} like this.` }), words: `Average distance ${kilometres(value)}.${usual ? ` ${capital(usual.words)}. This team's usual is ${between(usual, DISTANCE)}.` : ''}` },
      facts.length > 0 && { kind: 'facts', facts, words: facts.map((fact) => `${fact.label}: ${fact.value}`).join('. ') },
    ], note: `Averages for the ${many} outfield ${many === 1 ? 'player' : 'players'} on for most of it.` }),
    pace(opened),
    section('Different from their usual', changed, { empty: everUsual ? 'Everybody was about their usual.' : `This starts once a player has six ${report.match ? 'matches' : 'sessions'} with numbers.` }),
    withGround.length > 0 && heat('Where the team played', report.squares.filter((one) => !keepers.has(one.player)), 'The team', { note: `From ${withGround.length} ${withGround.length === 1 ? 'player' : 'players'} with a yes to heat maps, without the goalkeeper. Brighter means more time.`, buttons: [withGround.length > 1 && to('Put players together', 'together', session.id), withGround.length > 2 && to('Compare two choices', 'compare', session.id)] }),
    report.match && report.positionsOn && withGround.length === 0 && section('Where the team played', [], { empty: !report.fromPlayerData ? "Heat maps need the club's PlayerData to be connected. A file only has totals." : report.wanted || report.ground === 'waiting' ? 'PlayerData is still preparing the positions. Open this again in a minute or two.' : report.ground === 'no_pitch' ? "PlayerData didn't know which pitch this was on, so there are no heat maps." : report.players.some((player) => player.mayPosition) ? 'PlayerData had no positions for this match.' : 'No family has said yes to heat maps yet.' }),
    demoNote(report.team),
  ], {
    detail: words(name, dayText(session.day, true), result, `${rows.length} ${rows.length === 1 ? 'tracker' : 'trackers'} worn`),
    buttons: [to('Every player', 'every', session.id), to("The team's week", 'week', `${report.team}:${session.day}`),
      ...shareButtons(media, session), media.adds && report.match && report.positionsOn && report.fromPlayerData && !report.wanted && missing && press('Look for heat maps again', 'bring_again', { session: session.id })],
    then: report.wanted && media.adds ? { action: 'bring_detail', fixed: { session: session.id } } : null,
  });
}
function pace({ report, session }: Opened) {
  const on = new Set(regulars(session).map((entry) => entry.player));
  const runs = report.players.filter((player) => on.has(player.id) && player.pace?.length === report.spells.length).map((player) => player.pace!);
  if (runs.length === 0 || report.spells.length < 2) return null;
  // Somebody off the pitch for a spell would pull it down, so only those who ran in it count.
  const spells = report.spells.map(({ part, minutes }, at) => ({ part, value: mean(runs.map((run) => run[at]! / minutes).filter((each) => each >= 25)) ?? 0 }));
  const most = Math.max(...spells.map((spell) => spell.value));
  const names = report.match ? partNames(partsIn(spells)) : ['Through the session'];
  const groups = names.map((label, at) => ({ label, bars: spells.filter((spell) => spell.part === at + 1).map(({ value }, bar) => ({ share: most ? Math.round((value / most) * 100) / 100 : 0, text: String(Math.round(value)), label: `${bar * 10 + 1}` })) }));
  return section(report.match ? 'Pace through the match' : 'Pace through the session', [], { note: 'Metres a minute, in 10-minute spells, for the players on for most of it.', art: [{ kind: 'bars', groups, words: `Metres a minute by ten-minute spell. ${groups.map((group) => `${group.label}: ${group.bars.map((bar) => bar.text).join(', ')}`).join('. ')}.` }] });
}

// ---- 2. Every player ----
async function everyScreen(asking: Asking, thing: string): Promise<Screen> {
  const { report, squad: { media, nameOf }, session, rows, shirt, when } = await open(asking, thing);
  const measures = [DISTANCE, HIGH, SPRINTS, MINUTE].filter((measure) => rows.some((entry) => measure.of(entry) !== null));
  return screen('Every player', [section(null, measures.flatMap((measure, on) => rows.map((entry): Row => {
    const { value, usual, short } = usualOf(media.sessions, session, entry.player, measure);
    return row(`${measure.key}${entry.player}`, words(nameOf(entry.player)), {
      on, ...(value === null ? {} : { value: measure.text(value), ...(usual && !short ? { range: spot(value, usual) } : {}) }),
      lines: [words(shirt(entry.player) !== null && `No. ${shirt(entry.player)}`, typeof entry.minutes === 'number' && report.match && `${Math.round(entry.minutes)} min`), value === null ? 'Not recorded' : short ? 'Too short to compare' : usual && usual.words !== 'about usual' && capital(usual.words)],
      buttons: [to('Open', 'track', `${session.id}:${entry.player}`)],
    });
  })), { tabs: measures.map((measure) => measure.label), empty: 'No numbers are held for this session.', note: 'The shaded part of each line is their own usual, and the mark is this time. These show how much was done, not how well. Position, minutes and the match all change them.' }), demoNote(report.team)],
  { detail: `${session.label}, ${when}. In shirt order, not ranked.` });
}

// ---- 3. The week ----
const mondayOf = (day: string): string => addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
async function weekScreen(asking: Asking, thing: string): Promise<Screen> {
  const [team, day] = thing.split(':');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) throw apiError(404, 'Not found');
  const { media, name, nameOf } = await squadOf(asking, uuid(team));
  if (!media.numbersOn) return screen("The team's week", [section(null, [], { empty: "The club hasn't switched tracker numbers on." })], { detail: name });
  const start = mondayOf(day!);
  const inWeek = (monday: string) => media.sessions.filter((entry) => mondayOf(entry.day) === monday);
  const here = inWeek(start);
  // One make of tracker at a time: they count differently.
  const supplier = (here[0] ?? media.sessions[0])?.supplier;
  const of = (monday: string) => inWeek(monday).filter((entry) => entry.supplier === supplier);
  const sum = (sessions: Session[], measure: Measure) => known(sessions.map((entry) => average(entry, measure))).reduce((all, value) => all + value, 0);
  const week = of(start);
  const chart = (measure: Measure, title: string) => {
    const each = DAYS.map((_, at) => sum(week.filter((entry) => entry.day === addDays(start, at)), measure));
    const most = Math.max(...each);
    return most > 0 && section(title, [], { art: [
      { kind: 'big', big: { value: measure.key === 'distance' ? (sum(week, measure) / 1000).toFixed(1) : Math.round(sum(week, measure)).toLocaleString('en-GB'), unit: measure.key === 'distance' ? 'km each' : 'm each', label: 'This week', said: '' }, words: `${title}: ${measure.text(sum(week, measure))} each.` },
      { kind: 'bars', groups: [{ label: '', bars: each.map((value, at) => ({ share: value / most, text: value ? (measure.key === 'distance' ? (value / 1000).toFixed(1) : String(Math.round(value))) : '', label: DAYS[at]! })) }], words: each.map((value, at) => (value ? `${LONG[at]} ${measure.text(value)}` : '')).filter(Boolean).join(', ') },
    ], ...(measure.key === 'highSpeed' && week.length > 1 ? { note: `${Math.round((most / each.reduce((all, value) => all + value, 0)) * 100)}% of the high-speed metres came on ${LONG[each.indexOf(most)]}.` } : {}) });
  };
  const weeks = Array.from({ length: 6 }, (_, back) => addDays(start, -7 * (5 - back)));
  const totals = weeks.map((monday) => sum(of(monday), DISTANCE));
  const biggest = Math.max(...totals, 1);
  const mondays = [...new Set(media.sessions.filter((entry) => entry.supplier === supplier).map((entry) => mondayOf(entry.day)))];
  const matchesIn = (monday: string) => of(monday).filter((entry) => entry.match).length;
  const weekly = (player: string, monday: string) => { const mine = known(of(monday).flatMap((entry) => entry.rows.filter((one) => one.player === player).map(DISTANCE.of))); return mine.length ? mine.reduce((all, value) => all + value, 0) : null; };
  const different = [...new Set(week.flatMap((entry) => entry.rows.map((one) => one.player)))].flatMap((player) => {
    const value = weekly(player, start);
    const usual = value === null ? null : usualRange(value, known(mondays.filter((monday) => monday !== start && matchesIn(monday) === matchesIn(start)).map((monday) => weekly(player, monday))));
    return usual && usual.words !== 'about usual' ? [row(player, nameOf(player), { value: kilometres(value!), range: spot(value!, usual), lines: [`${capital(usual.words)}: ${between(usual, DISTANCE)}`] })] : [];
  }).sort((a, b) => a.title.localeCompare(b.title));
  const matches = week.filter((entry) => entry.match).length;
  const count = (many: number, one: string, more: string) => many > 0 && `${many} ${many === 1 ? one : more}`;
  const later = addDays(start, 7) <= mondayOf(asking.today);
  return screen("The team's week", [
    week.length === 0 && section(null, [], { empty: 'No session with a tracker this week.' }),
    chart(DISTANCE, 'Distance'), chart(HIGH, 'High speed'),
    section('Sessions', [...week].reverse().map((entry) => row(entry.id, entry.label, { lines: [dayText(entry.day)], buttons: [to('Open', 'report', entry.id)] })), {}),
    section('Different from their usual week', different, { empty: 'Nobody, or there are not yet six weeks like this one to go by.', note: different.length ? 'Beside their other weeks with as many matches.' : null }),
    section('Last six weeks', weeks.map((monday, at) => row(monday, dayText(monday), { value: totals[at] ? kilometres(totals[at]!) : 'None', bar: { share: totals[at]! / biggest, mark: null }, buttons: monday === start ? [] : [to('Open', 'week', `${team}:${monday}`)] })), { note: 'Kilometres each, by the week beginning. Only sessions with a tracker are counted. School, club and other training may be missing.' }),
    demoNote(uuid(team)),
  ], { detail: words(name, `${dayText(start)} to ${dayText(addDays(start, 6), true)}`, count(week.length - matches, 'session', 'sessions'), count(matches, 'match', 'matches')), buttons: [to('The week before', 'week', `${team}:${addDays(start, -7)}`), later && to('The week after', 'week', `${team}:${addDays(start, 7)}`)] });
}

// ---- 4. One player ----
const BAND_NAMES = ['Walking', 'Jogging', 'Running', 'High speed', 'Sprinting'];
function split(bands: readonly number[]): Art {
  const all = bands.reduce((sum, value) => sum + value, 0) || 1;
  const parts = bands.map((value, at) => ({ share: value / all, label: BAND_NAMES[at]!, text: metres(value) }));
  return { kind: 'split', split: parts, words: parts.map((part) => `${part.label} ${part.text}`).join(', ') };
}
async function trackScreen(asking: Asking, thing: string): Promise<Screen> {
  const [inside, who] = thing.split(':');
  const opened = await open(asking, inside);
  const { report, squad: { media, name: team, nameOf }, session, shirt, when } = opened;
  const mine = session.rows.find((entry) => entry.player === who);
  if (!mine) throw apiError(404, "This player's numbers aren't here any more");
  const player = mine.player;
  const name = nameOf(player);
  const detail = report.players.find((entry) => entry.id === player);
  const lines = [DISTANCE, HIGH, SPRINTS, TOP, MINUTE].flatMap((measure) => {
    const { value, usual, short } = usualOf(media.sessions, session, player, measure);
    if (value === null) return [];
    return [row(measure.key, measure.key === 'minute' ? 'Every minute' : measure.label, { value: measure.text(value), ...(usual && !short ? { range: spot(value, usual), lines: [`${capital(usual.words)}: ${between(usual, measure)}`] } : { lines: [short ? 'Too short to compare' : null] }) })];
  });
  const like = media.sessions.filter((other) => other.rows.some((entry) => entry.player === player) && comparable(other, { ...session, minutes: null }) && other.day <= session.day).slice(0, 8).reverse();
  const measure = like.some((entry) => HIGH.of(entry.rows.find((one) => one.player === player)!) !== null) ? HIGH : DISTANCE;
  const over = like.flatMap((entry) => { const value = measure.of(entry.rows.find((one) => one.player === player)!); return value === null ? [] : [{ day: entry.day, value }]; });
  const { usual } = usualOf(media.sessions, session, player, measure);
  const top = Math.max(...over.map((entry) => entry.value), usual?.to ?? 0, 1) * 1.08;
  const low = Math.min(...over.map((entry) => entry.value), usual?.from ?? Infinity) * 0.85;
  const height = (value: number) => Math.round(((value - low) / (top - low)) * 1000) / 1000;
  const squares = report.squares.filter((one) => one.player === player);
  const question = report.questions.find((entry) => entry.player === player);
  const last = report.match ? 'matches' : 'sessions';
  return screen(name, [
    section(null, lines),
    squares.length > 0 && heat(`Where ${name} played`, squares, name, { note: 'Attacking up the page. Brighter means more time.', buttons: [to('Look closer', 'ground', `${session.id}:${player}`)] }),
    squares.length === 0 && report.match && report.positionsOn && section(`Where ${name} played`, [], { empty: detail?.mayPosition ? 'There are no positions for this match.' : `${name} has no permission for heat maps, so none are made.` }),
    over.length > 1 && section(`${measure.label}, last ${over.length} ${last}`, [], { note: usual ? `The shaded band is ${name}'s usual.` : null, art: [{ kind: 'line', line: { points: over.map((entry) => height(entry.value)), low: usual ? height(usual.from) : null, high: usual ? height(usual.to) : null, from: dayText(over[0]!.day), to: dayText(over.at(-1)!.day) }, words: `${measure.label} in the last ${over.length} ${last}: ${over.map((entry) => measure.text(entry.value)).join(', ')}.` }] }),
    detail?.bands && section(`How ${name} covered it`, [], { art: [split(detail.bands)], note: "High speed is over 19.8 km/h and sprinting over 25.2, PlayerData's usual bands." }),
    section(`A question for ${name}`, question ? [row('question', question.question, { lines: [question.answer ? `${question.answeredBy} answered: ${question.answer}` : session.sharedAt ? 'No answer yet' : "They'll see it once this is shared"], tags: [question.answer ? tag('Answered', 'good') : tag('Waiting', 'warn')] })] : [], {
      note: 'One question about this session. The family reads it, and the answer, too.',
      buttons: [media.adds && form(question ? 'Change the question' : 'Ask something', 'ask_question', `A question for ${name}`, [maybe('long', 'question', 'Your question', { value: question?.question ?? '', max: 300, hint: question ? 'Changing it clears the answer. Empty takes it away.' : 'Such as: When did you find the most space to run into?' })], { fixed: { session: session.id, player } })],
    }),
    demoNote(report.team),
  ], { detail: words(shirt(player) !== null && `No. ${shirt(player)}`, team, report.match && positionText(detail?.position ?? null), typeof mine.minutes === 'number' && report.match && `${Math.round(mine.minutes)} minutes`, `${session.label}, ${when}`), buttons: [to(`See what ${name} sees`, 'preview', `${session.id}:${player}`)] });
}

// ---- 5. Where one player played ----
async function groundScreen(asking: Asking, thing: string): Promise<Screen> {
  const [inside, player] = thing.split(':');
  const opened = await open(asking, inside);
  const { report, squad: { media, name: team, nameOf }, session } = opened;
  const squares = report.squares.filter((one) => one.player === player);
  const name = nameOf(player ?? '');
  if (squares.length === 0) throw apiError(404, 'There is no heat map for this player');
  const seconds = (squares: number[]) => squares.reduce((sum, value) => sum + value, 0);
  const names = partNames(partsIn(report.squares));
  return screen(`Where ${name} played`, [
    heat('', squares, name, { note: `Attacking up the page. Brighter means more time. From ${Math.round(squares.reduce((sum, one) => sum + seconds(one.squares), 0) / 60)} minutes on the pitch.` }),
    media.adds && section('Wrong way round?', [], { note: 'Origin works out which way the team attacked from the kick-off. If a half looks upside down, turn it for the whole team.', buttons: names.map((label, at) => press(`Turn the ${label.toLowerCase()} round`, 'turn_half', { session: session.id, part: String(at + 1) })) }),
    demoNote(report.team),
  ], { detail: words(team, positionText(report.players.find((entry) => entry.id === player)?.position ?? null), session.label), buttons: [playersWithGround(opened).length > 1 && to('Put players together', 'together', session.id)] });
}

// ---- 6 and 7. Players together, and two choices side by side ----
function togetherArt(opened: Opened, sides: 1 | 2): Art | null {
  const { report, squad: { nameOf }, session, shirt } = opened;
  const shown = playersWithGround(opened);
  if (shown.length < 2) return null;
  const position = (player: string) => report.players.find((entry) => entry.id === player)?.position ?? '';
  // Starts with the two who were in the middle of the pitch longest, which is what coaches most often ask about.
  const field = shown.filter((player) => !/keeper/i.test(position(player)));
  const line = (kind: RegExp) => field.filter((player) => kind.test(position(player)));
  const pair = (...lists: string[][]) => [...new Set(lists.flat())].slice(0, 2);
  const first = pair(line(/midfielder centre/i), line(/midfielder/i), field, shown);
  const second = pair(line(/midfielder centre/i).slice(0, 1), line(/striker/i), line(/midfielder/i).filter((player) => !first.includes(player)), field.slice(2));
  const rows = new Map(session.rows.map((entry) => [entry.player, entry]));
  return {
    kind: 'together', words: 'A pitch showing where the players you choose spent the match.',
    together: {
      sides, parts: partNames(partsIn(report.squares)), start: sides === 2 ? [first, second.length === 2 ? second : first] : [first], pairs: report.pairs,
      players: shown.map((player) => {
        const entry = rows.get(player);
        return { id: player, shown: nameOf(player), number: String(shirt(player) ?? ''), detail: words(positionText(position(player)), typeof entry?.minutes === 'number' && `${Math.round(entry.minutes)} min`), distance: number(entry?.distance), highSpeed: number(entry?.highSpeed), sprints: number(entry?.sprints), topSpeed: number(entry?.topSpeed), ground: report.squares.filter((one) => one.player === player).map(({ part, squares }) => ({ part, squares })) };
      }),
    },
  };
}
const togetherScreen = (sides: 1 | 2) => async (asking: Asking, thing: string): Promise<Screen> => {
  const opened = await open(asking, thing);
  const art = togetherArt(opened, sides);
  return screen(sides === 1 ? 'Players together' : 'Side by side', [section(null, [], { ...(art ? { art: [art] } : { empty: 'This needs two players with a heat map.' }), note: 'One match is a small sample. The opponent and the score change where people play.' }), demoNote(opened.report.team)], {
    detail: words(opened.squad.name, opened.session.label, opened.when), buttons: [art && (sides === 1 ? to('Compare two choices', 'compare', opened.session.id) : to('Put players together', 'together', opened.session.id))],
  });
};

// ---- 8. What a family sees ----
const FamilyReport = z.object({
  session: z.string(), player: z.string(), name: z.string(), match: z.boolean(), shared: z.boolean(), self: z.boolean(), bands: z.array(z.number()).nullable(), squares: z.array(Squares),
  question: z.object({ question: z.string(), askedBy: z.string(), answer: z.string().nullable(), answeredBy: z.string().nullable() }).nullable(),
  numbers: z.array(z.object({ id: z.string(), day: z.string(), label: z.string(), match: z.boolean().nullish(), supplier: z.enum(['catapult', 'statsports', 'playerdata', 'other']), minutes: z.number().optional(), distance: z.number().optional(), sprints: z.number().optional(), sprintDistance: z.number().optional(), highSpeed: z.number().optional(), topSpeed: z.number().optional() })),
});
export async function familyScreen({ supabase }: Asking, session: string, player: string, shown: string, preview: boolean): Promise<Screen> {
  const report = FamilyReport.parse(must<Json>(await supabase.rpc(preview ? 'preview_family_report' : 'open_my_tracker_report', { p_session: session, p_player: player })));
  const now = report.numbers.find((entry) => entry.id === session);
  if (!now) throw apiError(404, "These numbers aren't here any more");
  const like = report.numbers.filter((entry) => comparable({ ...entry, minutes: null }, { ...now, minutes: null }));
  const usual = ({ of }: Measure) => { const value = of(now); return value === null ? null : usualRange(value, known(like.filter((entry) => entry.id !== now.id && comparable(entry, now)).map(of))); };
  const own = report.self;
  const your = own ? 'your' : 'their';
  const said = (measure: Measure) => { const range = usual(measure); return range ? (range.words === 'about usual' ? `About ${your} usual` : `${range.words === 'less than usual' ? (measure.key === 'sprints' ? 'Fewer' : 'Less') : 'More'} than ${your} usual`) : ''; };
  const distance = DISTANCE.of(now);
  const range = usual(DISTANCE);
  const lengths = distance === null ? 0 : Math.round(distance / 105);
  const last = like.filter((entry) => entry.day <= now.day && typeof entry.distance === 'number').slice(0, 8).reverse();
  const furthest = Math.max(...last.map((entry) => entry.distance ?? 0), 1);
  const facts = [SPRINTS, HIGH, TOP].flatMap((measure) => { const value = measure.of(now); return value === null ? [] : [row(measure.key, measure.label, { value: measure.text(value), lines: [said(measure)] })]; });
  const who = own ? 'I' : shown;
  return screen(`What ${who} did`, [
    distance !== null && section(null, [], { art: [{ kind: 'big', big: { value: (distance / 1000).toFixed(1), unit: 'km', label: 'Distance', said: said(DISTANCE) }, ...(range ? { range: spot(distance, range) } : {}), note: `That's about ${lengths} lengths of a full-size pitch.`, words: `Distance ${kilometres(distance)}, about ${lengths} lengths of a full-size pitch. ${said(DISTANCE)}` }] }),
    facts.length > 0 && section(null, facts),
    report.squares.length > 0 && heat(`Where ${who} played`, report.squares, own ? 'You' : shown, { note: 'Attacking up the page. Brighter means more time.' }),
    last.length > 1 && section(`${own ? 'My' : 'The'} last ${last.length} ${report.match ? 'matches' : 'sessions'}`, [], { note: 'Kilometres', art: [{ kind: 'bars', groups: [{ label: '', bars: last.map((entry) => ({ share: entry.distance! / furthest, text: (entry.distance! / 1000).toFixed(1), label: dayText(entry.day).replace(/^(\d+ \w{3}).*/, '$1') })) }], words: `Kilometres in the last ${last.length}: ${last.map((entry) => (entry.distance! / 1000).toFixed(1)).join(', ')}.` }] }),
    report.bands && section(`How ${who} covered it`, [], { art: [split(report.bands)] }),
    report.question && section(`A question from ${report.question.askedBy}`, [row('question', report.question.question, { lines: [report.question.answer && `${report.question.answeredBy} answered: ${report.question.answer}`], tags: [report.question.answer && tag('Sent', 'good')] })], {
      buttons: [!preview && form(report.question.answer ? 'Change the answer' : 'Answer', 'answer_question', report.question.question, [ask('long', 'answer', own ? 'Your answer' : `${shown}'s answer`, { value: report.question.answer ?? '', max: 1000 })], { tone: 'main', submit: 'Send', fixed: { session, player } })],
    }),
    section(null, [], { note: `This shows how much ${own ? 'you' : shown} did, not how well. Trackers can be a little out.${own && !preview ? ' Your parent or carer sees this page too.' : ''}` }),
    demoNote(player),
  ], { detail: words(preview && (report.shared ? `${shown}'s page, as their family sees it` : `${shown}'s page, as it will look once you share it`), now.label, dayText(now.day, true), now.minutes && report.match && `${Math.round(now.minutes)} minutes`) });
}

export const performanceScreens: Record<string, (asking: Asking, thing: string) => Promise<Screen>> = {
  report: reportScreen, every: everyScreen, week: weekScreen, track: trackScreen, ground: groundScreen, together: togetherScreen(1), compare: togetherScreen(2),
  preview: async (asking, thing) => {
    const [session, player] = thing.split(':');
    const { squad } = await open(asking, session);
    return familyScreen(asking, uuid(session), uuid(player), squad.nameOf(player ?? ''), true);
  },
};

type Outcome = string | (Partial<Done> & { message: string });
const act = <T extends z.ZodType>(takes: T, run: (asking: Asking, answers: z.output<T>) => Promise<Outcome>) => ({ takes, run: run as (asking: Asking, answers: unknown) => Promise<Outcome> });
const bring = (again: boolean) => act(z.object({ session: id }), async ({ supabase }, { session }) => {
  const { looked, waiting } = await bringDetail(supabase, session, again);
  if (waiting > 0) return `PlayerData is still preparing ${waiting} ${waiting === 1 ? 'player' : 'players'}. Look again in a minute or two`;
  return looked ? 'Up to date' : 'Just looked. Try again in a moment';
});
export const performanceActs: Record<string, ReturnType<typeof act>> = {
  bring_detail: bring(false),
  bring_again: bring(true),
  turn_half: act(z.object({ session: id, part: z.coerce.number().int().min(1).max(6) }), async ({ supabase }, input) => { must(await supabase.rpc('turn_tracker_part', { p_session: input.session, p_part: input.part })); return 'Turned round'; }),
  ask_question: act(z.object({ session: id, player: id, question: z.string().trim().max(300).default('') }), async ({ supabase }, input) => { must(await supabase.rpc('ask_tracker_question', { p_session: input.session, p_player: input.player, p_question: input.question })); return input.question ? 'Question saved' : 'Question taken away'; }),
  answer_question: act(z.object({ session: id, player: id, answer: z.string().trim().max(1000).default('') }), async ({ supabase }, input) => {
    if (!input.answer) throw refuse('Write an answer first.');
    must(await supabase.rpc('answer_tracker_question', { p_session: input.session, p_player: input.player, p_answer: input.answer }));
    return 'Sent';
  }),
};
