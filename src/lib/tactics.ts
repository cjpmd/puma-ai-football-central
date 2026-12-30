// The ready-made tactics, and how one is laid out on the pitch. Every place is worked out from the two formations chosen, so one
// tactic fits every shape in formationUtils.ts. Pure data and geometry. The phone app is sent the finished drawings.
import type { BoardItem, DrillBoard, Move, Step } from "@/lib/drill-board";
import { getFormationsByFormat } from "@/utils/formationUtils";

export type Line = "gk" | "def" | "mid" | "fwd";
/** What each line of the team does, in a sentence. */
export type Jobs = Partial<Record<Line, string>>;
export const LINES: { key: Line; name: string; one: string }[] = [
  { key: "gk", name: "Goalkeeper", one: "goalkeeper" },
  { key: "def", name: "Defenders", one: "defender" },
  { key: "mid", name: "Midfielders", one: "midfielder" },
  { key: "fwd", name: "Forwards", one: "forward" },
];

export const GROUPS = ["With the ball", "Without the ball", "When it changes hands", "Set pieces"] as const;

type Role = "gk" | "st" | "lw" | "rw" | "lb" | "rb" | "cm" | "cb";
type Side = "u" | "t";
/** Last line, front line, width and shift across the pitch, each side measured from its own goal. */
type Shape = [number, number, number, number];
type Places = Record<number, [number, number, number?]>;

/**
 * One moment. Along the pitch 0 is our goal and 1 is theirs; across it 0 is our left and 1 our right. `u` and `t` are our
 * shape and theirs, `b` who has the ball, `p` how many of ours press it, and `uo` sends one of ours somewhere: across, along, bend.
 */
interface Stage {
  n?: string;
  s?: number;
  u?: Shape;
  t?: Shape;
  b: `${Side}.${Role}` | [number, number];
  p?: number;
  uo?: Partial<Record<Role, [number, number, number?]>>;
}

export interface ReadyTactic {
  id: string;
  group: number;
  name: string;
  message: string;
  jobs: Record<Line, string>;
  corner?: "ours" | "theirs";
  stages: Stage[];
}

