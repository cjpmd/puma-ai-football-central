// A drill as a 3D scene: grass, goals, equipment and footballers who run, pass and shoot. What happens is worked out from the
// drill alone, so any moment of it can be drawn on its own: going back, slowing down and waiting for the voice all just work.
import * as THREE from "three";

import { type BoardItem, type DrillBoard, distance, GOALS, pathsOf, playingTime, spotsAfter, spotsDuring, tokenSize, type Vec } from "./drill-board";
import { type Figure, figureShapes, type Kit, makeFigure } from "./drill-3d-figure";
import { readableOn } from "./shirt";

/* ---------- what happens, sampled ---------- */

const RATE = 40;

interface Track {
  x: Float32Array;
  y: Float32Array;
  /** Metres covered so far: the legs turn over with it. */
  gone: Float32Array;
  speed: Float32Array;
  facing: Float32Array;
}
interface Kick {
  at: number;
  by: string;
  towards: number;
  /** Thrown, not kicked: a keeper's one hand or a throw-in's two. */
  thrown: "one" | "both" | null;
}
interface Dive {
  at: number;
  by: string;
  side: number;
}

const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

function tracksOf(board: DrillBoard, grown: number) {
  const length = playingTime(board);
  const count = Math.max(2, Math.ceil(length * RATE) + 1);
  const starts = board.steps.map((_, i) => board.steps.slice(0, i).reduce((sum, one) => sum + one.seconds, 0));
  const make = (): Track => ({ x: new Float32Array(count), y: new Float32Array(count), gone: new Float32Array(count), speed: new Float32Array(count), facing: new Float32Array(count) });
  const tracks = new Map(board.items.map((item) => [item.id, make()]));
  const people = board.items.filter((item) => item.kind === "player" || item.kind === "coach");
  const balls = board.items.filter((item) => item.kind === "ball");
  const goals = board.items.filter((item) => item.kind === "goal");
  const holders = new Map(balls.map((ball) => [ball.id, new Array<string | undefined>(count)]));
  const stepAt = (n: number) => {
    const time = Math.min(length, n / RATE);
    let i = starts.length - 1;
    while (i > 0 && starts[i]! > time + 1e-6) i--;
    return { i, part: board.steps[i] ? Math.min(1, Math.max(0, (time - starts[i]!) / board.steps[i]!.seconds)) : 0 };
  };

  for (let n = 0; n < count; n++) {
    const { i, part } = stepAt(n);
    const spots = board.steps.length ? spotsDuring(board, i, part) : spotsAfter(board, 0);
    for (const item of board.items) {
      const track = tracks.get(item.id)!;
      const spot = spots[item.id]!;
      track.x[n] = spot.x;
      track.y[n] = spot.y;
      if (n) track.gone[n] = track.gone[n - 1]! + Math.hypot(spot.x - track.x[n - 1]!, spot.y - track.y[n - 1]!);
      if (item.kind === "ball") holders.get(item.id)![n] = spot.on;
    }
  }
  for (const track of tracks.values()) for (let n = 0; n < count; n++) track.speed[n] = ((track.gone[Math.min(count - 1, n + 2)]! - track.gone[Math.max(0, n - 2)]!) * RATE) / Math.max(1, Math.min(count - 1, n + 2) - Math.max(0, n - 2));

  // Who strikes the ball, and where to.
  const kicks: Kick[] = [];
  const dives: Dive[] = [];
  const inNet = new Map<string, Vec & { from: number }>();
  board.steps.forEach((step, i) => {
    const from = spotsAfter(board, i);
    const to = spotsAfter(board, i + 1);
    for (const ball of balls) {
      const move = step.moves[ball.id];
      if (!move) continue;
      const a = from[ball.id]!;
      const b = to[ball.id]!;
      if (a.on && distance(a, b) > 0.5) {
        const by = board.items.find((item) => item.id === a.on);
        const caught = by?.kind === "player" && by.team === 3 && i > 0;
        kicks.push({ at: starts[i]!, by: a.on, towards: Math.atan2(b.x - a.x, b.y - a.y), thrown: caught ? "one" : /^then .*\bthrow\b|^throw\b/i.test(step.note) ? "both" : null });
      }
      if (b.on) continue;
      const goal = goals.find((one) => distance(one, b) < (one.kind === "goal" ? GOALS[one.size].w * grown * 0.6 : 0));
      if (!goal || goal.kind !== "goal") continue;
      const away = distance(a, b) || 1;
      const deep = GOALS[goal.size].d * grown * 0.55;
      inNet.set(`${ball.id} ${i}`, { x: ((b.x - a.x) / away) * deep, y: ((b.y - a.y) / away) * deep, from: i });
      const keeper = people.find((one) => one.kind === "player" && one.team === 3 && distance(to[one.id]!, b) < 9 * grown);
      if (keeper) {
        // Which hand it is on, from where the keeper stands facing the shot.
        const look = Math.atan2(a.x - to[keeper.id]!.x, a.y - to[keeper.id]!.y);
        const off = (b.x - to[keeper.id]!.x) * Math.cos(look) - (b.y - to[keeper.id]!.y) * Math.sin(look);
        dives.push({ at: starts[i]! + step.seconds * 0.62, by: keeper.id, side: off > 0 ? 1 : -1 });
      }
    }
  });

  // Everyone faces the way they run, and turns to the ball when they slow down.
  const ballNear = (n: number, at: Vec) => {
    let best: Vec | null = null;
    let least = Infinity;
    for (const ball of balls) {
      const track = tracks.get(ball.id)!;
      // A spare ball lying about isn't worth watching.
      const busy = track.gone[count - 1]! > 0.5 ? 0 : 1000;
      const away = Math.hypot(track.x[n]! - at.x, track.y[n]! - at.y) + busy;
      if (away < least) {
        least = away;
        best = { x: track.x[n]!, y: track.y[n]! };
      }
    }
    return best;
  };
  const middle = { x: board.pitch.w / 2, y: board.pitch.h / 2 };
  for (const one of people) {
    const track = tracks.get(one.id)!;
    const keeper = one.kind === "player" && one.team === 3;
    let facing: number | null = null;
    for (let n = 0; n < count; n++) {
      const at = { x: track.x[n]!, y: track.y[n]! };
      const holds = balls.some((ball) => holders.get(ball.id)![n] === one.id);
      const kicking = kicks.find((kick) => kick.by === one.id && n / RATE > kick.at - 0.35 && n / RATE < kick.at + 0.3);
      const look = holds ? middle : (ballNear(n, at) ?? middle);
      let want: number = distance(at, look) > 0.3 ? Math.atan2(look.x - at.x, look.y - at.y) : (facing ?? 0);
      const quick = track.speed[n]! / grown;
      if (quick > (keeper ? 2.6 : 0.7)) {
        const ahead = Math.min(count - 1, n + 4);
        const behind = Math.max(0, n - 1);
        want = Math.atan2(track.x[ahead]! - track.x[behind]!, track.y[ahead]! - track.y[behind]!);
      } else if (holds && facing !== null) want = facing;
      if (kicking) want = kicking.towards;
      // Nobody turns round in the middle of a dive.
      if (facing !== null && dives.some((dive) => dive.by === one.id && n / RATE > dive.at - 0.3 && n / RATE < dive.at + 1.3)) want = facing;
      const now: number = facing === null ? want : facing + turnBetween(facing, want) * (kicking ? 0.3 : 0.16);
      facing = now;
      track.facing[n] = now;
    }
  }

  // The ball is just ahead of whoever has it, touched on with each stride, and a pass goes from foot to foot.
  const atFoot = (who: string, n: number): Vec => {
    const track = tracks.get(who)!;
    const quick = Math.min(1, track.speed[n]! / grown / 2);
    const reach = grown * (0.36 + quick * (0.26 + 0.2 * Math.sin((track.gone[n]! / (2.3 * grown)) * Math.PI * 2)));
    const f = track.facing[n]!;
    return { x: track.x[n]! + Math.sin(f) * reach - Math.cos(f) * grown * 0.1, y: track.y[n]! + Math.cos(f) * reach + Math.sin(f) * grown * 0.1 };
  };
  const heights = new Map(balls.map((ball) => [ball.id, new Float32Array(count)]));
  for (const ball of balls) {
    const track = tracks.get(ball.id)!;
    const held = holders.get(ball.id)!;
    const raw = { x: track.x.slice(), y: track.y.slice() };
    const high = heights.get(ball.id)!;
    let rest: Vec = { x: 0, y: 0 };
    let lie = 0;
    for (let n = 0; n < count; n++) {
      const { i, part } = stepAt(n);
      const on = held[n];
      if (on) {
        const foot = atFoot(on, n);
        track.x[n] = foot.x;
        track.y[n] = foot.y;
        const keeper = board.items.find((item) => item.id === on);
        // A keeper picks it up.
        // In the arms, close in front, not out at the feet.
        if (keeper?.kind === "player" && keeper.team === 3) {
          const who = tracks.get(on)!;
          track.x[n] = who.x[n]! + Math.sin(who.facing[n]!) * grown * 0.36;
          track.y[n] = who.y[n]! + Math.cos(who.facing[n]!) * grown * 0.36;
        }
        const hands = keeper?.kind === "player" && keeper.team === 3 ? 0.95 * grown : 0;
        high[n] = n ? high[n - 1]! + (hands - high[n - 1]!) * 0.25 : hands;
        rest = { x: 0, y: 0 };
        lie = 0;
        continue;
      }
      const move = board.steps[i]?.moves[ball.id];
      if (!move) {
        track.x[n] = raw.x[n]! + rest.x;
        track.y[n] = raw.y[n]! + rest.y;
        high[n] = lie;
        continue;
      }
      const first = Math.round(starts[i]! * RATE);
      const last = Math.min(count - 1, Math.round((starts[i]! + board.steps[i]!.seconds) * RATE));
      const before = spotsAfter(board, i)[ball.id]!;
      const after = spotsAfter(board, i + 1)[ball.id]!;
      const a = before.on ? atFoot(before.on, first) : { x: before.x + rest.x, y: before.y + rest.y };
      const net = inNet.get(`${ball.id} ${i}`);
      const b = after.on ? atFoot(after.on, last) : { x: after.x + (net?.x ?? 0), y: after.y + (net?.y ?? 0) };
      track.x[n] = raw.x[n]! + (a.x - before.x) * (1 - part) + (b.x - after.x) * part;
      track.y[n] = raw.y[n]! + (a.y - before.y) * (1 - part) + (b.y - after.y) * part;
      const start = before.on && board.items.some((item) => item.id === before.on && item.kind === "player" && item.team === 3) ? 0.95 * grown : 0;
      // A shot rises into the net and drops; a long pass skips off the grass.
      const rise = net ? Math.sin(Math.min(1, part * 1.15) * Math.PI) * 0.85 * grown : Math.sin(part * Math.PI) * Math.max(0, distance(a, b) - 14 * grown) * 0.05;
      high[n] = start * Math.max(0, 1 - part * 2.2) + rise;
      if (part > 0.995 || n === last) {
        rest = { x: b.x - after.x, y: b.y - after.y };
        lie = 0;
      }
    }
    for (let n = 1; n < count; n++) track.gone[n] = track.gone[n - 1]! + Math.hypot(track.x[n]! - track.x[n - 1]!, track.y[n]! - track.y[n - 1]!);
  }

  // What the camera looks at: the ball in play, well smoothed both ways so it starts to move a little before the ball does.
  const eye = { x: new Float32Array(count), y: new Float32Array(count) };
  const main = balls.slice().sort((a, b) => tracks.get(b.id)!.gone[count - 1]! - tracks.get(a.id)!.gone[count - 1]!)[0];
  for (let n = 0; n < count; n++) {
    let focus: Vec = main ? { x: tracks.get(main.id)!.x[n]!, y: tracks.get(main.id)!.y[n]! } : middle;
    // Two balls in play: stay with the one that is moving.
    for (const ball of balls) if (ball !== main && tracks.get(ball.id)!.speed[n]! > 1 && tracks.get(main!.id)!.speed[n]! < 0.2) focus = { x: tracks.get(ball.id)!.x[n]!, y: tracks.get(ball.id)!.y[n]! };
    eye.x[n] = focus.x;
    eye.y[n] = focus.y;
  }
  for (const line of [eye.x, eye.y])
    for (let pass = 0; pass < 2; pass++) {
      for (let n = 1; n < count; n++) line[n] = line[n - 1]! + (line[n]! - line[n - 1]!) * 0.045;
      for (let n = count - 2; n >= 0; n--) line[n] = line[n + 1]! + (line[n]! - line[n + 1]!) * 0.045;
    }
  return { tracks, kicks, dives, heights, holders, eye, count, starts };
}

