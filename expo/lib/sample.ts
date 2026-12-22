// The example team shown until someone's own team is here. Dates are built from today, so it always has a past and a next.

export type FixtureKind = "match" | "training";

export interface Fixture {
  id: string;
  kind: FixtureKind;
  start: Date;
  meet: Date;
  minutes: number;
  opponent: string | null;
  home: boolean;
  place: string;
  kit: string;
}

export interface Result {
  id: string;
  date: Date;
  opponent: string;
  home: boolean;
  scored: number;
  conceded: number;
}

export type Position = "Goalkeeper" | "Defender" | "Midfielder" | "Forward";

export interface Player {
  id: string;
  number: number;
  name: string;
  position: Position;
  captain?: boolean;
}

export const team = { id: "rovers-2015", name: "Tayside Rovers 2015s", ground: "Dawson Park 3G" } as const;
export const me = { name: "Alex Morgan", role: "Parent", childId: "p7", child: "Callum" } as const;

export const squad: Player[] = [
  { id: "p1", number: 1, name: "Finlay Reid", position: "Goalkeeper" },
  { id: "p13", number: 13, name: "Noah Petrie", position: "Goalkeeper" },
  { id: "p2", number: 2, name: "Jamie Okafor", position: "Defender" },
  { id: "p4", number: 4, name: "Lewis Hendry", position: "Defender", captain: true },
  { id: "p5", number: 5, name: "Arran Sutherland", position: "Defender" },
  { id: "p3", number: 3, name: "Ollie Kaczmarek", position: "Defender" },
  { id: "p6", number: 6, name: "Rory Dunbar", position: "Midfielder" },
  { id: "p7", number: 7, name: "Callum Morgan", position: "Midfielder" },
  { id: "p8", number: 8, name: "Zain Ahmed", position: "Midfielder" },
  { id: "p10", number: 10, name: "Euan Baxter", position: "Midfielder" },
  { id: "p9", number: 9, name: "Kai Lindsay", position: "Forward" },
  { id: "p11", number: 11, name: "Murray Donaldson", position: "Forward" },
  { id: "p14", number: 14, name: "Theo Marshall", position: "Forward" },
];

const opponents = ["Riverside", "Ferry Athletic", "Harbour Colts", "Law Hill", "Northfield", "Craigie Thistle"];
// Newest first; the third week back was called off, so the run has a gap.
const scores: ([number, number] | null)[] = [[3, 1], [2, 2], null, [4, 0], [1, 2], [5, 3]];

function at(day: Date, hours: number, minutes: number): Date {
  const d = new Date(day);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Weeks since a fixed Monday, so home and away and the opponent stay put from one launch to the next.
function weekIndex(d: Date): number {
  return Math.floor((d.getTime() - new Date(2024, 0, 1).getTime()) / (7 * 24 * 3600 * 1000));
}

export function buildFixtures(now: Date): Fixture[] {
  const out: Fixture[] = [];
  for (let i = 0; i < 28 && out.length < 8; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const dow = day.getDay();
    if (dow === 2 || dow === 4) {
      const start = at(day, 18, 0);
      if (start > now) {
        out.push({ id: `training-${dayKey(day)}`, kind: "training", start, meet: at(day, 17, 50), minutes: 60, opponent: null, home: true, place: team.ground, kit: "Training kit" });
      }
    } else if (dow === 6) {
      const start = at(day, 10, 30);
      if (start > now) {
        const week = weekIndex(day);
        const opponent = opponents[week % opponents.length] ?? "Riverside";
        const home = week % 2 === 0;
        out.push({ id: `match-${dayKey(day)}`, kind: "match", start, meet: at(day, 9, 45), minutes: 60, opponent, home, place: home ? team.ground : `${opponent} Park`, kit: home ? "Home kit" : "Away kit" });
      }
    }
  }
  return out;
}

export function buildResults(now: Date): Result[] {
  const out: Result[] = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // The most recent Saturday whose match has finished.
  let back = (today.getDay() + 1) % 7;
  if (back === 0 && now < at(today, 11, 30)) back = 7;
  scores.forEach((score, i) => {
    if (!score) return;
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back - i * 7);
    const week = weekIndex(day);
    out.push({ id: `result-${dayKey(day)}`, date: day, opponent: opponents[week % opponents.length] ?? "Riverside", home: week % 2 === 0, scored: score[0], conceded: score[1] });
  });
  return out;
}

export type Reply = "going" | "out";

// What the rest of the squad has said for a fixture: steady for a given player and fixture.
export function squadReplies(fixture: Fixture): { going: number; out: number; waiting: number } {
  const seed = fixture.start.getDate() + fixture.start.getMonth() * 31;
  let going = 0;
  let out = 0;
  let waiting = 0;
  for (const p of squad) {
    if (p.id === me.childId) continue;
    const roll = (p.number * 7 + seed * 3) % 10;
    if (roll < 6) going++;
    else if (roll < 8) out++;
    else waiting++;
  }
  return { going, out, waiting };
}

export function record(results: Result[]) {
  let won = 0;
  let drawn = 0;
  let lost = 0;
  let scored = 0;
  let conceded = 0;
  for (const r of results) {
    if (r.scored > r.conceded) won++;
    else if (r.scored === r.conceded) drawn++;
    else lost++;
    scored += r.scored;
    conceded += r.conceded;
  }
  return { played: results.length, won, drawn, lost, scored, conceded };
}