/** Written for Origin. No heading in the words, and shirts by their line, never by name. */
export const READY: ReadyTactic[] = [
  { id: 'build', group: 0, name: 'Build from the back', message: 'Be brave on the ball. Split wide and give the keeper two choices.',
    jobs: { gk: 'Pass to the free side, then stay available behind the ball.', def: 'Split wide early, open up so you can see the whole pitch.', mid: 'Look over your shoulder before it comes. Turn if you can.', fwd: 'Stay high and wide to stretch them. Don\'t come looking for it too soon.' },
    stages: [
      { u: [.19, .66, 1.02, 0], t: [.36, .74, .8, 0], b: 'u.gk' },
      { n: 'Defenders split wide. The keeper plays to the free side.', s: 1.8, b: 'u.lb', t: [.36, .76, .75, -.09] },
      { n: 'They come across to press, so play inside to midfield.', s: 1.6, u: [.26, .7, 1.02, 0], b: 'u.cm', t: [.34, .7, .72, -.08] },
      { n: 'Turn and switch it to the side they have left.', s: 1.9, u: [.36, .78, 1.02, 0], b: 'u.rw', t: [.27, .62, .74, .02] },
    ] },
  { id: 'attack', group: 0, name: 'Attack in their half', message: 'Go wide, go round them, then pull it back.',
    jobs: { gk: 'Come off your line and be ready to sweep up behind.', def: 'One goes forward to help. Everyone else stays behind the ball.', mid: 'Arrive late at the edge of the box for the pull-back.', fwd: 'One to the near post, one to the far post. Don\'t stand still.' },
    stages: [
      { u: [.5, .84, .95, 0], t: [.14, .42, .62, 0], b: 'u.cm' },
      { n: 'Move it wide and draw them across.', s: 1.6, b: 'u.lw', uo: { lw: [.77, .12] }, t: [.14, .42, .6, -.12] },
      { n: 'The defender on that side runs round the outside.', s: 2, b: 'u.lw', uo: { lw: [.75, .2], lb: [.89, .07, 3] } },
      { n: 'Slide it into the run. Front players attack both posts.', s: 1.5, b: 'u.lb', uo: { lw: [.77, .24], lb: [.93, .1], st: [.93, .43], rw: [.92, .64], cm: [.8, .5] }, t: [.08, .3, .5, -.08] },
      { n: 'Pull it back to the edge of the box.', s: 1.3, b: 'u.cm', uo: { lw: [.78, .25], lb: [.93, .1], st: [.94, .43], rw: [.93, .62], cm: [.83, .5] } },
      { n: 'Finish low, first time.', s: .8, b: [1, .53], uo: { lw: [.78, .25], lb: [.93, .1], st: [.94, .43], rw: [.93, .62], cm: [.83, .5] } },
    ] },
  { id: 'press', group: 1, name: 'High press', message: 'We press together or not at all. Force them to the side, then go.',
    jobs: { gk: 'Start higher than usual. Anything long behind us is yours.', def: 'Step up to halfway. Be tight to your player as the ball travels.', mid: 'Slide across and take away the pass into the middle.', fwd: 'Curve your run so they can\'t play back across.' },
    stages: [
      { u: [.48, .8, .78, 0], t: [.17, .52, 1, 0], b: 't.gk' },
      { n: 'Let the keeper play to one side. That pass is the signal.', s: 1.6, b: 't.rb', u: [.5, .84, .7, -.05] },
      { n: 'The front player curves in and shuts off the way back.', s: 1.6, b: 't.rb', p: 1, u: [.52, .86, .62, -.12] },
      { n: 'Everyone slides over. The nearest two trap them on the line.', s: 1.6, b: 't.rb', p: 2, u: [.54, .86, .55, -.17] },
      { n: 'Win it and look at goal first.', s: 1.2, b: 'u.st', u: [.55, .88, .6, -.1], uo: { st: [.87, .4] } },
    ] },
  { id: 'mid', group: 1, name: 'Mid block', message: 'Stay close together. Let them have it in front of us, not through us.',
    jobs: { gk: 'Keep talking. Move the line across with the ball.', def: 'Hold the line level. Nobody drops off alone.', mid: 'Close the gaps in the middle before you go to the ball.', fwd: 'Stand between their defenders and their midfield.' },
    stages: [
      { u: [.28, .56, .66, 0], t: [.38, .74, 1, 0], b: 't.lb' },
      { n: 'They pass across the back. We slide together and stay compact.', s: 2, b: 't.rb', u: [.28, .56, .62, -.12] },
      { n: 'It goes wide. The nearest goes to it, the rest tuck in.', s: 1.7, b: 't.rw', p: 1, u: [.25, .5, .56, -.18] },
      { n: 'A pass backwards is the signal: everyone steps up ten metres.', s: 1.8, b: 't.rb', p: 1, u: [.36, .64, .6, -.13] },
    ] },
  { id: 'low', group: 1, name: 'Low block', message: 'Protect the middle. Make them go round us.',
    jobs: { gk: 'Take charge of the six-yard box and shout early.', def: 'Stay inside the width of the box. See the ball and your player.', mid: 'Sit just in front of the defence. Block shots from the edge.', fwd: 'Drop in to help, then be the first way out.' },
    stages: [
      { u: [.13, .4, .56, 0], t: [.52, .84, 1, 0], b: 't.cm' },
      { n: 'Stay narrow, so the only space is out wide.', s: 1.7, b: 't.lw', u: [.12, .38, .52, .1] },
      { n: 'One goes out to the ball, one covers. Keep the box full.', s: 1.7, b: 't.lw', p: 2, u: [.1, .34, .46, .1] },
      { n: 'Win it, clear it to the far side, then all run out together.', s: 1.8, b: 'u.lw', u: [.24, .5, .6, -.05], uo: { lw: [.44, .12] } },
    ] },
  { id: 'win', group: 2, name: 'We win it: break', message: 'First look forward. Three runners, three seconds.',
    jobs: { gk: 'If you catch it, look up straight away.', def: 'Hold your position and squeeze up behind the attack.', mid: 'Play the first pass forward if it\'s on. Then join in.', fwd: 'Run the second we win it. Stay level with their last defender until the pass.' },
    stages: [
      { u: [.27, .56, .66, 0], t: [.46, .8, .95, 0], b: 't.cm' },
      { n: 'Two close in and win it in midfield.', s: 1.4, b: 'u.cm', p: 2 },
      { n: 'First pass forward, into the front player.', s: 1.3, b: 'u.st', u: [.33, .66, .75, 0], uo: { st: [.64, .5] }, t: [.38, .7, .85, 0] },
      { n: 'Both wide players sprint, but stay level with their last defender.', s: 1.9, b: 'u.st', u: [.44, .74, .85, 0], uo: { st: [.72, .5], lw: [.735, .2, -2], rw: [.735, .8, 2] }, t: [.26, .58, .7, 0] },
      { n: 'Slide it into the run and finish.', s: 1.3, b: 'u.rw', u: [.48, .78, .85, 0], uo: { st: [.86, .46], lw: [.9, .32], rw: [.9, .7] }, t: [.18, .5, .6, .03] },
    ] },
  { id: 'lose', group: 2, name: 'We lose it: react', message: 'Five seconds to win it back. If we can\'t, get behind the ball.',
    jobs: { gk: 'Get ready for the long ball over the top.', def: 'Don\'t dive in. Slow them down until help arrives.', mid: 'The nearest go to the ball. The rest close the middle.', fwd: 'You are the first defender. Go straight away.' },
    stages: [
      { u: [.48, .82, .92, 0], t: [.16, .46, .66, -.06], b: 'u.lw' },
      { n: 'The pass is cut out. That is the signal.', s: 1.1, b: 't.rb' },
      { n: 'The nearest three hunt it for five seconds.', s: 1.6, b: 't.rb', p: 3, u: [.44, .76, .66, -.1] },
      { n: 'They get out. Stop chasing and run back behind the ball.', s: 1.6, b: 't.cm', u: [.34, .62, .64, -.05], t: [.24, .6, .9, 0] },
      { n: 'Back in our shape. Now we wait for the next signal.', s: 1.8, b: 't.cm', u: [.27, .54, .62, 0], t: [.34, .68, .95, 0] },
    ] },
  { id: 'corner', group: 3, name: 'Our corner, played short', message: 'Short and quick, then low across goal. Two always stay back.',
    jobs: { gk: 'Come out to the edge of your box.', def: 'Two stay on halfway. Watch their fastest player.', mid: 'One goes short, one waits at the edge of the box.', fwd: 'Start together, then break to the near and far post.' },
    corner: 'ours',
    stages: [
      { b: 'u.lw' },
      { n: 'One comes short, quickly, before they are set.', s: 1.2, b: 'u.cm' },
      { n: 'Give it back round the corner. The group in the box breaks up.', s: 1.6, b: 'u.lw' },
      { n: 'Low and hard across goal. Someone at each post.', s: 1.1, b: 'u.st' },
      { n: 'Turn it in.', s: .7, b: [1, .47] },
    ] },
  { id: 'defcorner', group: 3, name: 'Their corner', message: 'Know your place before it comes in. Clear it, then everyone out.',
    jobs: { gk: 'Start in the middle of your goal. Shout if it is yours.', def: 'Guard the space in front of goal. Attack the ball, don\'t wait for it.', mid: 'One stops the short corner. One holds the edge of the box.', fwd: 'One stays up. The other guards the near post.' },
    corner: 'theirs',
    stages: [
      { b: 't.lw' },
      { n: 'It comes in low. The nearest goes to meet it.', s: 1.3, b: 'u.cb' },
      { n: 'Clear it wide, away from the middle.', s: 1.3, b: 'u.rw' },
      { n: 'Everyone runs out together, up the pitch and away from our goal.', s: 1.8, b: 'u.st' },
    ] },
];