const read = (line: Float32Array, at: number) => {
  const n = Math.min(line.length - 1, Math.max(0, at));
  const low = Math.floor(n);
  const high = Math.min(line.length - 1, low + 1);
  return line[low]! + (line[high]! - line[low]!) * (n - low);
};
const readTurn = (line: Float32Array, at: number) => {
  const low = Math.min(line.length - 1, Math.max(0, Math.floor(at)));
  const high = Math.min(line.length - 1, low + 1);
  return line[low]! + turnBetween(line[low]!, line[high]!) * Math.min(1, Math.max(0, at - low));
};

/* ---------- how it looks ---------- */

const SKIN = ["#f0c6a4", "#e0ab85", "#c68863", "#9a6240", "#6d432b", "#f3d0b3"];
const HAIR = ["#1d1714", "#3b2618", "#5d3d22", "#0f0d0c", "#8a5a2c", "#c9a05a"];
const pick = <T>(list: T[], key: string, salt: number) => list[[...key].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7 + salt * 101) % list.length]!;

function paint(w: number, h: number, draw: (at: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';

/** Two mown strips, light and dark, with blades and wear in them. */
const grass = () =>
  paint(1024, 1024, (at) => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [x, colour] of [[0, "#4b9440"], [512, "#3f8537"]] as const) {
      at.fillStyle = colour;
      at.fillRect(x, 0, 512, 1024);
    }
    for (let i = 0; i < 160; i++) {
      const x = random() * 1024;
      const y = random() * 1024;
      const r = 25 + random() * 90;
      for (const dx of [-1024, 0, 1024])
        for (const dy of [-1024, 0, 1024]) {
          const patch = at.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          patch.addColorStop(0, i % 2 ? "rgba(20,60,15,.05)" : "rgba(170,215,110,.045)");
          patch.addColorStop(1, "rgba(0,0,0,0)");
          at.fillStyle = patch;
          at.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
        }
    }
    for (let i = 0; i < 26000; i++) {
      at.strokeStyle = random() > 0.5 ? `rgba(190,230,130,${0.05 + random() * 0.09})` : `rgba(15,50,12,${0.05 + random() * 0.1})`;
      at.lineWidth = 1 + random();
      const x = random() * 1024;
      const y = random() * 1024;
      at.beginPath();
      at.moveTo(x, y);
      at.lineTo(x + random() * 4 - 2, y + 3 + random() * 7);
      at.stroke();
    }
  });

