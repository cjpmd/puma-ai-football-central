// How a drill is drawn, as plain marks. The website and the phone each turn the marks into their own SVG, so the two can't
// drift apart: src/lib/drill-scene.ts and expo/lib/drill-scene.ts are the same file, and a test fails when they differ.
import { type BoardItem, type DrillBoard, GOALS, type Path, type Spots, tokenSize, type Vec } from "./drill-board";
import { drawShirt, MIRROR, readableOn, type ShirtDesign, shirtNumber } from "./shirt";

/** All that how a thing looks depends on, besides the thing itself. */
export type Look = Pick<DrillBoard, "pitch" | "teams" | "kits">;

export interface Camera {
  /** A place on the grass, or `z` metres above it, on the drawing. */
  at: (x: number, y: number, z?: number) => Vec & { scale: number };
  /** The place on the grass under a point of the drawing. */
  ground: (point: Vec) => Vec;
  box: { x: number; y: number; w: number; h: number };
  /** 0 from straight above, 1 fully tilted. */
  tilt: number;
  /** How far round the pitch the camera has walked, in radians. A quarter of the way round, what was on the right is at the top. */
  spin: number;
}

const ANGLE = (50 * Math.PI) / 180;

/** A quarter of the way round: a long pitch then stands on end and fills a phone. */
export const ON_END = Math.PI / 2;

/** Straight above the pitch at 0, leaning back towards the touchline at 1, from any side. The grass is flat, so a tap can be read back to a place. */
export function cameraFor(board: Pick<DrillBoard, "pitch">, tilt: number, spin = 0): Camera {
  const { w, h } = board.pitch;
  const far = Math.max(w, h) * 1.9;
  const s = Math.sin(ANGLE * tilt);
  const c = Math.cos(ANGLE * tilt);
  const cos = Math.cos(spin);
  const sin = Math.sin(spin);
  const at = (x: number, y: number, z = 0) => {
    const dx = (x - w / 2) * cos + (y - h / 2) * sin;
    const dy = (y - h / 2) * cos - (x - w / 2) * sin;
    const scale = far / (far - dy * s - z * c);
    return { x: dx * scale, y: (dy * c - z * s) * scale, scale };
  };
  const ground = (point: Vec) => {
    const dy = (point.y * far) / (c * far + point.y * s);
    const dx = (point.x * (far - dy * s)) / far;
    return { x: w / 2 + dx * cos - dy * sin, y: h / 2 + dx * sin + dy * cos };
  };
  const edge = tokenSize(board) * 0.75;
  const corners = [at(-edge, -edge), at(w + edge, -edge), at(-edge, h + edge), at(w + edge, h + edge)];
  const left = Math.min(...corners.map((one) => one.x));
  const right = Math.max(...corners.map((one) => one.x));
  const top = Math.min(...corners.map((one) => one.y)) - edge * tilt * 1.6;
  const bottom = Math.max(...corners.map((one) => one.y));
  return { at, ground, box: { x: left, y: top, w: right - left, h: bottom - top }, tilt, spin };
}

export interface Paint {
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeOpacity?: number;
  strokeWidth?: number;
  /** Rounded ends and corners. */
  round?: boolean;
  dash?: string;
}

export type Mark = Paint &
  (
    | { mark: "shape" | "stroke"; points: string }
    | { mark: "circle"; x: number; y: number; r: number }
    | { mark: "path"; d: string; transform?: string }
    | { mark: "letter"; x: number; y: number; size: number; text: string }
    | { mark: "group"; transform: string; marks: Mark[] }
  );

const GRASS = ["#2f7d43", "#2a7340"] as const;
const BLACK = "#000000";
const WHITE = "#ffffff";

const list = (points: Vec[]) => points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(" ");
const shape = (points: string, paint: Paint): Mark => ({ mark: "shape", points, ...paint });
const stroke = (points: string, paint: Paint): Mark => ({ mark: "stroke", points, ...paint });

/** A flat ring on the grass, or above it. */
const ring = (camera: Camera, x: number, y: number, radius: number, z = 0) =>
  list(Array.from({ length: 18 }, (_, i) => camera.at(x + Math.cos((i * Math.PI) / 9) * radius, y + Math.sin((i * Math.PI) / 9) * radius, z)));

