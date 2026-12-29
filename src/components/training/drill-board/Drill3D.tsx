import { useEffect, useRef } from 'react';

import { type Showing, startStage } from '@/lib/drill-3d-stage';
import type { DrillBoard } from '@/lib/drill-board';

/** A drill with real footballers in it. `show` says what to draw whenever the screen is ready for another picture; `onFail` is told if this device can't. */
export default function Drill3D({ board, show, label, onFail }: { board: DrillBoard; show: () => Showing; label: string; onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ show, onFail });
  latest.current = { show, onFail };
  useEffect(() => (canvas.current ? startStage(canvas.current, board, () => latest.current.show(), () => latest.current.onFail()) : undefined), [board]);
  return <canvas ref={canvas} role="img" aria-label={label} className="block h-full w-full" />;
}
