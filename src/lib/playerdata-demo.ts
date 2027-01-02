import { DEMO_CLUB } from '@/lib/playerdata';

/**
 * A made-up PlayerData for the demo club alone, so the whole of it can be tried and shown without an account there.
 * Every name and number is invented. It answers the same questions as the real one, and nothing leaves the site.
 */
export const isDemoClub = (club: string): boolean => club === DEMO_CLUB;

const squads: Record<string, { name: string; players: string[] }> = {
  'demo-u13': { name: 'Demo U13 vests', players: ['Rory Calderwick', 'Finlay Brackenhall', 'Isla Tamworthy', 'Jude Marrowby', 'C Wrenfield', 'Ava Thistledon', 'Noah Pennycross', 'Evie Larkholm', 'Leo Harrowgill', 'Maya Stonebeck', 'Aiden Fernlow', 'Skye Ashcombe', 'Owen Millbrae', 'Harris Quillfoot', 'Trialist 1'] },
  'demo-u16': { name: 'Demo U16 vests', players: ['Lewis Garthmoor', 'Cameron Holtby-Vane', 'Dylan Swiftbourne', 'Ethan Rookhill', 'Zara Winterbrook', 'Kai Lomondale', 'Reece Oakfennel', 'Theo Brambleton', 'Amelia Foxhurst', 'Struan Peatfield', 'Mason Kestrelby', 'Niamh Corranbeg', 'Josh Tarnwick', 'Blair Heathersett'] },
  'demo-trials': { name: 'Trial day vests', players: ['Trialist 1', 'Trialist 2', 'Trialist 3'] },
};
/** The demo calendar's matches, so that each session finds its place. */
const matches: [day: string, opponent: string][] = [['2026-09-12', 'Northgate'], ['2026-09-26', 'Lochside'], ['2026-10-10', 'Riverside'], ['2026-10-24', 'Eastfield'], ['2026-11-07', 'Hillhead'], ['2026-11-21', 'Westburn'], ['2026-12-05', 'Kirkton'], ['2026-12-19', 'Milton'], ['2027-01-02', 'Craigend'], ['2027-01-16', 'Seaview']];
/** The Tuesdays of the last twelve weeks, so there is always something recent and enough to compare it with. */
const tuesdays = (now: number): string[] => Array.from({ length: 84 }, (_, back) => new Date(now - back * 86_400_000)).filter((day) => day.getUTCDay() === 2).map((day) => day.toISOString().slice(0, 10));

/** The same answer for the same words every time, between 0 and 1. */
function steady(words: string): number {
  let sum = 2166136261;
  for (const letter of words) sum = Math.imul(sum ^ letter.charCodeAt(0), 16777619);
  sum = Math.imul(sum ^ (sum >>> 15), 2246822507);
  return ((sum ^ (sum >>> 13)) >>> 0) / 4294967296;
}
const athlete = (squad: string, at: number) => ({ id: `${squad}-${at + 1}`, name: squads[squad]!.players[at]! });

/** Minutes on the pitch, in the turns the demo calendar's own matches use. */
const TURNS = [60, 80, 20, 80, 40, 60, 80];
function minutesOf(session: string, squad: string, at: number): number {
  const match = matches.findIndex(([day]) => session.endsWith(day));
  const older = at === 0 ? 80 : TURNS[(at - 1 + 4 * match) % 7]!;
  return squad === 'demo-u16' ? older : older * 0.75;
}
/** Where each player mostly is, from 0 to 1 across the pitch and up it. */
const homes: [across: number, up: number][] = [[0.5, 0.07], [0.83, 0.33], [0.6, 0.24], [0.17, 0.34], [0.85, 0.57], [0.55, 0.47], [0.16, 0.58], [0.56, 0.74], [0.4, 0.25], [0.44, 0.52], [0.42, 0.72], [0.8, 0.6], [0.2, 0.36], [0.2, 0.62]];
const halvesOf = (session: string, squad: string): { from: number; to: number }[] => {
  const kick = Date.parse(`${session.slice(-10)}T10:30:00Z`);
  const half = (squad === 'demo-u16' ? 40 : 30) * 60_000;
  return [{ from: kick, to: kick + half }, { from: kick + half + 600_000, to: kick + 2 * half + 600_000 }];
};

