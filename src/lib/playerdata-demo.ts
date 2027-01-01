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
/** The Tuesdays of the last four weeks, so there is always something recent. */
const tuesdays = (now: number): string[] => Array.from({ length: 28 }, (_, back) => new Date(now - back * 86_400_000)).filter((day) => day.getUTCDay() === 2).map((day) => day.toISOString().slice(0, 10));

/** The same answer for the same words every time, between 0 and 1. */
function steady(words: string): number {
  let sum = 2166136261;
  for (const letter of words) sum = Math.imul(sum ^ letter.charCodeAt(0), 16777619);
  sum = Math.imul(sum ^ (sum >>> 15), 2246822507);
  return ((sum ^ (sum >>> 13)) >>> 0) / 4294967296;
}
const athlete = (squad: string, at: number) => ({ id: `${squad}-${at + 1}`, name: squads[squad]!.players[at]! });

function participation(session: string, squad: string, at: number) {
  const match = session.includes(':match:');
  const who = athlete(squad, at);
  // One vest left switched off at each session, and one late to upload at training.
  const off = at === Math.floor(steady(`${session}off`) * 12);
  const late = !match && !off && at === Math.floor(steady(`${session}late`) * 12);
  const usual = 0.9 + steady(who.id) * 0.2;
  const day = 0.93 + steady(session + who.id) * 0.14;
  const size = (squad === 'demo-u16' ? 1 : 0.72) * (match ? 1 : 0.62) * (at === 0 ? 0.55 : 1) * usual * day;
  const sprint = 210 * size * (0.7 + steady(`${who.id}fast`) * 0.6);
  const numbers = off || late ? { totalDistanceM: 0, highSpeedRunDistanceM: 0, totalSprintDistanceM: 0, sprintEvents: 0, maxSpeedKph: 0 }
    : { totalDistanceM: 8300 * size, highSpeedRunDistanceM: sprint + 420 * size, totalSprintDistanceM: sprint, sprintEvents: Math.round(sprint / 16), maxSpeedKph: (squad === 'demo-u16' ? 27.2 : 23.4) + steady(`${who.id}fast`) * 2.6 + steady(`${session}${who.id}top`) * 1.4 };
  return { id: `${session}-${at}`, athlete: who, warnings: late ? ['EDGE_SYNC_REQUIRED'] : [], diagnosticWarnings: off ? [{ errorType: 'UNIT_SWITCHED_OFF' }] : [], [match ? 'match' : 'training']: numbers };
}

/** What the real one would send back, for the questions in `playerdata.server.ts`. */
export function demoAnswer(query: string, variables: Record<string, unknown>, now = Date.now()): unknown {
  const offset = Number(variables['offset'] ?? 0);
  const page = <T>(all: T[]): T[] => all.slice(offset, offset + Number(variables['limit'] ?? 30));
  if (query.includes('OriginClubs')) return { currentPerson: { staffRecords: Object.entries(squads).map(([id, squad]) => ({ archivedAt: null, club: { id, name: squad.name, archived: false, athletesCount: squad.players.length } })) } };
  if (query.includes('OriginSession(')) {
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
