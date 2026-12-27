import type { ReactNode } from 'react';

import { type BoardItem, type DrillBoard, GOALS, type Path, type Spots, tokenSize, type Vec } from '@/lib/drill-board';
import { drawShirt, MIRROR, readableOn, shirtNumber } from '@/lib/shirt';
import type { Camera } from './camera';

const GRASS = ['#2f7d43', '#2a7340'];

interface Drawn {
  board: DrillBoard;
  camera: Camera;
}

const list = (points: Vec[]) => points.map((point) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');

/** A flat ring on the grass, or above it. */
const ring = (camera: Camera, x: number, y: number, radius: number, z = 0) =>
  list(Array.from({ length: 18 }, (_, i) => camera.at(x + Math.cos((i * Math.PI) / 9) * radius, y + Math.sin((i * Math.PI) / 9) * radius, z)));

/** The grass, its lines and the grid. */
export function Pitch({ board, camera }: Drawn) {
  const { w, h, lines, grid } = board.pitch;
  const edge = tokenSize(board) * 0.75;
  const strips = Math.max(6, Math.round(w / 5));
  const wide = (w + edge * 2) / strips;
  const flat = (points: [number, number][]) => list(points.map(([x, y]) => camera.at(x, y)));
  const chalk = tokenSize(board) * 0.055;
  const line = { fill: 'none', stroke: '#fff', strokeOpacity: 0.75, strokeWidth: chalk, strokeLinejoin: 'round' as const };
  // Markings keep the proportions of a full-size pitch, 105 by 68 metres.
  const k = lines === 'full' ? w / 105 : w / 52.5;
  const ky = h / 68;
  const arc = (cx: number, cy: number, r: number, from: number, to: number) =>
    list(Array.from({ length: 31 }, (_, i) => from + ((to - from) * i) / 30).map((a) => camera.at(cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * ky)));
  const boxAt = (goal: number, inwards: 1 | -1) => (
    <g key={goal}>
      {[[16.5, 20.16], [5.5, 9.16]].map(([deep, half]) => (
        <polyline key={deep} {...line} points={flat([[goal, h / 2 - half! * ky], [goal + inwards * deep! * k, h / 2 - half! * ky], [goal + inwards * deep! * k, h / 2 + half! * ky], [goal, h / 2 + half! * ky]])} />
      ))}
      <polyline {...line} points={inwards === 1 ? arc(11 * k, h / 2, 9.15, -0.925, 0.925) : arc(w - 11 * k, h / 2, 9.15, Math.PI - 0.925, Math.PI + 0.925)} />
      <polygon points={ring(camera, goal + inwards * 11 * k, h / 2, chalk)} fill="#fff" fillOpacity={0.8} />
    </g>
  );
  const squares = (length: number) => Array.from({ length: Math.ceil(length / 5) - 1 }, (_, i) => (i + 1) * 5);
  return (
    <g>
      {Array.from({ length: strips }, (_, i) => {
        const x = -edge + i * wide;
        return <polygon key={i} points={flat([[x, -edge], [x + wide * 1.02, -edge], [x + wide * 1.02, h + edge], [x, h + edge]])} fill={GRASS[i % 2]} />;
      })}
      {grid ? (
        <g stroke="#fff" strokeOpacity={0.2} strokeWidth={chalk * 0.6} fill="none">
          {squares(w).map((x) => <polyline key={`x${x}`} points={flat([[x, 0], [x, h]])} />)}
          {squares(h).map((y) => <polyline key={`y${y}`} points={flat([[0, y], [w, y]])} />)}
        </g>
      ) : null}
      {lines !== 'none' ? (
        <>
          <polygon {...line} points={flat([[0, 0], [w, 0], [w, h], [0, h]])} />
          {boxAt(w, -1)}
          {lines === 'full' ? (
            <>
              {boxAt(0, 1)}
              <polyline {...line} points={flat([[w / 2, 0], [w / 2, h]])} />
              <polyline {...line} points={arc(w / 2, h / 2, 9.15, 0, Math.PI * 2)} />
            </>
          ) : (
            <polyline {...line} points={arc(0, h / 2, 9.15, -Math.PI / 2, Math.PI / 2)} />
          )}
        </>
      ) : null}
    </g>
  );
}

/** Runs, dribbles and passes for one move. */
export function Paths({ board, camera, paths, faint = false }: Drawn & { paths: Path[]; faint?: boolean }) {
  const size = tokenSize(board);
  return (
    <g opacity={faint ? 0.45 : 1}>
      {paths.map((path) => {
        const points = path.points.map((point) => camera.at(point.x, point.y));
        const tip = points[points.length - 1]!;
        const before = points[Math.max(0, points.length - (path.kind === 'dribble' ? 14 : 4))]!;
        const turn = Math.atan2(tip.y - before.y, tip.x - before.x);
        const head = size * 0.26;
        const point = (away: number, by: number) => ({ x: tip.x + Math.cos(turn + away) * by, y: tip.y + Math.sin(turn + away) * by });
        const colour = path.kind === 'pass' ? '#ffffff' : '#fde047';
        return (
          <g key={`${path.step}-${path.item}`}>
            <polyline points={list(points)} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={size * 0.13} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={path.kind === 'run' ? `${size * 0.26} ${size * 0.22}` : undefined} />
            <polyline points={list(points)} fill="none" stroke={colour} strokeWidth={size * 0.075} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={path.kind === 'run' ? `${size * 0.26} ${size * 0.22}` : undefined} />
            <polygon points={list([point(0, head * 0.75), point(2.5, head * 0.8), point(-2.5, head * 0.8)])} fill={colour} stroke="#000" strokeOpacity={0.35} strokeWidth={size * 0.025} />
          </g>
        );
      })}
    </g>
  );
}

const spun = (item: Vec, turn: number, x: number, y: number): Vec => {
  const a = (turn * Math.PI) / 180;
  return { x: item.x + x * Math.cos(a) - y * Math.sin(a), y: item.y + x * Math.sin(a) + y * Math.cos(a) };
};

function Shape({ item, spot, board, camera }: Drawn & { item: BoardItem; spot: Vec }) {
  const size = tokenSize(board);
  // Equipment is drawn at its true size on a small area and grows with the shirts on a big one.
  const unit = Math.max(1, size / 1.8);
  const { x, y } = spot;
  const up = (points: [Vec, number][]) => list(points.map(([point, z]) => camera.at(point.x, point.y, z)));
  const shadow = (radius: number) => <polygon points={ring(camera, x + radius * 0.12, y + radius * 0.16, radius)} fill="#000" fillOpacity={0.28} />;
  switch (item.kind) {
    case 'player': {
      const colour = board.teams[item.team]!;
      const trim = readableOn(colour);
      const shirt = drawShirt({ shirtColor: colour, sleeveColor: colour, stripeColor: trim, collarColor: trim, pattern: 'solid', numberColor: trim, collarStyle: 'crew', longSleeves: false }, 'back');
      const foot = camera.at(x, y);
      const scale = (size * foot.scale) / 200;
      const lift = camera.tilt * 88;
      const edge = { stroke: trim, strokeWidth: 9, strokeLinejoin: 'round' as const };
      return (
        <>
          {shadow(size * 0.36)}
          <g transform={`translate(${foot.x},${foot.y}) scale(${scale}) translate(-100,${-122 - lift})`}>
            <path d={shirt.sleeve} fill={colour} {...edge} />
            <path d={shirt.sleeve} fill={colour} transform={MIRROR} {...edge} />
            <path d={shirt.body} fill={colour} {...edge} />
            <path d={shirt.sleeve} fillOpacity={0.14} />
            <path d={shirt.sleeve} fillOpacity={0.14} transform={MIRROR} />
            <path d={shirt.collar} fill={trim} />
            <g transform="translate(-28,-36) scale(1.28)">
              {shirtNumber(item.number).map((figure, i) => <path key={i} d={figure.d} transform={figure.transform} fill={shirt.numberColor} />)}
            </g>
          </g>
        </>
      );
    }
    case 'ball': {
      const r = size * 0.19;
      const spotted = camera.at(x, y, r);
      const drawn = r * spotted.scale;
      return (
        <>
          {shadow(r)}
          <circle cx={spotted.x} cy={spotted.y} r={drawn} fill="#fff" stroke="#111827" strokeWidth={drawn * 0.16} />
          <polygon points={list(Array.from({ length: 5 }, (_, i) => ({ x: spotted.x + Math.sin((i * Math.PI) / 2.5) * drawn * 0.42, y: spotted.y - Math.cos((i * Math.PI) / 2.5) * drawn * 0.42 })))} fill="#111827" />
        </>
      );
    }
    case 'cone':
      return <Cone x={x} y={y} unit={unit} colour={item.colour} camera={camera} />;
    case 'area': {
      const corners: Vec[] = [{ x, y }, { x: x + item.w, y }, { x: x + item.w, y: y + item.h }, { x, y: y + item.h }];
      return (
        <>
          <polygon points={list(corners.map((one) => camera.at(one.x, one.y)))} fill={item.colour} fillOpacity={0.14} stroke={item.colour} strokeOpacity={0.95} strokeWidth={size * 0.05} strokeDasharray={item.cones ? undefined : `${size * 0.3} ${size * 0.2}`} />
          {item.cones ? corners.map((one, i) => <Cone key={i} x={one.x} y={one.y} unit={unit} colour={item.colour} camera={camera} />) : null}
        </>
      );
    }
    case 'line': {
      const ends = list([camera.at(x, y), camera.at(x + item.dx, y + item.dy)]);
      return (
        <>
          <polyline points={ends} fill="none" stroke="transparent" strokeWidth={size * 0.6} strokeLinecap="round" />
          <polyline points={ends} fill="none" stroke={item.colour} strokeWidth={size * 0.1} strokeLinecap="round" strokeDasharray={item.dotted ? `0 ${size * 0.24}` : undefined} />
        </>
      );
    }
    case 'goal': {
      const goal = GOALS[item.size];
      const grow = Math.max(1, (size * 1.1) / goal.w);
      const half = (goal.w * grow) / 2;
      const high = goal.h * grow;
      const deep = goal.d * grow;
      // The mouth faces the way the goal is turned: 0 is right, 180 is left.
      const g = (back: number, side: number) => spun({ x, y }, item.turn, -back, side);
      const net = [-1, -0.5, 0, 0.5, 1];
      const post = { fill: 'none', stroke: '#fff', strokeWidth: Math.max(size * 0.075, 0.12), strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
      return (
        <>
          <polygon points={up([[g(0, -half), 0], [g(0, half), 0], [g(deep, half), 0], [g(deep, -half), 0]])} fill="#fff" fillOpacity={0.22} />
          <g stroke="#fff" strokeOpacity={0.6} strokeWidth={size * 0.022} fill="none">
            {net.map((side) => <polyline key={side} points={up([[g(0, side * half), high], [g(deep, side * half), 0]])} />)}
            {[0.33, 0.66].map((part) => <polyline key={part} points={up([[g(0, -half), high * (1 - part)], [g(deep * part, -half), high * (1 - part)], [g(deep * part, half), high * (1 - part)], [g(0, half), high * (1 - part)]])} />)}
            <polyline points={up([[g(0, -half), 0], [g(deep, -half), 0], [g(deep, half), 0], [g(0, half), 0]])} />
          </g>
          <polyline {...post} points={up([[g(0, -half), 0], [g(0, -half), high], [g(0, half), high], [g(0, half), 0]])} />
        </>
      );
    }
    case 'ladder': {
      const long = 4 * unit;
      const wide = 0.25 * unit;
      const rail = (side: number) => list([spun(spot, item.turn, -long / 2, side), spun(spot, item.turn, long / 2, side)].map((one) => camera.at(one.x, one.y)));
      return (
        <g stroke="#fde047" strokeWidth={size * 0.055} strokeLinecap="round">
          <polyline points={rail(-wide)} />
          <polyline points={rail(wide)} />
          {Array.from({ length: 9 }, (_, i) => -long / 2 + (long * i) / 8).map((step) => (
            <polyline key={step} points={list([spun(spot, item.turn, step, -wide), spun(spot, item.turn, step, wide)].map((one) => camera.at(one.x, one.y)))} />
          ))}
        </g>
      );
    }
    case 'mannequin': {
      const wide = 0.42 * unit;
      const tall = 1.8 * unit;
      const body = up([[{ x: x - wide, y }, 0.3 * unit], [{ x: x + wide, y }, 0.3 * unit], [{ x: x + wide, y }, tall * 0.78], [{ x: x + wide * 0.4, y }, tall], [{ x: x - wide * 0.4, y }, tall], [{ x: x - wide, y }, tall * 0.78]]);
      return (
        <>
          <polygon points={ring(camera, x, y, 0.5 * unit)} fill="#111827" fillOpacity={0.65} />
          {/* Seen from above it is only an edge, so the outline is what gives it its colour. */}
          {[['#fff', 0.26], ['#f97316', 0.15]].map(([colour, thick]) => (
            <polygon key={colour} points={body} fill="#f97316" stroke={colour as string} strokeWidth={size * (thick as number)} strokeLinejoin="round" />
          ))}
        </>
      );
    }
    case 'pole': {
      const foot = camera.at(x, y);
      const top = camera.at(x, y, 1.6 * unit);
      return (
        <>
          <polygon points={ring(camera, x, y, 0.28 * unit)} fill="#111827" stroke="#facc15" strokeWidth={size * 0.06} />
          <line x1={foot.x} y1={foot.y} x2={top.x} y2={top.y} stroke="#facc15" strokeWidth={size * 0.1} strokeLinecap="round" />
        </>
      );
    }
    case 'coach': {
      const spotted = camera.at(x, y, size * 0.4 * camera.tilt);
      return (
        <>
          {shadow(size * 0.34)}
          <circle cx={spotted.x} cy={spotted.y} r={size * 0.36 * spotted.scale} fill="#111827" stroke="#fff" strokeWidth={size * 0.06} />
          <text x={spotted.x} y={spotted.y} fill="#fff" fontSize={size * 0.44 * spotted.scale} fontWeight={700} textAnchor="middle" dominantBaseline="central">C</text>
        </>
      );
    }
  }
}

function Cone({ x, y, unit, colour, camera }: { x: number; y: number; unit: number; colour: string; camera: Camera }) {
  return (
    <>
      <polygon points={ring(camera, x + 0.06 * unit, y + 0.08 * unit, 0.36 * unit)} fill="#000" fillOpacity={0.3} />
      {[0, 1, 2, 3].map((layer) => <polygon key={layer} points={ring(camera, x, y, (0.34 - layer * 0.065) * unit, layer * 0.09 * unit)} fill={colour} stroke="#000" strokeOpacity={0.18} strokeWidth={0.03 * unit} />)}
      <polygon points={ring(camera, x, y, 0.1 * unit, 0.27 * unit)} fill="#000" fillOpacity={0.45} />
    </>
  );
}

const LAYER: Record<BoardItem['kind'], number> = { area: 0, line: 1, ladder: 1, cone: 2, goal: 2, pole: 2, mannequin: 2, coach: 2, player: 2, ball: 3 };

/** What is on the ground first, then whatever stands furthest away, so nearer things cover it. */
export const drawingOrder = (board: DrillBoard, spots: Spots) =>
  [...board.items].sort((a, b) => LAYER[a.kind] - LAYER[b.kind] || (spots[a.id]?.y ?? 0) - (spots[b.id]?.y ?? 0));

export function Items({ board, camera, spots, wrap }: Drawn & { spots: Spots; wrap?: (item: BoardItem, shape: ReactNode) => ReactNode }) {
  return (
    <>
      {drawingOrder(board, spots).map((item) => {
        const spot = spots[item.id];
        if (!spot) return null;
        const shape = <Shape item={item} spot={spot} board={board} camera={camera} />;
        return wrap ? wrap(item, shape) : <g key={item.id}>{shape}</g>;
      })}
    </>
  );
}