function participation(session: string, squad: string, at: number) {
  const match = session.includes(':match:');
  const who = athlete(squad, at);
  // One vest left switched off at each session, and one late to upload at training.
  const off = at === Math.floor(steady(`${session}off`) * 12);
  const late = !match && !off && at === Math.floor(steady(`${session}late`) * 12);
  const usual = 0.9 + steady(who.id) * 0.2;
  const day = 0.93 + steady(session + who.id) * 0.14;
  const minutes = match ? minutesOf(session, squad, at) : 75;
  const size = (squad === 'demo-u16' ? 1 : 0.72) * (match ? minutes / (squad === 'demo-u16' ? 80 : 60) : 0.62) * (at === 0 ? 0.55 : 1) * usual * day;
  const sprint = 210 * size * (0.7 + steady(`${who.id}fast`) * 0.6) * (0.85 + steady(`${session}${who.id}quick`) * 0.3);
  const gone = off || late;
  const total = gone ? 0 : 8300 * size;
  const high = gone ? 0 : sprint + 420 * size;
  const numbers = { totalDistanceM: total, highSpeedRunDistanceM: high, totalSprintDistanceM: gone ? 0 : sprint, sprintEvents: gone ? 0 : Math.round(sprint / 16), maxSpeedKph: gone ? 0 : (squad === 'demo-u16' ? 27.2 : 23.4) + steady(`${who.id}fast`) * 2.6 + steady(`${session}${who.id}top`) * 1.4 };
  // Walking, jogging and running share what is left, and the pace falls away through each half.
  const rest = total - high;
  const bands = [[0, 0.36], [7.2, 0.27], [10.8, 0.2], [14.4, 0.17]].map(([from, share]) => ({ startInclusive: from!, value: rest * share! })).concat([{ startInclusive: 19.8, value: high - (gone ? 0 : sprint) }, { startInclusive: 25.2, value: gone ? 0 : sprint }]);
  const halves = match ? halvesOf(session, squad) : [{ from: Date.parse(`${session.slice(-10)}T18:00:00Z`), to: Date.parse(`${session.slice(-10)}T19:15:00Z`) }];
  const minute = halves.flatMap(({ from, to }, half) => Array.from({ length: Math.round((to - from) / 60_000) }, (_, one) => ({ startTime: new Date(from + one * 60_000).toISOString(), weight: (1.1 - half * 0.07) * (1 - (one / 60) * 0.25) * (0.9 + steady(`${session}${half}${Math.floor(one / 10)}`) * 0.2) })))
    .filter((_, one, all) => !match || onPitch(one / all.length, minutes / (squad === 'demo-u16' ? 80 : 60), at));
  const weights = minute.reduce((sum, { weight }) => sum + weight, 0);
  return { id: `${session}~${at}`, athlete: who, matchMinutesPlayed: Math.round(minutes), warnings: late ? ['EDGE_SYNC_REQUIRED'] : [], diagnosticWarnings: off ? [{ errorType: 'UNIT_SWITCHED_OFF' }] : [],
    [match ? 'match' : 'training']: { ...numbers, distanceMAtKph: bands, distanceMOverTime: gone ? [] : minute.map(({ startTime, weight }) => ({ startTime, value: (total * weight) / weights })) } };
}
/** Whether somebody who played this share of the match was on at this point in it. Odd ones start, even ones finish. */
const onPitch = (when: number, share: number, at: number): boolean => (at % 2 === 0 ? when < share : when >= 1 - share);

