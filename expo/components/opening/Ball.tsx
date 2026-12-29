import Animated, { type SharedValue, useAnimatedProps } from "react-native-reanimated";
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from "react-native-svg";

// A real ball: twelve five-sided panels and the seams between them, worked out once and turned in three dimensions.
type Point = [number, number, number];
const unit = (v: Point): Point => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};
const between = (a: Point, b: Point, k: number): Point => unit([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const MIDDLES: Point[] = [-1, 1].flatMap((a) => [-GOLDEN, GOLDEN].flatMap((b): Point[] => [[0, a, b], [a, b, 0], [b, 0, a]])).map(unit);
const near = (a: Point) => MIDDLES.filter((b) => a !== b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.2);
const PANELS: Point[][] = MIDDLES.map((middle) => {
  const corners = near(middle).map((other) => between(middle, other, 1 / 3));
  const first = corners[0]!;
  const along = first[0] * middle[0] + first[1] * middle[1] + first[2] * middle[2];
  const u = unit([first[0] - middle[0] * along, first[1] - middle[1] * along, first[2] - middle[2] * along]);
  const v: Point = [middle[1] * u[2] - middle[2] * u[1], middle[2] * u[0] - middle[0] * u[2], middle[0] * u[1] - middle[1] * u[0]];
  const angle = (p: Point) => Math.atan2(p[0] * v[0] + p[1] * v[1] + p[2] * v[2], p[0] * u[0] + p[1] * u[1] + p[2] * u[2]);
  return corners.sort((a, b) => angle(a) - angle(b));
});
const SEAMS: Point[][] = MIDDLES.flatMap((a, i) => near(a).flatMap((b) => (MIDDLES.indexOf(b) > i ? [[1 / 3, 1 / 2, 2 / 3].map((k) => between(a, b, k))] : [])));

/** The panels, or the seams, facing us once the ball has rolled `rx` and turned `ry`, on a 100 by 100 grid. */
function facing(lines: Point[][], rx: number, ry: number, closed: boolean): string {
  "worklet";
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  let d = "";
  for (const line of lines) {
    let part = "";
    let depth = 0;
    for (let i = 0; i < line.length; i++) {
      const [x, y, z] = line[i]!;
      const back = y * sx + z * cx;
      depth += back * cy - x * sy;
      part += `${i === 0 ? "M" : "L"}${(50 + 48 * (x * cy + back * sy)).toFixed(1)} ${(50 + 48 * (y * cx - z * sx)).toFixed(1)}`;
    }
    if (depth > -0.15) d += closed ? `${part}Z` : part;
  }
  return d || "M0 0";
}

const Drawn = Animated.createAnimatedComponent(Path);

export function Ball({ size, rx, ry }: { size: number; rx: SharedValue<number>; ry: SharedValue<number> }) {
  const seams = useAnimatedProps(() => ({ d: facing(SEAMS, rx.value, ry.value, false) }));
  const panels = useAnimatedProps(() => ({ d: facing(PANELS, rx.value, ry.value, true) }));
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id="ball" cx="33%" cy="28%" r="75%">
          <Stop offset={0} stopColor="#ffffff" />
          <Stop offset={0.62} stopColor="#efe8f8" />
          <Stop offset={1} stopColor="#8f7fb0" />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={49} fill="url(#ball)" />
      <Drawn animatedProps={seams} fill="none" stroke="#6d5b8c" strokeWidth={2.4} strokeLinecap="round" />
      <Drawn animatedProps={panels} fill="#24143f" />
    </Svg>
  );
}
