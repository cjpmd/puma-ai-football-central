/**
 * Where players spent a match. This file is the same in src/lib/ and expo/lib/ (a test checks), so the website and the phone work out the same.
 * A heat map is the seconds spent in each square, 16 across and 24 up, as if the team always attacked up the page.
 */
export const ACROSS = 16;
export const UP = 24;
export const SQUARES = ACROSS * UP;
/** The pitch the drawings stand for, in metres. A real one differs, so nothing is measured off the drawing. */
export const PITCH = { width: 68, length: 102 };

export const addUp = (grids: readonly (readonly number[])[]): number[] => Array.from({ length: SQUARES }, (_, at) => grids.reduce((sum, grid) => sum + (grid[at] ?? 0), 0));
const total = (grid: readonly number[]): number => grid.reduce((sum, seconds) => sum + seconds, 0);

/** How strongly to fill each square, from 0 to 1, softened with its neighbours so single squares don't shout. */
export function shades(grid: readonly number[]): number[] {
  const soft = Array.from({ length: SQUARES }, (_, at) => {
    const [row, column] = [Math.floor(at / ACROSS), at % ACROSS];
    let [sum, weight] = [0, 0];
    for (let up = -1; up <= 1; up++) for (let over = -1; over <= 1; over++) {
      if (row + up < 0 || row + up >= UP || column + over < 0 || column + over >= ACROSS) continue;
      const share = up === 0 && over === 0 ? 4 : up === 0 || over === 0 ? 2 : 1;
      sum += share * (grid[(row + up) * ACROSS + column + over] ?? 0);
      weight += share;
    }
    return sum / weight;
  });
  const most = Math.max(...soft);
  return soft.map((value) => (most > 0 ? Math.sqrt(value / most) : 0)).map((value) => (value < 0.12 ? 0 : Math.round(value * 100) / 100));
}

/** The share of time in the attacking, middle and defending thirds, as whole per cents that come to 100. */
export function thirds(grid: readonly number[]): [attacking: number, middle: number, defending: number] {
  const all = total(grid);
  if (all === 0) return [0, 0, 0];
  const share = (part: number) => Math.round((total(grid.slice((part * SQUARES) / 3, ((part + 1) * SQUARES) / 3)) / all) * 100);
  const [attacking, defending] = [share(0), share(2)];
  return [attacking, Math.max(0, 100 - attacking - defending), defending];
}

/** The middle of where somebody played, from 0 to 1 across and down the picture. */
export function middle(grid: readonly number[]): { x: number; y: number } | null {
  const all = total(grid);
  if (all === 0) return null;
  let [x, y] = [0, 0];
  grid.forEach((seconds, at) => { x += seconds * ((at % ACROSS) + 0.5); y += seconds * (Math.floor(at / ACROSS) + 0.5); });
  return { x: x / all / ACROSS, y: y / all / UP };
}

/** Bigger squares, eight by twelve, for saying how much of the pitch was used: ten seconds there counts. */
const COUNTS = 10;
const used = (grid: readonly number[]): boolean[] => Array.from({ length: SQUARES / 4 }, (_, at) => {
  const corner = Math.floor(at / (ACROSS / 2)) * 2 * ACROSS + (at % (ACROSS / 2)) * 2;
  return (grid[corner] ?? 0) + (grid[corner + 1] ?? 0) + (grid[corner + ACROSS] ?? 0) + (grid[corner + ACROSS + 1] ?? 0) >= COUNTS;
});
/** Of the whole pitch, the part any of them used and the part two or more used, as per cents. */
export function groundOf(grids: readonly (readonly number[])[]): { covered: number; shared: number } {
  const each = grids.map(used);
  const count = Array.from({ length: SQUARES / 4 }, (_, at) => each.filter((one) => one[at]).length);
  const percent = (many: number) => Math.round((many / count.length) * 100);
  return { covered: percent(count.filter((many) => many > 0).length), shared: percent(count.filter((many) => many > 1).length) };
}
/** Who each square belongs to, when several are drawn together: whoever spent most time there, and whether anybody else used it too. */
export function mostIn(grids: readonly (readonly number[])[]): { who: number; shade: number; both: boolean }[] {
  const shaded = grids.map(shades);
  return Array.from({ length: SQUARES }, (_, at) => {
    const here = shaded.map((one) => one[at] ?? 0);
    const shade = Math.max(...here, 0);
    return { who: here.indexOf(shade), shade, both: here.filter((one) => one >= 0.3).length > 1 };
  });
}

export interface Pair { one: string; two: string; part: number; seconds: number; apart: number }
/** How far apart these players were on average, over the time each two were on together. */
export function apartOf(pairs: readonly Pair[], players: readonly string[], parts: readonly number[]): number | null {
  const counted = pairs.filter((pair) => parts.includes(pair.part) && players.includes(pair.one) && players.includes(pair.two));
  const seconds = counted.reduce((sum, pair) => sum + pair.seconds, 0);
  return seconds > 0 ? Math.round(counted.reduce((sum, pair) => sum + pair.apart * pair.seconds, 0) / seconds) : null;
}

/** The lines on a pitch, in the drawing's metres: 68 across and 102 up. */
export const LINES = 'M0 0H68V102H0ZM0 51H68M13.8 0V16.5H54.2V0M24.8 0V5.5H43.2V0M13.8 102V85.5H54.2V102M24.8 102V96.5H43.2V102M43.15 51A9.15 9.15 0 1 1 24.85 51A9.15 9.15 0 1 1 43.15 51';
/** One colour for each of up to four players, easy to tell apart on the night ground. */
export const TINTS = ['#bc96f2', '#4fd1c5', '#f6ad55', '#f687b3'] as const;
/** The strengths of running, from walking to sprinting. */
export const BANDS = ['#3a2a5c', '#5b4488', '#8468b8', '#bc96f2', '#f4eefb'] as const;

/** One player as the players-together screens are sent them. */
export interface Shown { id: string; shown: string; number: string; detail: string; distance: number | null; highSpeed: number | null; sprints: number | null; topSpeed: number | null; ground: { part: number; squares: number[] }[] }
/** The most players on one pitch before the colours run together. */
export const MOST = TINTS.length;
/** One player's squares in the half chosen, or in the whole match when `part` is 0. */
export const inPart = (player: Shown, part: number): number[] => addUp(player.ground.filter((one) => part === 0 || one.part === part).map((one) => one.squares));
const plus = (values: (number | null)[]): number | null => (values.some((value) => value !== null) ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0) : null);
/** What a choice of players adds up to. Distances are for the whole match whichever half is showing. */
export function choiceOf(players: readonly Shown[], pairs: readonly Pair[], part: number, parts: number) {
  const speeds = players.map((player) => player.topSpeed).filter((value): value is number => value !== null);
  return {
    ...groundOf(players.map((player) => inPart(player, part))),
    apart: apartOf(pairs, players.map((player) => player.id), part === 0 ? Array.from({ length: parts }, (_, at) => at + 1) : [part]),
    distance: plus(players.map((player) => player.distance)), highSpeed: plus(players.map((player) => player.highSpeed)), sprints: plus(players.map((player) => player.sprints)), topSpeed: speeds.length ? Math.max(...speeds) : null,
  };
}