/** The grass, its lines and the grid. */
export function pitchMarks(board: Pick<DrillBoard, "pitch">, camera: Camera): Mark[] {
  const { w, h, lines, grid } = board.pitch;
  const edge = tokenSize(board) * 0.75;
  const strips = Math.max(6, Math.round(w / 5));
  const wide = (w + edge * 2) / strips;
  const flat = (points: [number, number][]) => list(points.map(([x, y]) => camera.at(x, y)));
  const chalk = tokenSize(board) * 0.055;
  const line: Paint = { stroke: WHITE, strokeOpacity: 0.75, strokeWidth: chalk, round: true };
  const marks: Mark[] = Array.from({ length: strips }, (_, i) => {
    const x = -edge + i * wide;
    return shape(flat([[x, -edge], [x + wide * 1.02, -edge], [x + wide * 1.02, h + edge], [x, h + edge]]), { fill: GRASS[(i % 2) as 0 | 1] });
  });
  if (grid) {
    const faint: Paint = { stroke: WHITE, strokeOpacity: 0.2, strokeWidth: chalk * 0.6 };
    for (let x = 5; x < w; x += 5) marks.push(stroke(flat([[x, 0], [x, h]]), faint));
    for (let y = 5; y < h; y += 5) marks.push(stroke(flat([[0, y], [w, y]]), faint));
  }
  if (lines === "none") return marks;
  // Markings keep the proportions of a full-size pitch, 105 by 68 metres.
  const k = lines === "full" ? w / 105 : w / 52.5;
  const ky = h / 68;
  const arc = (cx: number, cy: number, r: number, from: number, to: number) =>
    list(Array.from({ length: 31 }, (_, i) => from + ((to - from) * i) / 30).map((a) => camera.at(cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * ky)));
  const boxAt = (goal: number, inwards: 1 | -1) => {
    for (const [deep, half] of [[16.5, 20.16], [5.5, 9.16]] as const) {
      marks.push(stroke(flat([[goal, h / 2 - half * ky], [goal + inwards * deep * k, h / 2 - half * ky], [goal + inwards * deep * k, h / 2 + half * ky], [goal, h / 2 + half * ky]]), line));
    }
    marks.push(stroke(inwards === 1 ? arc(11 * k, h / 2, 9.15, -0.925, 0.925) : arc(w - 11 * k, h / 2, 9.15, Math.PI - 0.925, Math.PI + 0.925), line));
    marks.push(shape(ring(camera, goal + inwards * 11 * k, h / 2, chalk), { fill: WHITE, fillOpacity: 0.8 }));
  };
  marks.push(shape(flat([[0, 0], [w, 0], [w, h], [0, h]]), line));
  boxAt(w, -1);
  if (lines === "full") {
    boxAt(0, 1);
    marks.push(stroke(flat([[w / 2, 0], [w / 2, h]]), line), stroke(arc(w / 2, h / 2, 9.15, 0, Math.PI * 2), line));
  } else marks.push(stroke(arc(0, h / 2, 9.15, -Math.PI / 2, Math.PI / 2), line));
  return marks;
}

/** Runs, dribbles and passes for one move. */
export function pathMarks(board: DrillBoard, camera: Camera, paths: Path[]): Mark[] {
  const size = tokenSize(board);
  return paths.flatMap((path) => {
    const points = path.points.map((point) => camera.at(point.x, point.y));
    const tip = points[points.length - 1]!;
    const before = points[Math.max(0, points.length - (path.kind === "dribble" ? 14 : 4))]!;
    const turn = Math.atan2(tip.y - before.y, tip.x - before.x);
    const head = size * 0.26;
    const point = (away: number, by: number) => ({ x: tip.x + Math.cos(turn + away) * by, y: tip.y + Math.sin(turn + away) * by });
    const colour = path.kind === "pass" ? WHITE : "#fde047";
    const dash = path.kind === "run" ? { dash: `${size * 0.26} ${size * 0.22}` } : {};
    return [
      stroke(list(points), { stroke: BLACK, strokeOpacity: 0.35, strokeWidth: size * 0.13, round: true, ...dash }),
      stroke(list(points), { stroke: colour, strokeWidth: size * 0.075, round: true, ...dash }),
      shape(list([point(0, head * 0.75), point(2.5, head * 0.8), point(-2.5, head * 0.8)]), { fill: colour, stroke: BLACK, strokeOpacity: 0.35, strokeWidth: size * 0.025 }),
    ];
  });
}

const spun = (item: Vec, turn: number, x: number, y: number): Vec => {
  const a = (turn * Math.PI) / 180;
  return { x: item.x + x * Math.cos(a) - y * Math.sin(a), y: item.y + x * Math.sin(a) + y * Math.cos(a) };
};

