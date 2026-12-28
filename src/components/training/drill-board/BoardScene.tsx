import type { ReactNode } from 'react';

import { type BoardItem, type DrillBoard, type Path, type Spots, tokenSize } from '@/lib/drill-board';
import { type Camera, drawingOrder, itemMarks, type Mark, pathMarks, pitchMarks } from '@/lib/drill-scene';

interface Drawn {
  board: DrillBoard;
  camera: Camera;
}

function Marks({ marks }: { marks: Mark[] }) {
  return marks.map((mark, index) => {
    const paint = {
      fill: mark.fill ?? 'none',
      fillOpacity: mark.fillOpacity,
      stroke: mark.stroke,
      strokeOpacity: mark.strokeOpacity,
      strokeWidth: mark.strokeWidth,
      strokeDasharray: mark.dash,
      ...(mark.round ? ({ strokeLinecap: 'round', strokeLinejoin: 'round' } as const) : {}),
    };
    switch (mark.mark) {
      case 'shape':
        return <polygon key={index} points={mark.points} {...paint} />;
      case 'stroke':
        return <polyline key={index} points={mark.points} {...paint} />;
      case 'circle':
        return <circle key={index} cx={mark.x} cy={mark.y} r={mark.r} {...paint} />;
      case 'path':
        return <path key={index} d={mark.d} transform={mark.transform} {...paint} />;
      case 'letter':
        return <text key={index} x={mark.x} y={mark.y} fontSize={mark.size} fontWeight={700} textAnchor="middle" dominantBaseline="central" fill={mark.fill}>{mark.text}</text>;
      case 'group':
        return <g key={index} transform={mark.transform}><Marks marks={mark.marks} /></g>;
    }
  });
}

export const Pitch = ({ board, camera }: Drawn) => <Marks marks={pitchMarks(board, camera)} />;

/** Runs, dribbles and passes for one move. */
export const Paths = ({ board, camera, paths, faint = false }: Drawn & { paths: Path[]; faint?: boolean }) => (
  <g opacity={faint ? 0.45 : 1}><Marks marks={pathMarks(board, camera, paths)} /></g>
);

export function Items({ board, camera, spots, wrap }: Drawn & { spots: Spots; wrap?: (item: BoardItem, shape: ReactNode) => ReactNode }) {
  return drawingOrder(board, spots, camera.turned).map((item) => {
    const spot = spots[item.id];
    if (!spot) return null;
    const shape = <Marks marks={itemMarks(board, camera, item, spot)} />;
    return wrap ? wrap(item, shape) : <g key={item.id}>{shape}</g>;
  });
}

/** Something wide enough to take hold of, under a line that is too thin to. */
export function LineHandle({ board, camera, item }: Drawn & { item: Extract<BoardItem, { kind: 'line' }> }) {
  const from = camera.at(item.x, item.y);
  const to = camera.at(item.x + item.dx, item.y + item.dy);
  return <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="transparent" strokeWidth={tokenSize(board) * 0.6} strokeLinecap="round" />;
}