/** An invented pitch far out at sea, so that no demo position is anywhere real. */
const SEA = { latitude: 56.2, longitude: 1.5, length: 100, width: 64 };
const place = (up: number, across: number) => ({ latitude: SEA.latitude + up / 111_320, longitude: SEA.longitude + across / (111_320 * Math.cos((SEA.latitude * Math.PI) / 180)) });
/** The file of positions for one player in one match, in PlayerData's own columns, once a second. */
export async function* demoFile(address: string): AsyncGenerator<string> {
  const [session = '', number = '0'] = address.split('~');
  const [squad = ''] = session.split(':');
  const at = Number(number);
  const [across, up] = homes[at] ?? [0.5, 0.5];
  const halves = halvesOf(session, squad);
  const whole = halves.reduce((sum, { from, to }) => sum + (to - from), 0);
  const share = minutesOf(session, squad, at) / (squad === 'demo-u16' ? 80 : 60);
  const turn = (name: string) => steady(`${address}${name}`) * 6.283;
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(turn) as [number, number, number, number];
  // The whole team moves up and across with the ball.
  const ball = ['x', 'y', 'z'].map((name) => steady(session + name) * 6.283) as [number, number, number];
  yield 'time,timestamp,latitude,longitude,speed\n';
  let gone = 0;
  for (const [half, { from, to }] of halves.entries()) {
    let lines = '';
    for (let time = from; time < to; time += 1000) {
      const second = (time - from) / 1000;
      if (!onPitch((gone + time - from) / whole, share, at)) continue;
      const settled = Math.min(1, second / 60);
      const play = Math.sin(second / 41 + ball[0]) * 0.6 + Math.sin(second / 97 + ball[1]) * 0.4;
      const reach = at === 0 ? 0.25 : 1;
      const high = up * (0.55 + 0.45 * settled) + settled * reach * (0.13 * play + 0.09 * Math.sin(second / 23 + a) + 0.06 * Math.sin(second / 9 + b));
      const wide = across + reach * (0.07 * Math.sin(second / 61 + ball[2]) + 0.08 * Math.sin(second / 31 + c) + 0.05 * Math.sin(second / 12 + d));
      const way = half === 0 ? 1 : -1;
      const inside = (value: number) => Math.min(0.99, Math.max(0.01, value)) - 0.5;
      const spot = place(way * inside(high) * SEA.length, way * inside(wide) * SEA.width);
      lines += `${time},,${spot.latitude.toFixed(7)},${spot.longitude.toFixed(7)},\n`;
    }
    gone += to - from;
    yield lines;
  }
}

/** What the real one would send back, for the questions in `playerdata.server.ts`. */
export function demoAnswer(query: string, variables: Record<string, unknown>, now = Date.now()): unknown {
  const offset = Number(variables['offset'] ?? 0);
  const page = <T>(all: T[]): T[] => all.slice(offset, offset + Number(variables['limit'] ?? 30));
  if (query.includes('OriginClubs')) return { currentPerson: { staffRecords: Object.entries(squads).map(([id, squad]) => ({ archivedAt: null, club: { id, name: squad.name, archived: false, athletesCount: squad.players.length } })) } };
  if (query.includes('OriginPositions')) return { requestRawDataExport: { status: 'READY', downloadUrl: String(variables['id']) } };
  if (query.includes('OriginTimes')) {
    const id = String(variables['id']);
    const [squad = ''] = id.split(':');
    const text = (time: number) => new Date(time).toISOString();
    const corner = (up: number, across: number) => place((up * SEA.length) / 2, (across * SEA.width) / 2);
    const halves = id.includes(':match:') ? halvesOf(id, squad) : [];
    const day = id.slice(-10);
    return { session: squads[squad] ? { id, startTime: halves[0] ? text(halves[0].from) : `${day}T18:00:00Z`, endTime: halves[1] ? text(halves[1].to) : `${day}T19:15:00Z`, matchSessionPeriods: halves.map(({ from, to }) => ({ startTime: text(from), endTime: text(to), contributeToTotals: true })), pitchCoordinateSet: { topLeft: corner(1, -1), topRight: corner(1, 1), bottomLeft: corner(-1, -1), bottomRight: corner(-1, 1) } } : null };
  }
  if (query.includes('OriginSession(') || query.includes('OriginDetail(')) {
    const id = String(variables['id']);
    const squad = id.split(':')[0]!;
    return { session: squads[squad] ? { id, sessionParticipations: page(squads[squad].players.map((_, at) => participation(id, squad, at))) } : null };
  }
  const squad = String(variables['club']);
  if (!squads[squad]) return { club: null, sessions: null };
  if (query.includes('OriginAthletes')) return { club: { athletes: page(squads[squad].players.map((_, at) => athlete(squad, at))) } };
  const at = (kind: string, day: string, from: string, to: string, over: object) => ({ id: `${squad}:${kind}:${day}`, startTime: `${day}T${from}:00Z`, endTime: `${day}T${to}:00Z`, dataProcessing: false, sessionParticipationsCount: squads[squad]!.players.length, ...over });
  const all = squad === 'demo-trials' ? [] : [
    ...matches.map(([day, opponent]) => at('match', day, '10:30', '11:50', { __typename: 'MatchSession', opponent })),
    ...tuesdays(now).map((day) => at('training', day, '18:00', '19:15', { __typename: 'TrainingSession' })),
  ];
  return { sessions: page(all.filter((session) => session.startTime >= String(variables['from']) && session.endTime <= String(variables['to']) && Date.parse(session.endTime) <= now)) };
}