function coneMarks(camera: Camera, x: number, y: number, unit: number, colour: string): Mark[] {
  return [
    shape(ring(camera, x + 0.06 * unit, y + 0.08 * unit, 0.36 * unit), { fill: BLACK, fillOpacity: 0.3 }),
    ...[0, 1, 2, 3].map((layer) => shape(ring(camera, x, y, (0.34 - layer * 0.065) * unit, layer * 0.09 * unit), { fill: colour, stroke: BLACK, strokeOpacity: 0.18, strokeWidth: 0.03 * unit })),
    shape(ring(camera, x, y, 0.1 * unit, 0.27 * unit), { fill: BLACK, fillOpacity: 0.45 }),
  ];
}

/** A ring on the grass under the shirt of whoever is looking. */
export const mineMarks = (board: Pick<DrillBoard, "pitch">, camera: Camera, spot: Vec): Mark[] => [
  shape(ring(camera, spot.x, spot.y, tokenSize(board) * 0.68), { fill: "#bc96f2", fillOpacity: 0.6, stroke: WHITE, strokeWidth: tokenSize(board) * 0.09, round: true }),
];

/** A name under a shirt. The names come from the line-up when it is shown, and are never part of the drawing. */
export function nameMarks(board: Pick<DrillBoard, "pitch">, camera: Camera, spot: Vec, name: string): Mark[] {
  const size = tokenSize(board);
  const foot = camera.at(spot.x, spot.y);
  const letter = { mark: "letter", x: foot.x, y: foot.y + size * (camera.tilt > 0.5 ? 0.3 : 0.68) * foot.scale, size: size * 0.46 * foot.scale, text: name } as const;
  return [{ ...letter, fill: "#12401f", stroke: "#12401f", strokeWidth: size * 0.12, round: true }, { ...letter, fill: WHITE }];
}

/** A whole match on a small picture: a spot for each player and the ball. Shirts would be specks, and hundreds of shapes to draw. */
export function dotMarks(board: DrillBoard, camera: Camera, spots: Spots): Mark[] {
  const size = tokenSize(board);
  return board.items.flatMap((item): Mark[] => {
    const spot = spots[item.id];
    if (!spot || (item.kind !== "player" && item.kind !== "ball")) return [];
    const at = camera.at(spot.x, spot.y);
    return [item.kind === "ball" ? { mark: "circle", x: at.x, y: at.y, r: size * 0.24, fill: WHITE, stroke: "#111827", strokeWidth: size * 0.1 } : { mark: "circle", x: at.x, y: at.y, r: size * 0.44, fill: board.teams[item.team] ?? WHITE, stroke: BLACK, strokeOpacity: 0.35, strokeWidth: size * 0.05 }];
  });
}

/** A kit's pattern on the back of a small shirt, kept inside its edge: clipping two teams of shirts sixty times a second would stutter. */
function patternOf(pattern: string): string {
  const strip = (xs: number[], wide: number) => xs.map((x) => `M${x} ${x < 70 || x > 125 ? 36 : 24}H${x + wide}V226H${x}Z`).join("");
  switch (pattern) {
    case "stripes":
      return strip([57, 79, 110, 132], 11);
    case "pinstripes":
      return strip([62, 80, 98, 116, 134], 3);
    case "hoops":
      return [56, 96, 136, 176].map((y) => `M51 ${y}H149V${y + 19}H51Z`).join("");
    case "halves":
      return "M100 14Q113 14 126 20C138 28 150 32 160 37C154 58 149 78 149 98C150 134 153 172 154 224Q127 231 100 231Z";
    case "sash":
      return "M151 46V80L50 188V154Z";
    case "band":
      return "M50 84H150V118H50Z";
    case "chevron":
      return "M50 72L100 110L150 72V98L100 136L50 98Z";
    case "shoulders":
      return "M74 20Q100 11 126 20C138 28 150 32 160 37L156 54Q100 68 44 54L40 37C50 32 62 28 74 20Z";
    case "fade":
      return "M49 150H151L154 224Q100 238 46 224Z";
    default:
      return "";
  }
}