const net = () =>
  paint(64, 64, (at) => {
    at.strokeStyle = "rgba(255,255,255,.95)";
    at.lineWidth = 7;
    at.strokeRect(0, 0, 64, 64);
  });

/** A football: black patches where the corners of a twenty-sided solid would be. */
function football() {
  const patches = new THREE.IcosahedronGeometry(1).getAttribute("position");
  const corners: THREE.Vector3[] = [];
  for (let i = 0; i < patches.count; i++) {
    const corner = new THREE.Vector3().fromBufferAttribute(patches, i).normalize();
    if (!corners.some((one) => one.distanceTo(corner) < 0.1)) corners.push(corner);
  }
  return paint(512, 256, (at) => {
    const image = at.createImageData(512, 256);
    const here = new THREE.Vector3();
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 512; x++) {
        const u = (x / 512) * Math.PI * 2;
        const v = (y / 256) * Math.PI;
        here.set(-Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v));
        const near = corners.map((one) => one.angleTo(here)).sort((a, b) => a - b);
        const seam = near[1]! - near[0]! < 0.035 && near[0]! > 0.36;
        const shade = near[0]! < 0.34 ? 26 : seam ? 150 : 246;
        image.data.set([shade, shade, shade + 3, 255], (y * 512 + x) * 4);
      }
    at.putImageData(image, 0, 0);
  });
}

const darker = (colour: string, by: number) => `#${new THREE.Color(colour).multiplyScalar(by).getHexString()}`;

export type View = "follow" | "round";
export interface Moment {
  /** Seconds into the drill. */
  time: number;
  /** Seconds since the page opened, for breathing. */
  now: number;
  view: View;
  /** Radians round from where the camera starts. */
  spin: number;
  width: number;
  height: number;
  /** The picture is waiting for the voice, so nobody should be stuck in the middle of a kick. */
  waiting?: boolean;
}

