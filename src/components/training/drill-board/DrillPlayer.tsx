import { Box, Orbit, Pause, Play, Square, Volume2 } from 'lucide-react';
import { lazy, type PointerEvent, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { type DrillBoard, pathsOf, playerCount, playingTime, spotsAfter, spotsAt } from '@/lib/drill-board';
import { cameraFor, mineMarks, nameMarks, ON_END, WALK } from '@/lib/drill-scene';
import type { View } from '@/lib/drill-3d';
import { type DrillTalk, linesFor } from '@/lib/drill-voice';
import { sayerFor } from '@/lib/speech';
import { type Say, useNarration } from '@/lib/use-narration';
import { Items, Marks, Paths, Pitch } from './BoardScene';
import { usePhone } from './usePhone';
import { movesAllowed, usePlayback, useTilt } from './usePlayback';

// The 3D drawing code is big, so it only comes when someone watches a drill in 3D.
const Drill3D = lazy(() => import('./Drill3D'));

const silent: Say = (_, done) => {
  done();
  return () => {};
};

/**
 * A drill to watch: play it, go to any move, slow it down, or have it read out. In 3D it is played by footballers, with a camera
 * that follows the ball or walks round, and can be dragged round by hand. `autoPlay` starts it straight away, in 3D; `talk` is
 * what is read out besides the moves. A match tactic (`tactic`) starts flat, so everyone can be seen, stands on end on a phone,
 * and shows the names and the viewer's own shirts it is given.
 */
export function DrillPlayer({ board, autoPlay = false, talk, tactic }: { board: DrillBoard; autoPlay?: boolean; talk?: DrillTalk | undefined; tactic?: { names: Record<string, string>; mine: readonly string[] } | undefined }) {
  const phone = usePhone();
  const end = tactic && phone ? ON_END : 0;
  const length = playingTime(board);
  const { playing, setPlaying, time, running, seek, speed, setSpeed, hold } = usePlayback(length, autoPlay && movesAllowed());
  const [leaning, setLeaning] = useState(autoPlay && !tactic);
  const tilt = useTilt(leaning);
  const starts = useMemo(() => board.steps.map((_, index) => board.steps.slice(0, index).reduce((sum, one) => sum + one.seconds, 0)), [board]);

  /* ---------- the camera ---------- */

  // Where it was turned to by hand, and how long it had been playing when it last set off by itself.
  const [turned, setTurned] = useState(0);
  const [walkedFrom, setWalkedFrom] = useState(0);
  const [walks, setWalks] = useState(true);
  const grip = useRef<{ x: number; from: number } | null>(null);
  const [view, setView] = useState<View>('follow');
  const spin = turned + (leaning && walks && view === 'round' ? (running - walkedFrom) * WALK : 0);
  const lean = (on: boolean, how = view) => {
    setView(how);
    setTurned(0);
    setWalkedFrom(running);
    setWalks(movesAllowed());
    setLeaning(on);
  };
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (!leaning || event.button !== 0 || !event.isPrimary) return;
    grip.current = { x: event.clientX, from: spin };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (view === 'round') setTurned(spin);
    setWalks(false);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (grip.current && event.isPrimary) setTurned(grip.current.from - ((event.clientX - grip.current.x) / event.currentTarget.clientWidth) * Math.PI);
  };
  const camera = useMemo(() => cameraFor(board, tilt, spin + end), [board, tilt, spin, end]);

  /* ---------- the voice ---------- */

  const lines = useMemo(() => linesFor(board, talk), [board, talk]);
  const say = useMemo(() => (typeof window === 'undefined' ? null : sayerFor(lines)), [lines]);
  const { line, said, start, stop, next } = useNarration(
    lines,
    say ?? silent,
    ({ move }) => {
      const from = starts[move];
      if (from !== undefined) {
        // A move plays as it is described, and waits at its end for the voice.
        hold.current = starts[move + 1] ?? length;
        seek(from);
      } else if (movesAllowed()) {
        // The set-up and the coaching points aren't about one move, so the whole drill keeps going round.
        hold.current = null;
      } else {
        hold.current = move < 0 ? 0 : length;
        seek(hold.current);
      }
      setPlaying(true);
    },
    () => {
      hold.current = null;
      setPlaying(movesAllowed());
    },
  );
  const reading = line !== null;
  // On to the next line once this one has been said and its move has played.
  useEffect(() => {
    if (reading && said && (hold.current === null || time >= hold.current - 0.01)) next();
  }, [reading, said, time, next, hold]);
  const quiet = () => {
    hold.current = null;
    stop();
  };
  const read = () => {
    if (reading) {
      quiet();
      setPlaying(movesAllowed());
      return;
    }
    if (!leaning && !tactic && movesAllowed()) lean(true);
    start();
  };

  const { spots, step } = useMemo(() => (length > 0 ? spotsAt(board, time) : { spots: spotsAfter(board, 0), step: 0 }), [board, time, length]);
  const showing = line && board.steps[line.move] ? line.move : step;
  const paths = useMemo(() => pathsOf(board, showing), [board, showing]);
  const { x, y, w, h } = camera.box;
  // The picture keeps one shape whichever way it is seen from, so nothing below it moves.
  const shape = useMemo(() => {
    const flat = cameraFor(board, 0, end).box;
    if (end) return flat.w / flat.h;
    // On a phone a long, low picture would leave everyone tiny.
    return Math.min(flat.w / flat.h, typeof window !== 'undefined' && window.innerWidth < 640 ? 0.95 : 1.7);
  }, [board, end]);
  const label = `${tactic ? 'Tactic' : 'Drill'} with ${playerCount(board)} players and ${board.steps.length} moves`;
  // A device that can't draw it gets the plain drawing, leaning back.
  const [failed, setFailed] = useState(false);
  const giveUp = useCallback(() => setFailed(true), []);
  const moment = useRef({ time, spin, view, waiting: false });
  moment.current = { time, spin, view, waiting: reading && hold.current !== null && time >= hold.current - 0.01 };
  const show = useCallback(() => moment.current, []);
  const drawing = (
    <svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={label} className="block h-full w-full">
      <Pitch board={board} camera={camera} />
      {(tactic?.mine ?? []).map((id) => (spots[id] ? <Marks key={id} marks={mineMarks(board, camera, spots[id])} /> : null))}
      <Paths board={board} camera={camera} paths={paths} />
      <Items board={board} camera={camera} spots={spots} />
      {Object.entries(tactic?.names ?? {}).map(([id, name]) => (spots[id] ? <Marks key={id} marks={nameMarks(board, camera, spots[id], name)} /> : null))}
    </svg>
  );
  return (
    <div className="overflow-hidden rounded-xl bg-[#14281b]">
      <div
        className={`${end ? 'max-h-[70vh]' : 'max-h-[60vh]'} w-full select-none ${leaning ? 'cursor-grab active:cursor-grabbing' : ''}`}
        style={{ aspectRatio: shape, touchAction: leaning ? 'pan-y' : undefined }}
        onPointerDown={grab}
        onPointerMove={drag}
        onPointerUp={() => { grip.current = null; }}
        onPointerCancel={() => { grip.current = null; }}
      >
        {leaning && !failed ? (
          <Suspense fallback={drawing}>
            <Drill3D board={board} show={show} label={label} onFail={giveUp} />
          </Suspense>
        ) : drawing}
      </div>
      <div className="space-y-2 bg-black/40 p-3">
        {length > 0 ? <p className="min-h-10 text-sm text-white" aria-live={playing ? 'off' : 'polite'}>{line ? line.text : board.steps[step]?.note}</p> : null}
        <div className="flex flex-wrap items-center gap-2">
          {length > 0 ? (
            <Button className="h-11 w-11 p-0" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (reading) quiet(); setPlaying(!playing); }}>
              {playing ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
            </Button>
          ) : null}
          <Button variant="outline" className={`h-11 w-11 p-0 ${leaning ? 'border-white bg-white/20' : ''}`} aria-label="3D view" title="3D view" aria-pressed={leaning} onClick={() => lean(!leaning)}>
            <Box className="h-5 w-5" aria-hidden="true" />
          </Button>
          {leaning ? (
            <Button variant="outline" className={`h-11 w-11 p-0 ${view === 'round' ? 'border-white bg-white/20' : ''}`} aria-label="Fly round" title="Fly round" aria-pressed={view === 'round'} onClick={() => lean(true, view === 'round' ? 'follow' : 'round')}>
              <Orbit className="h-5 w-5" aria-hidden="true" />
            </Button>
          ) : null}
          {length > 0 && say ? (
            <Button variant="outline" className={`h-11 w-11 p-0 ${reading ? 'border-white bg-white/20' : ''}`} aria-label={reading ? 'Stop reading' : 'Read it out'} title={reading ? 'Stop reading' : 'Read it out'} onClick={read}>
              {reading ? <Square className="h-4 w-4 fill-current" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
            </Button>
          ) : null}
          {length > 0 ? (
            <Button variant="ghost" className="h-11" onClick={() => setSpeed(speed === 1 ? 0.5 : 1)} aria-pressed={speed !== 1}>
              {speed === 1 ? 'Slow down' : 'Normal speed'}
            </Button>
          ) : null}
        </div>
        {length > 0 ? (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Moves">
            {board.steps.map((one, index) => (
              <Button key={one.id} variant="outline" className={`h-11 min-w-11 px-3 ${index === showing ? 'border-white bg-white/20' : ''}`} aria-label={`Go to move ${index + 1}`} aria-pressed={index === showing} onClick={() => { if (reading) quiet(); setPlaying(false); seek(starts[index]!); }}>
                {index + 1}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