/** Somewhere to begin a tactic of one's own: both teams in their shapes, and nobody moving yet. */
const BLANK: Stage[] = [{ u: [0.27, 0.6, 0.92, 0], t: [0.22, 0.52, 0.92, 0], b: "u.cm" }];

const SIZES: Record<string, [number, number]> = { "7-a-side": [55, 37], "9-a-side": [73, 46], "11-a-side": [100, 64] };
/** The sizes of game the ready-made tactics are for. */
export const TACTIC_FORMATS = Object.keys(SIZES);
export const formatFor = (format: string | null | undefined) => (format && SIZES[format] ? format : "11-a-side");
export const shapesFor = (format: string) => getFormationsByFormat(formatFor(format) as Parameters<typeof getFormationsByFormat>[0]);
type Position = ReturnType<typeof shapesFor>[number]["positions"][number];
const shapeOf = (format: string, id: string | null | undefined) => shapesFor(format).find((one) => one.id === id) ?? shapesFor(format)[0]!;

/** Our shirts, theirs, our keeper and theirs. */
const SHIRTS = ["#ffffff", "#dc2626", "#facc15", "#16a34a"];

type Roles = Record<Role, number> & { t: Record<number, number> };

/** Who is who in a formation, found from where they stand. The goalkeeper is always first. */
export function rolesOf(places: readonly Position[]): Roles {
  const out = places.map((place, i) => ({ i, x: place.x / 100, y: place.y, t: 0 })).slice(1);
  const low = Math.max(...out.map((one) => one.y));
  const high = Math.min(...out.map((one) => one.y));
  for (const one of out) one.t = (low - one.y) / (low - high || 1);
  type One = (typeof out)[number];
  const best = (list: One[], score: (one: One) => number) => [...list].sort((a, b) => score(a) - score(b))[0]!.i;
  const off = (one: One) => Math.abs(one.x - 0.5);
  const back = out.filter((one) => one.t < 0.3);
  const st = best(out, (one) => off(one) - one.t * 3);
  const wide = out.filter((one) => one.t >= 0.35 && one.i !== st);
  const lw = best(wide, (one) => one.x * 2 - one.t * 0.3);
  const rw = best(wide.filter((one) => one.i !== lw), (one) => -one.x * 2 - one.t * 0.3);
  const lb = best(back, (one) => one.x);
  const middles = wide.filter((one) => one.i !== lw && one.i !== rw);
  const cm = middles.length ? best(middles, (one) => off(one) + Math.abs(one.t - 0.45)) : rw;
  const others = back.filter((one) => one.i !== lb);
  return { t: Object.fromEntries(out.map((one) => [one.i, one.t])), gk: 0, st, lw, rw, lb, rb: best(back, (one) => -one.x), cm, cb: best(others.length ? others : back, off) };
}