export function createDrill3D(board: DrillBoard) {
  const { w, h, lines } = board.pitch;
  // Bigger than life on a big area, or nobody could be made out: the shirts in the flat drawing are too.
  const grown = Math.max(1, (tokenSize(board) * 1.28) / 1.8);
  const kitSize = Math.max(1, grown * 0.72);
  const { tracks, kicks, dives, heights, holders, eye, starts, count } = tracksOf(board, grown);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#3f8537");
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 2000);
  const bin: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(thing: T) => {
    bin.push(thing);
    return thing;
  };
  const plain = (colour: THREE.ColorRepresentation, rough = 0.75) => keep(new THREE.MeshStandardMaterial({ color: colour, roughness: rough }));

  /* ---------- light ---------- */
  const reach = Math.hypot(w, h) / 2 + 6 * grown;
  scene.add(new THREE.HemisphereLight("#f4f8ff", "#4f7a3c", 1.55));
  const sun = new THREE.DirectionalLight("#fff3dc", 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 6 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05 * grown;
  sun.shadow.radius = 5;
  sun.target.position.set(w / 2, 0, h / 2);
  scene.add(sun, sun.target);

  /* ---------- the grass and what is painted on it ---------- */
  const turf = keep(grass());
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping;
  const strip = Math.max(5, Math.max(w, h) / 9);
  const far = Math.max(w, h) * 7;
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(far, far)), keep(new THREE.MeshStandardMaterial({ map: turf, roughness: 1 })));
  turf.repeat.set(far / (strip * 2), far / (strip * 2));
  turf.offset.set(((w / 2 - far / 2) / (strip * 2)) % 1, 0);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(w / 2, 0, h / 2);
  ground.receiveShadow = true;
  scene.add(ground);

  let layer = 0;
  const flat = (colour: string, opacity: number) => keep(new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  /** A stripe of paint along some places. */
  const ribbon = (points: Vec[], wide: number, material: THREE.Material, dash?: [number, number]) => {
    const places: number[] = [];
    const faces: number[] = [];
    // Unbroken: the two edges turn each corner together, so nothing overlaps and shows twice.
    if (!dash) {
      const line = points.filter((point, i) => !i || distance(point, points[i - 1]!) > 1e-6);
      const ring = line.length > 2 && distance(line[0]!, line[line.length - 1]!) < 1e-6;
      line.forEach((here, i) => {
        const before = line[i - 1] ?? (ring ? line[line.length - 2] : undefined);
        const after = line[i + 1] ?? (ring ? line[1] : undefined);
        const way = (a: Vec, b: Vec) => ({ x: (b.x - a.x) / distance(a, b), y: (b.y - a.y) / distance(a, b) });
        const into = way(before ?? here, before ? here : after!);
        const out = after ? way(here, after) : into;
        const long = Math.hypot(into.x + out.x, into.y + out.y) || 1;
        const side = { x: -(into.y + out.y) / long, y: (into.x + out.x) / long };
        const half = wide / 2 / Math.max(0.5, side.x * -out.y + side.y * out.x);
        places.push(here.x + side.x * half, 0, here.y + side.y * half, here.x - side.x * half, 0, here.y - side.y * half);
        if (i) faces.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
      });
    }
    let gone = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const long = distance(a, b);
      if (!long || !dash) continue;
      const nx = (-(b.y - a.y) / long) * (wide / 2);
      const ny = ((b.x - a.x) / long) * (wide / 2);
      const shown = (gone + 1e-6) % (dash[0] + dash[1]) < dash[0];
      gone += long;
      if (!shown) continue;
      const at = places.length / 3;
      places.push(a.x + nx, 0, a.y + ny, a.x - nx, 0, a.y - ny, b.x + nx, 0, b.y + ny, b.x - nx, 0, b.y - ny);
      faces.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
    shape.setIndex(faces);
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.y = 0.012 * grown;
    mesh.renderOrder = ++layer;
    return mesh;
  };
  const chalk = keep(new THREE.MeshBasicMaterial({ color: "#f3f7ef", side: THREE.DoubleSide }));
  const thick = Math.max(0.12, tokenSize(board) * 0.05);
  const painted = (points: Vec[]) => {
    const line = ribbon(points, thick, chalk);
    bin.push(line.geometry);
    line.receiveShadow = true;
    scene.add(line);
  };
  const box = (x: number, y: number, wide: number, high: number): Vec[] => [{ x, y }, { x: x + wide, y }, { x: x + wide, y: y + high }, { x, y: y + high }, { x, y }];
  painted(box(0, 0, w, h));
  if (lines !== "none") {
    const k = lines === "full" ? w / 105 : w / 52.5;
    const ky = h / 68;
    const arc = (cx: number, from: number, to: number) => painted(Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60).map((a) => ({ x: cx + Math.cos(a) * 9.15 * k, y: h / 2 + Math.sin(a) * 9.15 * ky })));
    const spot = (x: number) => {
      const dot = new THREE.Mesh(keep(new THREE.CircleGeometry(thick * 1.5, 20)), chalk);
      dot.rotation.x = -Math.PI / 2;
      dot.position.set(x, 0.014 * grown, h / 2);
      scene.add(dot);
    };
    const boxes = (goal: number, inwards: 1 | -1) => {
      for (const [deep, half] of [[16.5, 20.16], [5.5, 9.16]] as const) painted(box(goal, h / 2 - half * ky, inwards * deep * k, half * 2 * ky));
      if (inwards === 1) arc(11 * k, -0.925, 0.925);
      else arc(w - 11 * k, Math.PI - 0.925, Math.PI + 0.925);
      spot(goal + inwards * 11 * k);
    };
    boxes(w, -1);
    if (lines === "full") {
      boxes(0, 1);
      painted([{ x: w / 2, y: 0 }, { x: w / 2, y: h }]);
      arc(w / 2, 0, Math.PI * 2);
      spot(w / 2);
    } else arc(0, -Math.PI / 2, Math.PI / 2);
  }

  /* ---------- equipment ---------- */
  const solid = (shape: THREE.BufferGeometry, material: THREE.Material, to: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(shape), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    to.add(mesh);
    return mesh;
  };
  const tube = (points: [number, number, number][], thickness: number, material: THREE.Material, to: THREE.Object3D, closed = false) =>
    solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((one) => new THREE.Vector3(...one)), closed, "centripetal"), points.length * 10, thickness, 8, closed), material, to);
  const bar = (a: [number, number, number], b: [number, number, number], thickness: number, material: THREE.Material, to: THREE.Object3D) =>
    solid(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, thickness, 10), material, to);
  const cone = (x: number, y: number, colour: string) => {
    const shape = new THREE.LatheGeometry([[0.05, 0.13], [0.07, 0.13], [0.13, 0.05], [0.2, 0.02], [0.2, 0]].map(([r, up]) => new THREE.Vector2(r! * kitSize * 1.5, up! * kitSize * 1.5)), 24);
    const material = plain(colour, 0.5);
    material.side = THREE.DoubleSide;
    solid(shape, material, scene, x, 0.01, y);
  };
  /** Flat things that always face whoever is looking. */
  const standing: THREE.Group[] = [];
  const white = plain("#f7f7f7", 0.35);
  const mesh = keep(net());
  const group = (item: Vec, turn = 0) => {
    const at = new THREE.Group();
    at.position.set(item.x, 0, item.y);
    at.rotation.y = (-turn * Math.PI) / 180;
    scene.add(at);
    return at;
  };
  for (const item of board.items) {
    switch (item.kind) {
      case "cone":
        cone(item.x, item.y, item.colour);
        break;
      case "area": {
        const tint = new THREE.Mesh(keep(new THREE.PlaneGeometry(item.w, item.h)), flat(item.colour, 0.13));
        tint.rotation.x = -Math.PI / 2;
        tint.position.set(item.x + item.w / 2, 0.01 * grown, item.y + item.h / 2);
        scene.add(tint);
        const edge = ribbon(box(item.x, item.y, item.w, item.h), thick * 0.9, flat(item.colour, 0.95));
        bin.push(edge.geometry);
        scene.add(edge);
        if (item.cones) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) cone(item.x + x * item.w, item.y + y * item.h, item.colour);
        break;
      }
      case "line": {
        const long = Math.hypot(item.dx, item.dy);
        const count = item.dotted ? Math.max(2, Math.round(long / (thick * 2.4))) * 2 : 1;
        const line = ribbon(Array.from({ length: count + 1 }, (_, i) => ({ x: item.x + (item.dx * i) / count, y: item.y + (item.dy * i) / count })), thick, flat(item.colour, 0.9), item.dotted ? [long / count, long / count] : undefined);
        bin.push(line.geometry);
        scene.add(line);
        break;
      }
      case "goal": {
        const size = GOALS[item.size];
        const at = group(item, item.turn);
        const half = (size.w * kitSize) / 2;
        const high = size.h * kitSize;
        const deep = size.d * kitSize;
        const lip = deep * 0.4;
        const post = 0.06 * kitSize * (item.size === "small" ? 0.7 : 1);
        for (const side of [-half, half]) {
          bar([0, 0, side], [0, high, side], post, white, at);
          bar([0, high, side], [-lip, high, side], post * 0.5, white, at);
          bar([-lip, high, side], [-deep, 0, side], post * 0.5, white, at);
          bar([0, post * 0.4, side], [-deep, post * 0.4, side], post * 0.5, white, at);
        }
        bar([0, high, -half - post], [0, high, half + post], post, white, at);
        bar([-deep, post * 0.4, -half], [-deep, post * 0.4, half], post * 0.5, white, at);
        const hole = 0.16 * kitSize;
        /** Netting between corners, with its holes the same size everywhere. */
        const sheet = (corners: [number, number, number][], uv: [number, number][]) => {
          const shape = new THREE.BufferGeometry();
          shape.setAttribute("position", new THREE.Float32BufferAttribute(corners.flat(), 3));
          shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv.flatMap(([a, b]) => [a / hole, b / hole]), 2));
          shape.setIndex(corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
          shape.computeVertexNormals();
          at.add(new THREE.Mesh(keep(shape), netting));
        };
        mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
        mesh.generateMipmaps = true;
        const netting = keep(new THREE.MeshBasicMaterial({ map: mesh, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
        const slope = Math.hypot(high, deep - lip);
        sheet([[-lip, high, -half], [-lip, high, half], [-deep, 0, half], [-deep, 0, -half]], [[0, 0], [half * 2, 0], [half * 2, slope], [0, slope]]);
        sheet([[0, high, -half], [0, high, half], [-lip, high, half], [-lip, high, -half]], [[0, 0], [half * 2, 0], [half * 2, lip], [0, lip]]);
        for (const side of [-half, half]) sheet([[0, 0, side], [0, high, side], [-lip, high, side], [-deep, 0, side]], [[0, 0], [0, high], [lip, high], [deep, 0]]);
        break;
      }
      case "ladder": {
        const at = group(item, item.turn);
        const yellow = plain("#fde047", 0.6);
        const long = 4 * kitSize;
        const wide = 0.25 * kitSize;
        for (const side of [-wide, wide]) bar([-long / 2, 0.03, side], [long / 2, 0.03, side], 0.025 * kitSize, yellow, at);
        for (let i = 0; i <= 8; i++) bar([-long / 2 + (long * i) / 8, 0.03, -wide], [-long / 2 + (long * i) / 8, 0.03, wide], 0.025 * kitSize, yellow, at);
        break;
      }
      case "pole": {
        const at = group(item);
        solid(new THREE.CylinderGeometry(0.14 * kitSize, 0.17 * kitSize, 0.07 * kitSize, 20), plain("#1f2937"), at, 0, 0.035 * kitSize);
        solid(new THREE.CylinderGeometry(0.028 * kitSize, 0.028 * kitSize, 1.6 * kitSize, 12), plain("#facc15", 0.5), at, 0, 0.83 * kitSize);
        break;
      }
      case "mannequin": {
        const at = group(item, 0);
        standing.push(at);
        at.scale.setScalar(grown * 0.98);
        const orange = plain("#ff8a1f", 0.5);
        const pipe = 0.022;
        tube([[0, 1.5, -0.1], [0, 1.64, -0.11], [0, 1.76, 0], [0, 1.64, 0.11], [0, 1.5, 0.1]], pipe, orange, at);
        tube([[0, 1.5, 0.1], [0, 1.45, 0.24], [0, 1.2, 0.27], [0, 0.85, 0.2], [0, 0.45, 0.15], [0, 0.05, 0.17]], pipe, orange, at);
        tube([[0, 1.5, -0.1], [0, 1.45, -0.24], [0, 1.2, -0.27], [0, 0.85, -0.2], [0, 0.45, -0.15], [0, 0.05, -0.17]], pipe, orange, at);
        for (let i = 0; i < 7; i++) {
          const up = 0.86 + i * 0.095;
          const half = 0.2 + Math.sin(Math.min(1, i / 5) * Math.PI * 0.5) * 0.065;
          bar([0, up, -half], [0, up, half], 0.01, orange, at);
        }
        for (let i = -2; i <= 2; i++) bar([0, 0.84, i * 0.075], [0, 1.47, i * 0.085], 0.01, orange, at);
        for (const side of [-0.055, 0.055]) bar([0, 0.05, side], [0, 0.85, side], 0.014, orange, at);
        solid(new THREE.BoxGeometry(0.3, 0.05, 0.46), plain("#1f2937"), at, 0, 0.025);
        break;
      }
      default:
    }
  }

  /* ---------- people ---------- */
  const shapes = figureShapes();
  bin.push(...Object.values(shapes));
  const skins = new Map(SKIN.map((colour) => [colour, plain(colour, 0.65)]));
  const hairs = new Map(HAIR.map((colour) => [colour, plain(colour, 0.9)]));
  const boots = ["#f8fafc", "#111827", "#f97316", "#e11d48"].map((colour) => plain(colour, 0.4));
  const cloth = new Map<string, THREE.MeshStandardMaterial>();
  const clothOf = (colour: string) => {
    if (!cloth.has(colour)) cloth.set(colour, plain(colour, 0.82));
    return cloth.get(colour)!;
  };
  const tags = new THREE.Group();
  const people = board.items.flatMap((item): { item: BoardItem; figure: Figure; root: THREE.Group; tag: THREE.Sprite; keeper: boolean }[] => {
    if (item.kind !== "player" && item.kind !== "coach") return [];
    const player = item.kind === "player" ? item : null;
    const coach = !player;
    const colour = player ? (board.teams[player.team] ?? "#ffffff") : "#111827";
    // A match's own kit, where the team is wearing it.
    const worn = player ? (board.kits?.[player.team] ?? null) : null;
    const lined = worn && ["stripes", "pinstripes", "hoops", "halves", "band", "sash", "chevron"].includes(worn.pattern) ? worn : null;
    const trim = readableOn(colour);
    const text = player ? String(player.number) : "C";
    const keeper = player?.team === 3;
    const back = keep(
      paint(512, 256, (at) => {
        at.fillStyle = colour;
        at.fillRect(0, 0, 512, 256);
        if (lined) {
          at.fillStyle = lined.stripeColor;
          if (lined.pattern === "stripes" || lined.pattern === "pinstripes") for (let x = 0; x < 512; x += 64) at.fillRect(x + 16, 0, lined.pattern === "stripes" ? 32 : 8, 256);
          else if (lined.pattern === "hoops") for (let y = 16; y < 256; y += 80) at.fillRect(0, y, 512, 40);
          else if (lined.pattern === "halves") at.fillRect(128, 0, 256, 256);
          else at.fillRect(0, 96, 512, 56);
        }
        // Folds and a darker side, so a plain shirt isn't a flat patch of colour.
        for (let i = 0; i < 14; i++) {
          const x = (i * 97) % 512;
          const fold = at.createLinearGradient(x - 22, 0, x + 22, 0);
          fold.addColorStop(0, "rgba(0,0,0,0)");
          fold.addColorStop(0.5, i % 2 ? "rgba(0,0,0,.07)" : "rgba(255,255,255,.07)");
          fold.addColorStop(1, "rgba(0,0,0,0)");
          at.fillStyle = fold;
          at.fillRect(x - 22, 0, 44, 256);
        }
        at.fillStyle = trim;
        at.globalAlpha = 0.9;
        for (const x of [0, 256, 512]) at.fillRect(x - 7, 0, 14, 256);
        at.globalAlpha = 1;
        at.textAlign = "center";
        at.textBaseline = "middle";
        const number = (x: number, y: number, size: number) => {
          at.save();
          at.translate(x, y);
          // The shirt is wider than it is tall for its share of the picture.
          // It is wrapped on from the other side, so it is painted back to front.
          at.scale(-0.92, 1);
          at.font = `700 ${size}px ${FONT}`;
          if (lined) {
            // Through a pattern a number needs an edge of the shirt's own colour.
            at.strokeStyle = colour;
            at.lineWidth = size * 0.2;
            at.lineJoin = "round";
            at.strokeText(text, 0, 0);
          }
          at.fillText(text, 0, 0);
          at.restore();
        };
        number(384, 128, 150);
        number(98, 92, 48);
      }),
    );
    const shirt = keep(new THREE.MeshStandardMaterial({ map: back, roughness: 0.82 }));
    const low = coach || keeper ? darker(colour, 0.62) : colour === "#ffffff" || colour === "#facc15" ? "#1f2937" : darker(colour, 0.55);
    const kit: Kit = {
      shirt,
      sleeve: clothOf(worn?.sleeveColor ?? colour),
      trim: clothOf(trim === "#ffffff" ? "#f4f4f5" : trim),
      shorts: clothOf(worn?.shortsColor ?? low),
      sock: clothOf(worn?.socksColor ?? (coach ? low : colour)),
      skin: skins.get(pick(SKIN, item.id, 1))!,
      hair: hairs.get(pick(HAIR, item.id, 2))!,
      boot: pick(boots, item.id, 3),
      ...(keeper ? { glove: clothOf("#f8fafc") } : {}),
    };
    const figure = makeFigure(shapes, kit);
    const root = new THREE.Group();
    root.scale.setScalar(grown);
    root.add(figure.body);
    scene.add(root);
    const label = keep(
      paint(192, 112, (at) => {
        at.fillStyle = "rgba(0,0,0,.3)";
        at.beginPath();
        at.roundRect(18, 20, 156, 80, 40);
        at.fill();
        at.fillStyle = "#ffffff";
        at.beginPath();
        at.roundRect(18, 14, 156, 80, 40);
        at.fill();
        at.fillStyle = colour;
        at.strokeStyle = "rgba(0,0,0,.25)";
        at.lineWidth = 3;
        at.beginPath();
        at.arc(58, 54, 21, 0, Math.PI * 2);
        at.fill();
        at.stroke();
        at.fillStyle = "#111827";
        at.font = `700 62px ${FONT}`;
        at.textAlign = "center";
        at.textBaseline = "middle";
        at.fillText(text, 122, 57);
      }),
    );
    const tag = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: label, depthTest: false, transparent: true })));
    tag.scale.set(1.0 * grown, 0.583 * grown, 1);
    tag.renderOrder = 10000;
    tags.add(tag);
    return [{ item, figure, root, tag, keeper }];
  });
  scene.add(tags);

  /* ---------- the balls ---------- */
  const leather = keep(new THREE.MeshStandardMaterial({ map: keep(football()), roughness: 0.4 }));
  const size = 0.155 * grown;
  const round = keep(new THREE.SphereGeometry(size, 28, 20));
  const balls = board.items.flatMap((item) => {
    if (item.kind !== "ball") return [];
    const ball = new THREE.Mesh(round, leather);
    ball.castShadow = true;
    scene.add(ball);
    return [{ item, ball, last: { x: item.x, y: item.y } }];
  });

  /* ---------- the coach's lines for the move being played ---------- */
  const passes = flat("#ffffff", 0.62);
  const runs = flat("#fde047", 0.72);
  const arrows = board.steps.map((_, index) => {
    const lot = new THREE.Group();
    lot.visible = false;
    for (const path of pathsOf(board, index)) {
      const material = path.kind === "pass" ? passes : runs;
      const wide = tokenSize(board) * 0.065;
      const dash = tokenSize(board) * 0.24;
      const fine: Vec[] = [];
      path.points.forEach((point, i) => {
        const before = path.points[i - 1];
        if (before) {
          const pieces = Math.max(1, Math.ceil(distance(before, point) / (dash / 4)));
          for (let n = 1; n < pieces; n++) fine.push({ x: before.x + ((point.x - before.x) * n) / pieces, y: before.y + ((point.y - before.y) * n) / pieces });
        }
        fine.push(point);
      });
      const line = ribbon(path.kind === "run" ? fine : path.points, wide, material, path.kind === "run" ? [dash, dash * 0.8] : undefined);
      bin.push(line.geometry);
      const tip = path.points[path.points.length - 1]!;
      const before = path.points[Math.max(0, path.points.length - (path.kind === "dribble" ? 14 : 4))]!;
      const head = new THREE.Mesh(keep(new THREE.CircleGeometry(tokenSize(board) * 0.2, 3)), material);
      head.rotation.set(-Math.PI / 2, 0, -Math.atan2(tip.y - before.y, tip.x - before.x));
      head.position.set(tip.x, 0.013 * grown, tip.y);
      head.renderOrder = ++layer;
      lot.add(line, head);
    }
    scene.add(lot);
    return lot;
  });

  /* ---------- one moment ---------- */
  const away = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const axis = new THREE.Vector3();
  let settled = 0;
  let clock = 0;
  const frame = ({ time, now, view, spin, width, height, waiting = false }: Moment) => {
    const n = time * RATE;
    const gap = Math.min(0.1, Math.max(0, now - clock));
    clock = now;
    settled += ((waiting ? 1 : 0) - settled) * Math.min(1, gap * 10);

    /* the camera */
    const tall = width / height < 0.95;
    const wide = width / height;
    const fov = (camera.fov * Math.PI) / 180;
    // Behind the goal on an upright screen, from the touchline on a wide one.
    const start = tall ? Math.PI / 2 : 0;
    const turn = start + spin;
    // Mown up and down the picture, whichever way it is looked at.
    turf.rotation = tall ? Math.PI / 2 : 0;
    const slope = view === "round" ? 0.7 + Math.sin(now * 0.11) * 0.1 : tall ? 0.86 : 0.8;
    away.set(Math.sin(turn) * Math.cos(slope), Math.sin(slope), Math.cos(turn) * Math.cos(slope));
    // As near as it can be with the whole area still in the picture.
    const room = 2 * grown;
    const sees = (range: number) =>
      [[-room, -room], [w + room, -room], [-room, h + room], [w + room, h + room]].every(([x, y]) => {
        const dx = x! - w / 2;
        const dy = y! - h / 2;
        const depth = range - (dx * away.x + dy * away.z);
        const right = dx * Math.cos(turn) - dy * Math.sin(turn);
        const up = -(dx * Math.sin(turn) + dy * Math.cos(turn)) * Math.sin(slope);
        return depth > 0 && Math.abs(right) < depth * Math.tan(fov / 2) * wide && Math.abs(up) < depth * Math.tan(fov / 2);
      });
    let near = 0;
    let whole = Math.hypot(w, h) * 8;
    for (let i = 0; i < 18; i++) {
      const half = (near + whole) / 2;
      if (sees(half)) whole = half;
      else near = half;
    }
    // Close enough to see their legs move: about a dozen metres across an upright screen at life size.
    const across = (tall ? 12 : Math.max(17, 9.5 * wide)) * grown;
    const beside = Math.min(whole, across / (2 * Math.tan(fov / 2) * wide));
    // Flying round, it is near enough to feel in among them; the corners furthest from the ball may slip out of the picture.
    const range = view === "round" ? Math.min(whole, Math.max(beside * 1.12, whole * 0.6)) : beside;
    // It goes after the ball, but never so far that most of the picture is empty grass.
    const halfWide = range * Math.tan(fov / 2) * wide;
    const halfDeep = (range * Math.tan(fov / 2)) / Math.sin(slope);
    const free = (size: number, half: number) => Math.max(0, size / 2 + 4.2 * grown - half);
    // Which way is across changes as it flies round, so there it drifts part of the way to the ball in any direction.
    const drift = (size: number) => (1 - range / whole) * size * 0.75;
    const [freeX, freeY] = view === "round" ? [drift(w), drift(h)] : tall ? [free(w, halfDeep), free(h, halfWide)] : [free(w, halfWide), free(h, halfDeep)];
    const chase = (at: number, size: number, room: number) => size / 2 + THREE.MathUtils.clamp(at - size / 2, -room, room);
    aim.set(chase(read(eye.x, n), w, freeX), grown * 0.5, chase(read(eye.y, n), h, freeY));
    away.multiplyScalar(range);
    camera.position.copy(aim).add(away);
    camera.aspect = wide;
    camera.near = range * 0.1;
    camera.far = range * 12;
    camera.updateProjectionMatrix();
    camera.lookAt(aim);
    // Over the camera's left shoulder, so shadows fall to the right and faces are lit.
    sun.position.set(w / 2 + Math.sin(turn - 1.15) * reach * 1.5, reach * 1.55, h / 2 + Math.cos(turn - 1.15) * reach * 1.5);

    for (const one of standing) one.rotation.y = turn - Math.PI / 2;
    // From further away the numbers grow a little, so they can still be read.
    const bigger = THREE.MathUtils.clamp((range * Math.tan(fov / 2)) / (9 * grown), 1, 1.7);

    /* the people */
    const step = Math.max(0, starts.filter((one) => one <= time + 1e-6).length - 1);
    arrows.forEach((lot, i) => (lot.visible = i === step));
    for (const { item, figure, root, tag, keeper } of people) {
      const track = tracks.get(item.id)!;
      const x = read(track.x, n);
      const y = read(track.y, n);
      const pace = read(track.speed, n) / grown / 2.4;
      let kick: number | null = null;
      let kicking = 0;
      let throwing: { part: number; much: number; both: boolean } | null = null;
      for (const one of kicks) {
        const since = time - one.at;
        if (one.by !== item.id || since < -0.24 || since > 0.42) continue;
        if (one.thrown) {
          throwing = { part: THREE.MathUtils.smoothstep(since, -0.16, 0.12), much: Math.min(1, since < 0 ? (since + 0.24) / 0.1 : (0.42 - since) / 0.2), both: one.thrown === "both" };
          continue;
        }
        kick = since < 0 ? (since > -0.1 ? since / 0.1 : -1) : since / 0.42;
        kicking = Math.min(1, since < 0 ? (since + 0.24) / 0.12 : (0.42 - since) / 0.2);
        if (Math.abs(since) < 0.03) kicking *= 1 - settled;
      }
      const holding = keeper ? balls.reduce((most, one) => Math.max(most, holders.get(one.item.id)![Math.min(count - 1, Math.round(n))] === item.id ? Math.min(1, read(heights.get(one.item.id)!, n) / (0.9 * grown)) : 0), 0) : 0;
      let dive = 0;
      for (const one of dives) {
        const since = time - one.at;
        if (one.by === item.id && since > -0.28 && since < 2) dive = one.side * (since < 0.1 ? THREE.MathUtils.smoothstep(since, -0.28, 0.1) : 1 - THREE.MathUtils.smoothstep(since, 0.6, 1.3));
      }
      root.position.set(x, 0, y);
      root.rotation.y = readTurn(track.facing, n);
      figure.pose({ stride: (read(track.gone, n) / (2.3 * grown)) * Math.PI * 2, pace, kick, kicking, throwing, holding, ready: keeper ? 1 - holding : 0, dive, now: now + item.x });
      // Just below the feet, on the screen.
      tag.scale.set(grown * bigger, 0.583 * grown * bigger, 1);
      tag.position.set(x + Math.sin(turn) * (0.35 + 0.27 * bigger) * grown, 0, y + Math.cos(turn) * (0.35 + 0.27 * bigger) * grown);
    }
    for (const one of balls) {
      const track = tracks.get(one.item.id)!;
      const x = read(track.x, n);
      const y = read(track.y, n);
      one.ball.position.set(x, size + read(heights.get(one.item.id)!, n), y);
      const dx = x - one.last.x;
      const dy = y - one.last.y;
      const moved = Math.hypot(dx, dy);
      // It rolls the way it goes. A jump back to the start isn't rolling.
      if (moved > 1e-4 && moved < 3 * grown) one.ball.rotateOnWorldAxis(axis.set(dy / moved, 0, -dx / moved), moved / size / 1.6);
      one.last = { x, y };
    }
  };
  return { scene, camera, frame, dispose: () => bin.forEach((one) => one.dispose()) };
}
