/**
 * The phone app's Kick-off (`expo/components/opening/KickOff.tsx`) drawn on a canvas: the stopwatch reaches twelve and
 * becomes the centre circle, the ball is struck, and the circle opens onto the page behind.
 */
export const KICK_OFF = { length: 1.8, still: 1.1 } as const;

const TAU = Math.PI * 2;
const WATCH = 72;
const CIRCLE = 106;
const BAND = 56;
// A pitch mown in rings about its centre circle, darker away from the lights.
const TURF = [
  "#23864b",
  "#1d7341",
  "#217c46",
  "#1a673a",
  "#1b6b3d",
  "#155733",
  "#175a35",
  "#114829",
  "#134b2c",
  "#0f3f25",
  "#113f27",
  "#0d351f",
] as const;
export const FACE = '"Barlow Condensed Opening", "Arial Narrow", sans-serif';

const seg = (t: number, a: number, b: number) =>
  Math.min(1, Math.max(0, (t - a) / (b - a)));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const out = (k: number) => 1 - (1 - k) ** 3;
const snap = (k: number) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k));
const io = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

// A real ball: twelve five-sided panels and the seams between them, turned in three dimensions.
type Point = [number, number, number];
const unit = ([x, y, z]: Point): Point => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const between = (a: Point, b: Point, k: number): Point =>
  unit([mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]);
const GOLDEN = (1 + Math.sqrt(5)) / 2;
const MIDDLES: Point[] = [-1, 1]
  .flatMap((a) =>
    [-GOLDEN, GOLDEN].flatMap((b): Point[] => [
      [0, a, b],
      [a, b, 0],
      [b, 0, a],
    ]),
  )
  .map(unit);
const near = (a: Point) =>
  MIDDLES.filter(
    (b) => a !== b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.2,
  );
const PANELS = MIDDLES.map((middle) => {
  const corners = near(middle).map((other) => between(middle, other, 1 / 3));
  const first = corners[0]!;
  const along = dot(first, middle);
  const u = unit([
    first[0] - middle[0] * along,
    first[1] - middle[1] * along,
    first[2] - middle[2] * along,
  ]);
  const v: Point = [
    middle[1] * u[2] - middle[2] * u[1],
    middle[2] * u[0] - middle[0] * u[2],
    middle[0] * u[1] - middle[1] * u[0],
  ];
  const angle = (p: Point) => Math.atan2(dot(p, v), dot(p, u));
  return corners.sort((a, b) => angle(a) - angle(b));
});
const SEAMS = MIDDLES.flatMap((a, i) =>
  near(a).flatMap((b) =>
    MIDDLES.indexOf(b) > i
      ? [[1 / 3, 1 / 2, 2 / 3].map((k) => between(a, b, k))]
      : [],
  ),
);

function ball(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  roll: number,
) {
  const [cx, sx, cy, sy] = [
    Math.cos(roll),
    Math.sin(roll),
    Math.cos(0.25),
    Math.sin(0.25),
  ];
  const trace = (line: Point[], closed: boolean) => {
    const turned = line.map(([a, b, d]) => {
      const back = b * sx + d * cx;
      return {
        x: (a * cy + back * sy) * r * 0.97,
        y: (b * cx - d * sx) * r * 0.97,
        z: back * cy - a * sy,
      };
    });
    if (turned.reduce((sum, p) => sum + p.z, 0) < -0.15) return;
    turned.forEach((p, i) =>
      i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y),
    );
    if (closed) c.closePath();
  };
  c.save();
  c.translate(x, y);
  const shade = c.createRadialGradient(
    -r * 0.35,
    -r * 0.45,
    r * 0.1,
    0,
    0,
    r * 1.05,
  );
  shade.addColorStop(0, "#ffffff");
  shade.addColorStop(0.62, "#efe8f8");
  shade.addColorStop(1, "#8f7fb0");
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fillStyle = shade;
  c.fill();
  c.lineCap = "round";
  c.lineWidth = Math.max(0.7, r * 0.05);
  c.strokeStyle = "#6d5b8c";
  c.beginPath();
  for (const seam of SEAMS) trace(seam, false);
  c.stroke();
  c.fillStyle = "#24143f";
  c.beginPath();
  for (const panel of PANELS) trace(panel, true);
  c.fill();
  c.restore();
}