/** Which line somebody in this place of the formation plays in. */
export function lineOf(format: string, shape: string, slot: number): Line {
  const t = rolesOf(shapeOf(format, shape).positions).t[slot];
  return t === undefined ? "gk" : t < 0.3 ? "def" : t < 0.78 ? "mid" : "fwd";
}

/** Everyone's place at a corner. Written for the side taking it from the left, and turned round for theirs. */
function cornerPlaces(kind: "ours" | "theirs", stage: number, roles: Record<Side, Roles>): Record<Side, Places> {
  const ours = kind === "ours";
  const attack = ours ? roles.u : roles.t;
  const defend = ours ? roles.t : roles.u;
  const rest = (one: Roles, skip: number[]) => Object.keys(one.t).map(Number).filter((i) => !skip.includes(i)).sort((a, b) => one.t[a]! - one.t[b]!);
  const taker: Places = { 0: [0.2, 0.5], [attack.lw]: [0.99, 0.02] };
  if (attack.cm !== attack.lw) taker[attack.cm] = [0.87, ours ? 0.17 : 0.3];
  taker[attack.st] = [0.88, 0.5];
  const more = rest(attack, [attack.lw, attack.cm, attack.st]);
  more.slice(0, 2).forEach((i, k) => (taker[i] = [0.54, 0.36 + k * 0.28]));
  const box: [number, number][] = [[0.86, 0.6], [0.79, 0.5], [0.88, 0.4], [0.78, 0.34], [0.79, 0.68], [0.7, 0.5]];
  more.slice(2).forEach((i, k) => (taker[i] = [...(box[k] ?? [0.7, 0.4])]));
  const guard: Places = { 0: [0.985, 0.5], [defend.st]: [0.56, 0.5], [defend.cb]: [0.945, 0.42] };
  const zone: [number, number][] = [[0.945, 0.5], [0.945, 0.62], [0.9, 0.33], [0.87, 0.45], [0.87, 0.56], [0.82, 0.4], [0.82, 0.62], [0.9, 0.2]];
  rest(defend, [defend.st, defend.cb]).forEach((i, k) => (guard[i] = [...(zone[k] ?? [0.8, 0.5])]));
  if (ours) {
    if (stage >= 1) taker[attack.cm] = [0.9, 0.13];
    if (stage >= 2) {
      taker[attack.lw] = [0.955, 0.13];
      taker[attack.st] = [0.945, 0.56];
      if (more[2] !== undefined) taker[more[2]] = [0.93, 0.66];
      taker[attack.cm] = [0.88, 0.2];
    }
    if (stage >= 3) {
      taker[attack.st] = [0.955, 0.55];
      taker[attack.lw] = [0.96, 0.15];
    }
    return { u: taker, t: guard };
  }
  if (stage >= 1) guard[defend.cb] = [0.92, 0.36];
  if (stage >= 2) guard[defend.rw] = [0.74, 0.1];
  if (stage >= 3) {
    for (const i of Object.keys(guard).map(Number)) if (i && i !== defend.st) guard[i] = [guard[i]![0] - 0.2, guard[i]![1]];
    guard[defend.rw] = [0.62, 0.12];
    guard[defend.st] = [0.42, 0.4];
    guard[0] = [0.94, 0.5];
    for (const i of Object.keys(taker).map(Number)) if (i && taker[i]![0] > 0.6) taker[i] = [taker[i]![0] - 0.1, taker[i]![1]];
  }
  const turned = (places: Places): Places => Object.fromEntries(Object.entries(places).map(([i, [x, y]]) => [i, [1 - x, 1 - y]]));
  return { u: turned(guard), t: turned(taker) };
}

