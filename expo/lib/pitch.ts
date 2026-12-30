/**
 * Where a line-up's shirts go on the drawn pitch. The pitch is a picture 390 wide and 624 high, seen from behind the
 * team's own goal, and everything here is in that picture's units; the screen scales it to its own width.
 */
export const PITCH_WIDTH = 390;
export const PITCH_HEIGHT = 624;

/** Room under a shirt for the player's name and position. */
export const CAPTION_HEIGHT = 33;
const TOP = 60;
const BOTTOM = 611;
const SMALLEST = 36;
/** Positions this close down the pitch, in per cent, stand in one line. */
const LINE = 4;

/** The widest shirt for a game format: the fewer players, the bigger the shirts. */
export function shirtWidthFor(format: string | null | undefined, players: number): number {
  const named = Number.parseInt(format ?? "", 10);
  const size = Number.isFinite(named) && named > 0 ? named : players;
  if (size <= 4) return 112;
  if (size === 5) return 96;
  if (size <= 7) return 86;
  if (size <= 9) return 76;
  return 64;
}

export interface Spot {
  /** The middle of the shirt, across the picture. */
  x: number;
  /** The top of the shirt. */
  top: number;
  /** How wide the name under it may run before it meets its neighbour's. */
  caption: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Every player's spot at one shirt width, or null when two of them would overlap. */
function arrange(players: readonly { x: number; y: number }[], width: number): Spot[] | null {
  const height = width * 1.2 + CAPTION_HEIGHT;
  const reach = width * 0.97;
  const placed = players.map((player, index) => {
    const middle = 46 + 5.6 * clamp(player.y, 0, 100);
    // The far end of the pitch is drawn narrower.
    const half = Math.min(189, 135 + (54 * (middle - 46)) / 132);
    return { index, y: player.y, x: 195 + ((clamp(player.x, 0, 100) - 50) / 50) * half, top: middle - 0.62 * width };
  });

  const lines: { from: number; members: typeof placed; top: number }[] = [];
  for (const one of [...placed].sort((a, b) => a.y - b.y)) {
    const last = lines[lines.length - 1];
    if (last && one.y - last.from <= LINE) last.members.push(one);
    else lines.push({ from: one.y, members: [one], top: 0 });
  }
  for (const line of lines) {
    const row = line.members.sort((a, b) => a.x - b.x);
    const tight = row.some((one, i) => i > 0 && one.x - row[i - 1]!.x < reach + 1);
    if (tight) {
      // Shirts that would touch stand shoulder to shoulder about the middle of their line.
      const span = (reach + 1) * (row.length - 1);
      if (span + reach > 380) return null;
      const middle = clamp(row.reduce((sum, one) => sum + one.x, 0) / row.length, 195 - (380 - span - reach) / 2, 195 + (380 - span - reach) / 2);
      row.forEach((one, i) => {
        one.x = middle + (i - (row.length - 1) / 2) * (reach + 1);
      });
    }
    line.top = Math.max(TOP, row.reduce((sum, one) => sum + one.top, 0) / row.length);
  }

  const meet = (a: (typeof lines)[number], b: (typeof lines)[number]) => a.members.some((p) => b.members.some((q) => Math.abs(p.x - q.x) < reach));
  // Down the pitch, then back up it: a line only moves when it would cover one it stands behind.
  lines.forEach((line, i) => {
    for (const above of lines.slice(0, i)) if (meet(line, above)) line.top = Math.max(line.top, above.top + height);
  });
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    line.top = Math.min(line.top, BOTTOM - height);
    for (const below of lines.slice(i + 1)) if (meet(line, below)) line.top = Math.min(line.top, below.top - height);
  }
  if (lines.some((line) => line.top < TOP - 0.5)) return null;

  const spots: Spot[] = [];
  for (const line of lines) {
    line.members.forEach((one, i) => {
      const gaps = [line.members[i - 1], line.members[i + 1]].flatMap((other) => (other ? [Math.abs(other.x - one.x)] : []));
      const edge = 2 * Math.min(one.x, PITCH_WIDTH - one.x);
      spots[one.index] = { x: one.x, top: line.top, caption: Math.min(edge, ...gaps.map((gap) => gap - 3), Math.max(width, 100)) };
    });
  }
  return spots;
}

/** The biggest shirts, up to the format's own size, at which nobody covers anybody else. */
export function layoutPitch(players: readonly { x: number; y: number }[], format?: string | null): { width: number; spots: Spot[] } {
  for (let width = shirtWidthFor(format, players.length); width > SMALLEST; width -= 2) {
    const spots = arrange(players, width);
    if (spots) return { width, spots };
  }
  // Staff can drop players on top of one another on the website: then they are drawn just where they were put.
  return {
    width: SMALLEST,
    spots: players.map((player) => ({
      x: 195 + ((clamp(player.x, 6, 94) - 50) / 50) * 180,
      top: clamp(46 + 5.6 * player.y - 22, TOP, BOTTOM - SMALLEST * 1.2 - CAPTION_HEIGHT),
      caption: 64,
    })),
  };
}

export interface Standing {
  playerId: string;
  x: number;
  y: number;
}

/**
 * Who each new player came on for, from one period to the next. That is whoever stood in their place, or, when players
 * moved up to make room, whoever went off at the end of that chain. A change of shape pairs up the rest by who stood
 * nearest. A player who only changed position replaced nobody.
 */
export function replacedBy(before: readonly Standing[], now: readonly Standing[]): Map<string, string> {
  const same = (a: Standing, b: Standing) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
  const on = now.filter((one) => !before.some((other) => other.playerId === one.playerId));
  const off = new Map(before.filter((one) => !now.some((other) => other.playerId === one.playerId)).map((one) => [one.playerId, one]));
  const found = new Map<string, string>();
  for (const player of on) {
    let place: Standing | undefined = player;
    for (let step = 0; place && step <= now.length; step++) {
      const there: Standing | undefined = before.find((one) => same(one, place!));
      if (there && off.delete(there.playerId)) {
        found.set(player.playerId, there.playerId);
        break;
      }
      place = there && now.find((one) => one.playerId === there.playerId);
    }
  }
  const pairs = on
    .filter((player) => !found.has(player.playerId))
    .flatMap((player) => [...off.values()].map((gone) => ({ player: player.playerId, gone: gone.playerId, away: (player.x - gone.x) ** 2 + (player.y - gone.y) ** 2 })))
    .sort((a, b) => a.away - b.away);
  for (const { player, gone } of pairs) if (!found.has(player) && off.delete(gone)) found.set(player, gone);
  return found;
}

/** The small line under a name: the position and, for someone who has just come on, for whom. That alone when there isn't room for both. */
export function underName(position: string, replaced: string | null | undefined, caption: number): string {
  if (!replaced) return position;
  const both = `${position} · for ${replaced}`;
  return both.length * 5.7 <= caption ? both : `for ${replaced}`;
}
