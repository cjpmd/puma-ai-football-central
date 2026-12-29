import type { SharedValue } from "react-native-reanimated";

/** What every opening is drawn from: one clock in seconds, the screen, and who it greets. */
export interface OpeningProps {
  t: SharedValue<number>;
  width: number;
  height: number;
  name: string | null;
}

// The layouts are drawn for this screen and stretched to the phone's.
export const DRAWN = { width: 390, height: 844 } as const;

/** How far `t` is from `a` to `b`, from 0 to 1. */
export function seg(t: number, a: number, b: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (t - a) / (b - a)));
}
export function mix(a: number, b: number, k: number): number {
  "worklet";
  return a + (b - a) * k;
}
/** Fast, then settling. */
export function out(k: number): number {
  "worklet";
  return 1 - (1 - k) ** 3;
}
/** Nearly there at once: how type arrives. */
export function snap(k: number): number {
  "worklet";
  return k >= 1 ? 1 : 1 - 2 ** (-10 * k);
}
export function io(k: number): number {
  "worklet";
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
}
