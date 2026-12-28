import { Play } from 'lucide-react';
import { useMemo } from 'react';

import { type DrillBoard, pathsOf, playingTime, spotsAt } from '@/lib/drill-board';
import { cameraFor } from '@/lib/drill-scene';
import { Items, Paths, Pitch } from './BoardScene';
import { DrillStill } from './DrillStill';
import { usePlayback } from './usePlayback';

function Moving({ board }: { board: DrillBoard }) {
  const { time } = usePlayback(playingTime(board), true);
  const camera = useMemo(() => cameraFor(board, 0), [board]);
  const { spots, step } = spotsAt(board, time);
  const paths = useMemo(() => pathsOf(board, step), [board, step]);
  const { x, y, w, h } = camera.box;
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true" className="absolute inset-0 h-full w-full bg-[#2a7340]">
      <Pitch board={board} camera={camera} />
      <Paths board={board} camera={camera} paths={paths} />
      <Items board={board} camera={camera} spots={spots} />
    </svg>
  );
}

/** A drill's picture on a card: still, and moving while the pointer is on the card. Only one moves at a time, so a page of thirty stays calm and quick. */
export function DrillPreview({ board, over }: { board: DrillBoard; over: boolean }) {
  const moves = playingTime(board) > 0;
  return (
    <div className="relative aspect-[8/5] w-full">
      <DrillStill board={board} className="block h-full w-full bg-[#2a7340]" />
      {moves && over ? <Moving board={board} /> : null}
      {moves && !over ? (
        <span className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white" aria-hidden="true">
          <Play className="h-4 w-4 fill-current" />
        </span>
      ) : null}
    </div>
  );
}
