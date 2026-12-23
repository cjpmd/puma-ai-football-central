import { memo, type ReactElement, useId } from "react";
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import type { CardLook } from "@/lib/playerCard";

export const CARD_WIDTH = 320;
export const CARD_HEIGHT = 480;
// A plate with its corners cut, like a dressing-room locker tag.
const EDGE = "M34 3H286L317 34V446L286 477H34L3 446V34Z";
const INNER = "M38 11H282L309 38V442L282 469H38L11 442V38Z";

const ray = (angle: number, spread: number) => {
  const at = (degrees: number) => `${160 + 520 * Math.cos((degrees * Math.PI) / 180)} ${165 + 520 * Math.sin((degrees * Math.PI) / 180)}`;
  return `M160 165L${at(angle)}L${at(angle + spread)}Z`;
};
// Scattered by a fixed rule, so a card looks the same every time it is drawn.
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 97 + 31) % 306, y: (i * 151 + 17) % 330, r: 0.8 + ((i * 7) % 5) * 0.55 }));

/** Each look's own pattern, in its light colour. */
const MARKS: Record<CardLook["mark"], (light: string) => ReactElement> = {
  rays: (light) => <G fill={light}>{Array.from({ length: 12 }, (_, i) => <Path key={i} d={ray(i * 30, 11)} fillOpacity={i % 2 ? 0.1 : 0.2} />)}</G>,
  beams: (light) => (
    <G fill={light}>
      <Path d="M20 0L70 0L250 340L150 340Z" fillOpacity={0.2} />
      <Path d="M300 0L250 0L70 340L170 340Z" fillOpacity={0.2} />
      <Path d="M130 0L190 0L215 340L105 340Z" fillOpacity={0.13} />
      {[28, 48, 68, 252, 272, 292].map((x) => (
        <Circle key={x} cx={x} cy={22} r={6} fillOpacity={0.75} />
      ))}
    </G>
  ),
  rings: (light) => <G fill="none" stroke={light}>{[70, 104, 140, 178, 218, 260].map((r, i) => <Circle key={r} cx={160} cy={165} r={r} strokeOpacity={0.42 - i * 0.055} strokeWidth={i % 2 ? 2 : 9} />)}</G>,
  waves: (light) => (
    <G fill="none" stroke={light} strokeWidth={14}>
      {Array.from({ length: 8 }, (_, i) => (
        <Path key={i} d={`M-20 ${i * 48 - 10}Q80 ${i * 48 - 70} 160 ${i * 48 - 10}T340 ${i * 48 - 10}`} strokeOpacity={0.08 + (i % 3) * 0.07} />
      ))}
    </G>
  ),
  facets: (light) => (
    <G fill={light} stroke={light} strokeOpacity={0.35} strokeWidth={1.5}>
      <Path d="M0 0H130L70 110Z" fillOpacity={0.16} />
      <Path d="M130 0L70 110L200 150Z" fillOpacity={0.05} />
      <Path d="M130 0H320L200 150Z" fillOpacity={0.2} />
      <Path d="M320 0V170L200 150Z" fillOpacity={0.09} />
      <Path d="M0 0L70 110L0 230Z" fillOpacity={0.07} />
      <Path d="M70 110L200 150L110 290Z" fillOpacity={0.17} />
      <Path d="M70 110L0 230L110 290Z" fillOpacity={0.04} />
      <Path d="M200 150L320 170L250 310Z" fillOpacity={0.15} />
      <Path d="M200 150L110 290L250 310Z" fillOpacity={0.07} />
    </G>
  ),
  stars: (light) => <G fill={light}>{STARS.map((star, i) => <Circle key={i} cx={star.x + 7} cy={star.y + 8} r={star.r} fillOpacity={0.35 + (i % 4) * 0.18} />)}</G>,
};

/** A player card's ground, stretched to whatever holds it. */
export const CardArt = memo(function CardArt({ look }: { look: CardLook }) {
  const id = useId().replace(/\W/g, "");
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`} preserveAspectRatio="none" style={{ position: "absolute" }} pointerEvents="none">
      <Defs>
        <ClipPath id={`${id}c`}>
          <Path d={INNER} />
        </ClipPath>
        <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor={look.ground[0]} />
          <Stop offset={1} stopColor={look.ground[1]} />
        </LinearGradient>
        <LinearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset={0} stopColor={look.light} />
          <Stop offset={0.45} stopColor={look.metal} />
          <Stop offset={0.55} stopColor={look.ground[0]} />
          <Stop offset={1} stopColor={look.light} />
        </LinearGradient>
        <RadialGradient id={`${id}l`} cx="160" cy="165" r="190" gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor={look.light} stopOpacity={0.5} />
          <Stop offset={1} stopColor={look.light} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor="#000000" stopOpacity={0} />
          <Stop offset={0.35} stopColor="#000000" stopOpacity={0.6} />
          <Stop offset={1} stopColor="#000000" stopOpacity={0.7} />
        </LinearGradient>
      </Defs>
      <Path d={EDGE} fill={`url(#${id}m)`} />
      <G clipPath={`url(#${id}c)`}>
        <Rect width={CARD_WIDTH} height={CARD_HEIGHT} fill={`url(#${id}g)`} />
        <Rect width={CARD_WIDTH} height={360} fill={`url(#${id}l)`} />
        {MARKS[look.mark](look.light)}
        {/* Dark under the words, whatever the pattern. */}
        <Rect y={230} width={CARD_WIDTH} height={250} fill={`url(#${id}d)`} />
      </G>
      <Path d={INNER} fill="none" stroke={look.light} strokeOpacity={0.55} strokeWidth={1.5} />
    </Svg>
  );
});
