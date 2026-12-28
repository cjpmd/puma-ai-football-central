import { useCallback, useEffect, useRef, useState } from 'react';

/** False for someone who has asked their device for less movement: nothing should start by itself. */
export const movesAllowed = () => typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A clock that runs from 0 to `length` seconds, holds the last picture for a moment, and goes round again. */
export function usePlayback(length: number, start = false) {
  const [playing, setPlaying] = useState(start);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const clock = useRef(0);

  const seek = useCallback((to: number) => {
    clock.current = to;
    setTime(to);
  }, []);

  useEffect(() => {
    if (!playing || length <= 0) return;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      // A tab left in the background comes back with a long gap: carry on from where it was.
      clock.current += (Math.min(100, last === null ? 0 : now - last) / 1000) * speed;
      last = now;
      if (clock.current > length + 0.8) clock.current = 0;
      setTime(Math.min(length, clock.current));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, length, speed]);

  return { playing, setPlaying, time, seek, speed, setSpeed };
}

/** Eases towards 0 or 1, or goes straight there for someone who has asked for less movement. */
export function useTilt(on: boolean) {
  const [tilt, setTilt] = useState(on ? 1 : 0);
  const now = useRef(tilt);
  useEffect(() => {
    const goal = on ? 1 : 0;
    const from = now.current;
    if (from === goal) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      now.current = goal;
      setTilt(goal);
      return;
    }
    let frame = 0;
    let began: number | null = null;
    const tick = (at: number) => {
      began ??= at;
      const part = Math.min(1, (at - began) / 450);
      now.current = from + (goal - from) * part * part * (3 - 2 * part);
      setTilt(now.current);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [on]);
  return tilt;
}