/** One moment of it, `t` seconds in, on a canvas `width` by `height`. */
export function drawKickOff(
  c: CanvasRenderingContext2D,
  t: number,
  width: number,
  height: number,
  name: string | null,
) {
  c.clearRect(0, 0, width, height);
  // Drawn for a phone, and a little larger on a computer.
  const u = Math.min(1.35, Math.max(0.6, height / 844));
  const y = (height * 0.474) / u;
  const x = width / 2 / u;
  const [w, h] = [width / u, height / u];
  const far = Math.hypot(x, Math.max(y, h - y));
  c.save();
  c.scale(u, u);

  const opens = 1 + (far / CIRCLE) * seg(t, 1.2, 1.72) ** 3;
  const disc = (r: number, fill: string | CanvasGradient, alpha = 1) => {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fillStyle = fill;
    c.fill();
    c.globalAlpha = 1;
  };
  const ring = (
    r: number,
    thick: number,
    stroke: string | CanvasGradient,
    alpha = 1,
  ) => {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.lineWidth = thick;
    c.strokeStyle = stroke;
    c.stroke();
    c.globalAlpha = 1;
  };

  if (t < 1.1) {
    const night = c.createLinearGradient(0, 0, 0, h);
    night.addColorStop(0, "#0b0614");
    night.addColorStop(1, "#2c1849");
    c.fillStyle = night;
    c.fillRect(0, 0, w, h);
  }
  const bands = Math.ceil((far - CIRCLE) / BAND) + 1;
  for (let i = 0; i < bands; i++) {
    const middle = (CIRCLE + BAND * (i + 0.5)) * opens;
    // They light up outwards, all of them by the time the ball is struck however wide the screen.
    const from = 0.42 + (0.34 * i) / bands;
    if (middle - (BAND / 2) * opens < far)
      ring(
        middle,
        (BAND + 1) * opens,
        TURF[Math.min(i + 1, TURF.length - 1)]!,
        seg(t, from, from + 0.12),
      );
  }
  disc(CIRCLE * opens, TURF[0], seg(t, 0.4, 0.5) * (1 - seg(t, 1.19, 1.27)));
  const line = out(seg(t, 0.52, 0.86));
  if (line > 0) {
    c.lineWidth = 3.5 * Math.min(3, opens);
    c.strokeStyle = "#ffffffe0";
    c.beginPath();
    for (const side of [-1, 1]) {
      c.moveTo(x + side * CIRCLE * opens, y);
      c.lineTo(x + side * (CIRCLE * opens + (x - CIRCLE + 8) * line), y);
    }
    c.stroke();
  }

  const said = 1 - seg(t, 1.24, 1.4);
  const rise = (
    words: string,
    size: number,
    top: number,
    at: number,
    colour: string,
  ) => {
    const k = snap(seg(t, at, at + 0.32));
    if (k <= 0 || said <= 0) return;
    c.save();
    c.globalAlpha = said;
    c.beginPath();
    c.rect(0, top, w, size * 1.2);
    c.clip();
    c.textAlign = "center";
    c.fillStyle = colour;
    c.font = `700 ${size}px ${FACE}`;
    const wide = c.measureText(words).width;
    if (wide > w - 48) c.font = `700 ${(size * (w - 48)) / wide}px ${FACE}`;
    c.fillText(words, x, top + size * 0.98 + (1 - k) * size * 1.2);
    c.restore();
  };
  const under = y + 169 + (1 - said) * 40;
  if (name) {
    rise("WELCOME", 30, under, 0.72, "#e6daf8");
    rise(name.toUpperCase(), 88, under + 34, 0.78, "#ffffff");
  } else rise("WELCOME", 72, under, 0.72, "#ffffff");

  const grows = out(seg(t, 0.42, 0.78));
  const wave = out(seg(t, 0.34, 0.8));
  if (t >= 0.34)
    ring(mix(76, 210, wave), mix(5, 1, wave), "#d9c2f6", (1 - wave) * 0.7);
  const metal = c.createLinearGradient(
    x - WATCH,
    y - WATCH,
    x + WATCH,
    y + WATCH,
  );
  metal.addColorStop(0, "#d9c2f6");
  metal.addColorStop(1, "#8b5bd1");
  ring(
    mix(WATCH, CIRCLE, grows),
    mix(11.5, 8, grows),
    metal,
    1 - seg(t, 0.44, 0.62),
  );
  ring(
    mix(WATCH, CIRCLE, grows) * opens,
    3.5 * Math.min(4, opens),
    "#ffffff",
    seg(t, 0.42, 0.62),
  );

  const gone = out(seg(t, 0.42, 0.6));
  if (gone < 1) {
    const pressed = seg(t, 0.3, 0.36) - out(seg(t, 0.36, 0.46));
    const lift = pressed * 7 - gone * 46;
    c.globalAlpha = 1 - gone;
    c.fillStyle = metal;
    c.beginPath();
    c.roundRect(x - 11.5, y - 101 + lift, 23, 14, 4);
    c.roundRect(x - 7, y - 110 + lift, 14, 13, 3);
    c.roundRect(x - 2.2, y - 62, 4.4, 11, 2);
    c.fill();
    c.globalAlpha = 1;
  }
  const reach = 54 * (1 - out(seg(t, 0.4, 0.54)));
  if (reach > 1) {
    // From where it points on the app's icon, round to twelve.
    const angle = (mix(50, 360, io(seg(t, 0.02, 0.34))) / 360) * TAU - TAU / 4;
    c.lineCap = "round";
    c.lineWidth = 6.4;
    c.strokeStyle = "#ffffff";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
    c.stroke();
    c.lineCap = "butt";
  }
  if (t < 0.46) disc(7.5, "#ffffff");
  const away = seg(t, 1.14, 1.5) ** 1.5;
  if (t >= 0.44 && away < 1) {
    const r = mix(7.5, 19, out(seg(t, 0.44, 0.66))) * (1 + away * 0.9);
    c.globalAlpha = 0.34 * seg(t, 0.46, 0.66) * (1 - seg(t, 1.14, 1.24));
    c.fillStyle = "#05020b";
    c.beginPath();
    c.ellipse(x + 5, y + 16, 18, 8.5, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
    ball(
      c,
      x + Math.sin(away * 2.4) * 34,
      y - away * (y + 80),
      r,
      0.3 + away * 13,
    );
  }
  c.restore();
}