/** One thing on the pitch, standing at `spot`. */
export function itemMarks(board: Look, camera: Camera, item: BoardItem, spot: Vec): Mark[] {
  const size = tokenSize(board);
  // Equipment is drawn at its true size on a small area and grows with the shirts on a big one.
  const unit = Math.max(1, size / 1.8);
  const { x, y } = spot;
  const up = (points: [Vec, number][]) => list(points.map(([point, z]) => camera.at(point.x, point.y, z)));
  const shadow = (radius: number) => shape(ring(camera, x + radius * 0.12, y + radius * 0.16, radius), { fill: BLACK, fillOpacity: 0.28 });
  switch (item.kind) {
    case "player": {
      const colour = board.teams[item.team] ?? WHITE;
      const trim = readableOn(colour);
      const kit: ShirtDesign = board.kits?.[item.team] ?? { shirtColor: colour, sleeveColor: colour, stripeColor: trim, collarColor: trim, pattern: "solid", numberColor: trim, collarStyle: "crew", longSleeves: false };
      // Long sleeves would hang into the next shirt at this size.
      const shirt = drawShirt({ ...kit, longSleeves: false }, "back");
      const pattern = patternOf(kit.pattern);
      const figures = shirtNumber(item.number);
      const foot = camera.at(x, y);
      const scale = (size * foot.scale) / 200;
      const edge: Paint = { fill: colour, stroke: trim, strokeWidth: 9, round: true };
      return [
        shadow(size * 0.36),
        {
          mark: "group",
          transform: `translate(${foot.x},${foot.y}) scale(${scale}) translate(-100,${-122 - camera.tilt * 88})`,
          marks: [
            { mark: "path", d: shirt.sleeve, ...edge, fill: kit.sleeveColor },
            { mark: "path", d: shirt.sleeve, transform: MIRROR, ...edge, fill: kit.sleeveColor },
            { mark: "path", d: shirt.body, ...edge },
            ...(pattern ? [{ mark: "path", d: pattern, fill: kit.stripeColor } as const] : []),
            // A plain patch behind the number, as on real striped shirts: at this size an outline isn't enough.
            ...(pattern && shirt.numberOutline ? [{ mark: "path", d: "M58 46H142V148H58Z", fill: kit.shirtColor } as const] : []),
            { mark: "path", d: shirt.sleeve, fill: BLACK, fillOpacity: 0.14 },
            { mark: "path", d: shirt.sleeve, transform: MIRROR, fill: BLACK, fillOpacity: 0.14 },
            { mark: "path", d: shirt.collar, fill: kit.collarColor },
            { mark: "group", transform: "translate(-28,-36) scale(1.28)", marks: figures.map((figure): Mark => ({ mark: "path", d: figure.d, transform: figure.transform, fill: shirt.numberColor })) },
          ],
        },
      ];
    }
    case "ball": {
      const r = size * 0.19;
      const at = camera.at(x, y, r);
      const drawn = r * at.scale;
      return [
        shadow(r),
        { mark: "circle", x: at.x, y: at.y, r: drawn, fill: WHITE, stroke: "#111827", strokeWidth: drawn * 0.16 },
        shape(list(Array.from({ length: 5 }, (_, i) => ({ x: at.x + Math.sin((i * Math.PI) / 2.5) * drawn * 0.42, y: at.y - Math.cos((i * Math.PI) / 2.5) * drawn * 0.42 }))), { fill: "#111827" }),
      ];
    }
    case "cone":
      return coneMarks(camera, x, y, unit, item.colour);
    case "area": {
      const corners: Vec[] = [{ x, y }, { x: x + item.w, y }, { x: x + item.w, y: y + item.h }, { x, y: y + item.h }];
      return [
        shape(list(corners.map((one) => camera.at(one.x, one.y))), { fill: item.colour, fillOpacity: 0.14, stroke: item.colour, strokeOpacity: 0.95, strokeWidth: size * 0.05, ...(item.cones ? {} : { dash: `${size * 0.3} ${size * 0.2}` }) }),
        ...(item.cones ? corners.flatMap((one) => coneMarks(camera, one.x, one.y, unit, item.colour)) : []),
      ];
    }
    case "line": {
      const ends = list([camera.at(x, y), camera.at(x + item.dx, y + item.dy)]);
      return [stroke(ends, { stroke: item.colour, strokeWidth: size * 0.1, round: true, ...(item.dotted ? { dash: `0 ${size * 0.24}` } : {}) })];
    }
    case "goal": {
      const goal = GOALS[item.size];
      const grow = Math.max(1, (size * 1.1) / goal.w);
      const half = (goal.w * grow) / 2;
      const high = goal.h * grow;
      const deep = goal.d * grow;
      // The mouth faces the way the goal is turned: 0 is right, 180 is left.
      const g = (back: number, side: number) => spun({ x, y }, item.turn, -back, side);
      const net: Paint = { stroke: WHITE, strokeOpacity: 0.6, strokeWidth: size * 0.022 };
      return [
        shape(up([[g(0, -half), 0], [g(0, half), 0], [g(deep, half), 0], [g(deep, -half), 0]]), { fill: WHITE, fillOpacity: 0.22 }),
        ...[-1, -0.5, 0, 0.5, 1].map((side) => stroke(up([[g(0, side * half), high], [g(deep, side * half), 0]]), net)),
        ...[0.33, 0.66].map((part) => stroke(up([[g(0, -half), high * (1 - part)], [g(deep * part, -half), high * (1 - part)], [g(deep * part, half), high * (1 - part)], [g(0, half), high * (1 - part)]]), net)),
        stroke(up([[g(0, -half), 0], [g(deep, -half), 0], [g(deep, half), 0], [g(0, half), 0]]), net),
        stroke(up([[g(0, -half), 0], [g(0, -half), high], [g(0, half), high], [g(0, half), 0]]), { stroke: WHITE, strokeWidth: Math.max(size * 0.075, 0.12), round: true }),
      ];
    }
    case "ladder": {
      const long = 4 * unit;
      const wide = 0.25 * unit;
      const bar = (from: [number, number], to: [number, number]) => stroke(list([spun(spot, item.turn, ...from), spun(spot, item.turn, ...to)].map((one) => camera.at(one.x, one.y))), { stroke: "#fde047", strokeWidth: size * 0.055, round: true });
      return [
        bar([-long / 2, -wide], [long / 2, -wide]),
        bar([-long / 2, wide], [long / 2, wide]),
        ...Array.from({ length: 9 }, (_, i) => -long / 2 + (long * i) / 8).map((at) => bar([at, -wide], [at, wide])),
      ];
    }
    case "mannequin": {
      const wide = 0.42 * unit;
      const tall = 1.8 * unit;
      // It always faces whoever is looking.
      const across = (by: number): Vec => ({ x: x + by * Math.cos(camera.spin), y: y + by * Math.sin(camera.spin) });
      const body = up([[across(-wide), 0.3 * unit], [across(wide), 0.3 * unit], [across(wide), tall * 0.78], [across(wide * 0.4), tall], [across(-wide * 0.4), tall], [across(-wide), tall * 0.78]]);
      return [
        shape(ring(camera, x, y, 0.5 * unit), { fill: "#111827", fillOpacity: 0.65 }),
        // Seen from above it is only an edge, so the outline is what gives it its colour.
        shape(body, { fill: "#f97316", stroke: WHITE, strokeWidth: size * 0.26, round: true }),
        shape(body, { fill: "#f97316", stroke: "#f97316", strokeWidth: size * 0.15, round: true }),
      ];
    }
    case "pole":
      return [
        shape(ring(camera, x, y, 0.28 * unit), { fill: "#111827", stroke: "#facc15", strokeWidth: size * 0.06 }),
        stroke(list([camera.at(x, y), camera.at(x, y, 1.6 * unit)]), { stroke: "#facc15", strokeWidth: size * 0.1, round: true }),
      ];
    case "coach": {
      const at = camera.at(x, y, size * 0.4 * camera.tilt);
      return [
        shadow(size * 0.34),
        { mark: "circle", x: at.x, y: at.y, r: size * 0.36 * at.scale, fill: "#111827", stroke: WHITE, strokeWidth: size * 0.06 },
        { mark: "letter", x: at.x, y: at.y, size: size * 0.44 * at.scale, text: "C", fill: WHITE },
      ];
    }
  }
}

const LAYER: Record<BoardItem["kind"], number> = { area: 0, line: 1, ladder: 1, cone: 2, goal: 2, pole: 2, mannequin: 2, coach: 2, player: 2, ball: 3 };

/** What is on the ground first, then whatever stands furthest away, so nearer things cover it. */
export const drawingOrder = (board: DrillBoard, spots: Spots, spin = 0) => {
  const near = (item: BoardItem) => (spots[item.id]?.y ?? 0) * Math.cos(spin) - (spots[item.id]?.x ?? 0) * Math.sin(spin);
  return [...board.items].sort((a, b) => LAYER[a.kind] - LAYER[b.kind] || near(a) - near(b));
};

/** How fast the camera walks round while a drill plays in 3D, in radians a second: once round in 45 seconds. */
export const WALK = (Math.PI * 2) / 45;