interface Person { key: string; x: number; y: number; bend?: number | undefined; keep: boolean }
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A tactic on the pitch for these two formations, ready to play, change and save. Our shirts are `u0` to `u10` in the order of our formation's positions. */
export function buildTactic(tactic: Pick<ReadyTactic, "stages" | "corner"> | null, format: string, ours?: string | null, theirs?: string | null): DrillBoard {
  const size = formatFor(format);
  const [w, h] = SIZES[size]!;
  const sides = { u: shapeOf(size, ours).positions, t: shapeOf(size, theirs).positions };
  const roles = { u: rolesOf(sides.u), t: rolesOf(sides.t) };
  const token = w * 0.052;
  const wanted = tactic?.stages ?? BLANK;
  let shape: Record<Side, Shape> = { u: BLANK[0]!.u!, t: BLANK[0]!.t! };
  const stages = wanted.map((stage, at) => {
    shape = { u: stage.u ?? shape.u, t: stage.t ?? shape.t };
    let world: Record<Side, Places> = { u: {}, t: {} };
    if (tactic?.corner) world = cornerPlaces(tactic.corner, at, roles);
    else {
      for (const side of ["u", "t"] as const) {
        const [back, front, wide, shift] = shape[side];
        sides[side].forEach((place, i) => {
          let x = i ? back + roles[side].t[i]! * (front - back) : 0.035 + Math.max(0, back - 0.2) * 0.35;
          let y = i ? 0.5 + (place.x / 100 - 0.5) * 1.43 * wide : 0.5;
          if (side === "t") [x, y] = [1 - x, 1 - y];
          world[side][i] = [x, clamp(y + (i ? shift : 0), 0.04, 0.96)];
        });
      }
      for (const [who, to] of Object.entries(stage.uo ?? {})) world.u[roles.u[who as Role]] = to;
    }
    const at2 = stage.b;
    const holder = typeof at2 === "string" ? `${at2[0]}${roles[at2[0] as Side][at2.slice(2) as Role]}` : null;
    const people: Person[] = (["u", "t"] as const).flatMap((side) =>
      sides[side].map((_, i) => {
        const [x, y, bend] = world[side][i]!;
        return { key: `${side}${i}`, x: x * w, y: y * h, bend, keep: i === 0 || `${side}${i}` === holder };
      }),
    );
    const ball = holder ? people.find((one) => one.key === holder)! : { x: (at2 as [number, number])[0] * w, y: (at2 as [number, number])[1] * h };
    if (stage.p) {
      const away = (one: Person) => Math.hypot(one.x - ball.x, one.y - ball.y);
      const near = people.filter((one) => one.key[0] === "u" && one.key !== "u0" && one.key !== holder).sort((a, b) => away(a) - away(b));
      const inside = ball.y < h / 2 ? 1 : -1;
      ([[-0.9, 0.55], [0.35, 1.1], [-1.5, -0.6]] as const).slice(0, stage.p).forEach(([dx, dy], k) => Object.assign(near[k]!, { x: ball.x + dx * token, y: ball.y + dy * token * inside, keep: true }));
    }
    spread(people, token);
    for (const one of people) {
      one.x = clamp(one.x, 0, w);
      one.y = clamp(one.y, 0, h);
    }
    return { people, ball: { x: ball.x, y: ball.y, ...(holder ? { on: holder } : {}) } };
  });
  const goal = w > 90 ? ("full" as const) : ("youth" as const);
  const first = stages[0]!;
  const items: BoardItem[] = [
    { id: "gl", kind: "goal", size: goal, turn: 0, x: 0, y: h / 2 },
    { id: "gr", kind: "goal", size: goal, turn: 180, x: w, y: h / 2 },
    ...first.people.map((one): BoardItem => {
      const theirs = one.key[0] === "t";
      const i = Number(one.key.slice(1));
      return { id: one.key, kind: "player", team: (i ? 0 : 2) + (theirs ? 1 : 0), number: i + 1, x: one.x, y: one.y };
    }),
    { id: "ball", kind: "ball", ...first.ball },
  ];
  const steps = stages.slice(1).map((stage, i): Step => {
    const before = stages[i]!;
    const moves: Record<string, Move> = {};
    stage.people.forEach((one, k) => {
      const was = before.people[k]!;
      if (Math.hypot(one.x - was.x, one.y - was.y) > 0.4) moves[one.key] = { x: one.x, y: one.y, ...(one.bend ? { bend: one.bend } : {}) };
    });
    if (stage.ball.on !== before.ball.on || !stage.ball.on) moves["ball"] = { ...stage.ball };
    return { id: `s${i}`, seconds: wanted[i + 1]!.s ?? 2, note: wanted[i + 1]!.n ?? "", moves };
  });
  return { v: 1, pitch: { w, h, lines: "full", grid: false, tactic: true }, teams: [...SHIRTS], items, steps };
}

