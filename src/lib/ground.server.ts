import { ACROSS, SQUARES, UP } from '@/lib/ground';

/**
 * Turns the positions PlayerData sends into how long each player spent in each square, and throws the positions away.
 * Nothing here is written down: a trail lives in memory while one request is answered.
 */
interface Place { latitude: number; longitude: number }
export interface Corners { topLeft: Place; topRight: Place; bottomLeft: Place; bottomRight: Place }
interface Half { from: number; to: number }
/** A pitch on the ground: its middle, which way its length runs, and half its length and width in metres. */
export interface Ground { middle: Place; east: number; north: number; length: number; width: number }

const METRES = 111_320;
function metresFrom(middle: Place, place: Place): [east: number, north: number] {
  return [(place.longitude - middle.longitude) * METRES * Math.cos((middle.latitude * Math.PI) / 180), (place.latitude - middle.latitude) * METRES];
}
/** The pitch from its four corners, or nothing when they can't be a football pitch. */
export function groundFrom({ topLeft, topRight, bottomLeft, bottomRight }: Corners): Ground | null {
  const corners = [topLeft, topRight, bottomRight, bottomLeft];
  const middle = { latitude: corners.reduce((sum, corner) => sum + corner.latitude, 0) / 4, longitude: corners.reduce((sum, corner) => sum + corner.longitude, 0) / 4 };
  const [a, b, c, d] = corners.map((corner) => metresFrom(middle, corner)) as [[number, number], [number, number], [number, number], [number, number]];
  const side = (p: [number, number], q: [number, number], r: [number, number], s: [number, number]): [number, number] => [(q[0] - p[0] + s[0] - r[0]) / 2, (q[1] - p[1] + s[1] - r[1]) / 2];
  const [over, down] = [side(a, b, d, c), side(a, d, b, c)];
  const size = ([x, y]: [number, number]) => Math.hypot(x, y);
  const [long, short] = size(over) > size(down) ? [over, down] : [down, over];
  const [length, width] = [size(long), size(short)];
  if (!(length >= 30 && length <= 130 && width >= 18 && width <= 100)) return null;
  return { middle, east: long[0] / length, north: long[1] / length, length: length / 2, width: width / 2 };
}
/** Metres up the pitch and across it from the middle, looking up its length. */
function onGround(ground: Ground, place: Place): [up: number, across: number] {
  const [east, north] = metresFrom(ground.middle, place);
  return [east * ground.east + north * ground.north, east * ground.north - north * ground.east];
}

/** One player's place at each second of each half, in metres from the middle, and nothing where they weren't on the pitch. */
export type Track = Float32Array[];
/** Just outside the line still counts: the signal is a metre or two out. */
const EDGE = 1.5;
export async function readTrack(file: AsyncIterable<string>, ground: Ground, halves: readonly Half[]): Promise<Track> {
  const track = halves.map(({ from, to }) => new Float32Array(Math.max(0, Math.ceil((to - from) / 1000)) * 2).fill(NaN));
  let columns: [time: number, latitude: number, longitude: number] | null = null;
  let left = '';
  const line = (text: string) => {
    if (!text) return;
    const cells = text.split(',');
    if (!columns) {
      const at = (name: string) => cells.findIndex((cell) => cell.trim().replace(/^\uFEFF?"?|"$/g, '') === name);
      columns = [at('time'), at('latitude'), at('longitude')];
      if (Math.min(...columns) < 0) throw new Error('unreadable positions');
      return;
    }
    const time = Number(cells[columns[0]]);
    const half = halves.findIndex(({ from, to }) => time >= from && time < to);
    if (half < 0) return;
    const second = Math.floor((time - halves[half]!.from) / 1000) * 2;
    // Ten a second arrive, and one is plenty.
    if (!Number.isNaN(track[half]![second]!)) return;
    const [latitude, longitude] = [cells[columns[1]], cells[columns[2]]];
    if (!latitude?.trim() || !longitude?.trim()) return;
    const [up, across] = onGround(ground, { latitude: Number(latitude), longitude: Number(longitude) });
    if (!(Math.abs(up) <= ground.length + EDGE && Math.abs(across) <= ground.width + EDGE)) return;
    track[half]![second] = up;
    track[half]![second + 1] = across;
  };
  for await (const chunk of file) {
    const lines = (left + chunk).split(/\r?\n/);
    left = lines.pop() ?? '';
    lines.forEach(line);
  }
  line(left);
  return track;
}

/** Whether a team attacked up the pitch's length in each half: everybody starts in their own half. Where that can't be told, they changed ends. */
export function attacking(tracks: readonly Track[], halves: number): boolean[] {
  const ways: boolean[] = [];
  for (let half = 0; half < halves; half++) {
    let [sum, many] = [0, 0];
    for (const track of tracks) for (let at = 0; at < 60; at += 2) { const up = track[half]?.[at]; if (up !== undefined && !Number.isNaN(up)) { sum += up; many++; } }
    ways.push(many > 0 && Math.abs(sum / many) >= 3 ? sum < 0 : half > 0 ? !ways[half - 1] : true);
  }
  return ways;
}

export interface Found { ground: { player: string; part: number; squares: number[] }[]; pairs: { one: string; two: string; part: number; seconds: number; apart: number }[] }
/** Each player's squares, and how far apart each two were while both were on. */
export function sumUp(players: readonly { player: string; track: Track }[], ground: Ground, halves: number): Found {
  const ways = attacking(players.map(({ track }) => track), halves);
  const found: Found = { ground: [], pairs: [] };
  for (let half = 0; half < halves; half++) {
    const turn = ways[half] ? 1 : -1;
    for (const { player, track } of players) {
      const squares = new Array<number>(SQUARES).fill(0);
      const places = track[half]!;
      const within = (share: number, most: number) => Math.min(most - 1, Math.max(0, Math.floor(share * most)));
      let on = 0;
      for (let at = 0; at < places.length; at += 2) {
        if (Number.isNaN(places[at]!)) continue;
        on++;
        squares[within((1 - (turn * places[at]!) / ground.length) / 2, UP) * ACROSS + within((1 + (turn * places[at + 1]!) / ground.width) / 2, ACROSS)]! += 1;
      }
      // Under a minute is somebody crossing the grass, not playing.
      if (on >= 60) found.ground.push({ player, part: half + 1, squares });
    }
    const there = players.filter(({ player }) => found.ground.some((entry) => entry.player === player && entry.part === half + 1));
    there.forEach((first, at) => there.slice(at + 1).forEach((second) => {
      const [a, b] = [first.track[half]!, second.track[half]!];
      let [sum, seconds] = [0, 0];
      for (let spot = 0; spot < a.length; spot += 2) {
        const apart = Math.hypot(a[spot]! - b[spot]!, a[spot + 1]! - b[spot + 1]!);
        if (!Number.isNaN(apart)) { sum += apart; seconds++; }
      }
      if (seconds > 0) found.pairs.push({ one: first.player, two: second.player, part: half + 1, seconds, apart: Math.round((sum / seconds) * 10) / 10 });
    }));
  }
  return found;
}
