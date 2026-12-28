import { Box, Pause, Play } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { type DrillBoard, pathsOf, playerCount, playingTime, spotsAfter, spotsAt } from '@/lib/drill-board';
import { cameraFor } from '@/lib/drill-scene';
import { Items, Paths, Pitch } from './BoardScene';
import { movesAllowed, usePlayback, useTilt } from './usePlayback';

/** A drill to watch: play it, go to any move, slow it down, and look from above or in 3D. `autoPlay` starts it straight away. */
export function DrillPlayer({ board, autoPlay = false }: { board: DrillBoard; autoPlay?: boolean }) {
  const length = playingTime(board);
  const { playing, setPlaying, time, seek, speed, setSpeed } = usePlayback(length, autoPlay && movesAllowed());
  const [leaning, setLeaning] = useState(false);
  const tilt = useTilt(leaning);
  const camera = useMemo(() => cameraFor(board, tilt), [board, tilt]);
  const { spots, step } = useMemo(() => (length > 0 ? spotsAt(board, time) : { spots: spotsAfter(board, 0), step: 0 }), [board, time, length]);
  const paths = useMemo(() => pathsOf(board, step), [board, step]);
  const { x, y, w, h } = camera.box;
  const starts = board.steps.map((_, index) => board.steps.slice(0, index).reduce((sum, one) => sum + one.seconds, 0));
  return (
    <div className="overflow-hidden rounded-xl bg-[#14281b]">
      <svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={`Drill with ${playerCount(board)} players and ${board.steps.length} moves`} className="block max-h-[60vh] w-full">
        <Pitch board={board} camera={camera} />
        <Paths board={board} camera={camera} paths={paths} />
        <Items board={board} camera={camera} spots={spots} />
      </svg>
      <div className="space-y-2 bg-black/40 p-3">
        {length > 0 ? <p className="min-h-10 text-sm text-white" aria-live={playing ? 'off' : 'polite'}>{board.steps[step]?.note}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          {length > 0 ? (
            <Button className="h-11 w-11 p-0" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>
              {playing ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
            </Button>
          ) : null}
          <Button variant="outline" className={`h-11 w-11 p-0 ${leaning ? 'border-white bg-white/20' : ''}`} aria-label="3D view" title="3D view" aria-pressed={leaning} onClick={() => setLeaning(!leaning)}>
            <Box className="h-5 w-5" aria-hidden="true" />
          </Button>
          {length > 0 ? (
            <Button variant="ghost" className="h-11" onClick={() => setSpeed(speed === 1 ? 0.5 : 1)} aria-pressed={speed !== 1}>
              {speed === 1 ? 'Slow down' : 'Normal speed'}
            </Button>
          ) : null}
        </div>
        {length > 0 ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Moves">
            {board.steps.map((one, index) => (
              <Button key={one.id} variant="outline" className={`h-11 min-w-11 px-3 ${index === step ? 'border-white bg-white/20' : ''}`} aria-label={`Go to move ${index + 1}`} aria-pressed={index === step} onClick={() => { setPlaying(false); seek(starts[index]!); }}>
                {index + 1}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