/** Nudges people apart until nobody stands on top of anybody else. */
function spread(people: Person[], token: number) {
  for (let round = 0; round < 40; round++) {
    for (let a = 0; a < people.length; a++) {
      for (let b = a + 1; b < people.length; b++) {
        const p = people[a]!;
        const q = people[b]!;
        if (p.keep && q.keep) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y || (q.x === p.x ? 0.01 : 0);
        const gap = Math.hypot(dx, dy);
        const push = token * 1.02 - gap;
        if (push <= 0) continue;
        const share = p.keep ? 0 : q.keep ? 1 : 0.5;
        p.x -= (dx / gap) * push * share;
        p.y -= (dy / gap) * push * share;
        q.x += (dx / gap) * push * (1 - share);
        q.y += (dy / gap) * push * (1 - share);
      }
    }
  }
}

/* ---------- whose shirt is whose ---------- */

/** Who starts where in the line-up, by the order of the formation's positions, and which of them are the viewer's own. */
export interface TacticLineup {
  shape: string;
  names: (string | null)[];
  numbers: (number | null)[];
  mine: number[];
}

/** The names and rings to put on our shirts, when the line-up plays the shape the tactic was made for. The drawing itself never holds a name. */
export function dress(board: DrillBoard, shape: string | null, lineup: TacticLineup | null): { board: DrillBoard; names: Record<string, string>; mine: string[] } {
  if (!lineup || !shape || lineup.shape !== shape) return { board, names: {}, mine: [] };
  const names = Object.fromEntries(lineup.names.flatMap((name, i) => (name ? [[`u${i}`, name]] : [])));
  const items = board.items.map((item) => {
    const number = item.kind === "player" && /^u\d+$/.test(item.id) ? lineup.numbers[Number(item.id.slice(1))] : null;
    return item.kind === "player" && number && number > 0 && number < 100 ? { ...item, number } : item;
  });
  return { board: { ...board, items }, names, mine: lineup.mine.map((i) => `u${i}`) };
}
