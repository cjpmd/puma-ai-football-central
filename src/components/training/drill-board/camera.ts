import type { DrillBoard, Vec } from '@/lib/drill-board';
import { tokenSize } from '@/lib/drill-board';

export interface Camera {
  /** A place on the grass, or `z` metres above it, on the drawing. */
  at: (x: number, y: number, z?: number) => Vec & { scale: number };
  /** The place on the grass under a point of the drawing. */
  ground: (point: Vec) => Vec;
  box: { x: number; y: number; w: number; h: number };
  /** 0 from straight above, 1 fully tilted. */
  tilt: number;
}

const ANGLE = (50 * Math.PI) / 180;

/** Straight above the pitch at 0, leaning back towards the touchline at 1. The grass is flat, so a tap can be read back to a place. */
export function cameraFor(board: DrillBoard, tilt: number): Camera {
  const { w, h } = board.pitch;
  const far = Math.max(w, h) * 1.9;
  const s = Math.sin(ANGLE * tilt);
  const c = Math.cos(ANGLE * tilt);
  const at = (x: number, y: number, z = 0) => {
    const dx = x - w / 2;
    const dy = y - h / 2;
    const scale = far / (far - dy * s - z * c);
    return { x: dx * scale, y: (dy * c - z * s) * scale, scale };
  };
  const ground = (point: Vec) => {
    const dy = (point.y * far) / (c * far + point.y * s);
    return { x: (point.x * (far - dy * s)) / far + w / 2, y: dy + h / 2 };
  };
  const edge = tokenSize(board) * 0.75;
  const corners = [at(-edge, -edge), at(w + edge, -edge), at(-edge, h + edge), at(w + edge, h + edge)];
  const left = Math.min(...corners.map((one) => one.x));
  const right = Math.max(...corners.map((one) => one.x));
  const top = Math.min(...corners.map((one) => one.y)) - edge * tilt * 1.6;
  const bottom = Math.max(...corners.map((one) => one.y));
  return { at, ground, box: { x: left, y: top, w: right - left, h: bottom - top }, tilt };
}
