import { type DrillBoard, pathsOf, playerCount, spotsAfter } from '@/lib/drill-board';
import { cameraFor } from '@/lib/drill-scene';
import { Items, Paths, Pitch } from './BoardScene';

/** One picture of a drill: the set-up with every line on it, or a single move for a printed plan. */
export function DrillStill({ board, step, className = '' }: { board: DrillBoard; step?: number; className?: string }) {
  const camera = cameraFor(board, 0);
  const { x, y, w, h } = camera.box;
  const shown = step === undefined ? board.steps.map((_, index) => index) : [step];
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={step === undefined ? `Drawing of the drill, ${playerCount(board)} players` : `Move ${step + 1}`} className={className}>
      <Pitch board={board} camera={camera} />
      {shown.map((index) => <Paths key={index} board={board} camera={camera} paths={pathsOf(board, index)} faint={step === undefined && index > 0} />)}
      <Items board={board} camera={camera} spots={spotsAfter(board, step ?? 0)} />
    </svg>
  );
}
