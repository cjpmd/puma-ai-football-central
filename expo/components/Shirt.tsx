import { memo, useId } from "react";
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Stop } from "react-native-svg";

import { drawnLetters } from "@/lib/shirt-letters";
import {
  BODY_FOLDS,
  drawShirt,
  HEM,
  MIRROR,
  SHADE_ACROSS,
  SHADE_DOWN,
  SHADE_SLEEVE,
  SHIRT_HEIGHT,
  SHIRT_WIDTH,
  type ShirtDesign,
  shirtNumber,
  type ShirtSide,
  SLEEVE_FOLDS,
} from "@/lib/shirt";

const stops = (shade: typeof SHADE_DOWN) => shade.map((stop) => <Stop key={stop.at} offset={stop.at} stopColor={stop.color} stopOpacity={stop.opacity} />);

interface ShirtProps {
  design: ShirtDesign;
  /** In points; the height follows. */
  width: number;
  side?: ShirtSide;
  /** Worn on the back. */
  number?: number | null;
  /** Across the shoulders, in capitals. */
  name?: string;
}

/** One of the team's shirts. Decoration to a screen reader: whatever holds it says whose it is. */
export const Shirt = memo(function Shirt({ design, width, side = "back", number, name = "" }: ShirtProps) {
  // On the web every drawing shares one page, so each needs names of its own.
  const id = useId().replace(/\W/g, "");
  const shirt = drawShirt(design, side);
  const figures = side === "back" ? shirtNumber(number) : [];
  const letters = side === "back" ? drawnLetters(name) : [];
  const sleeve = (
    <>
      <Path d={shirt.sleeve} fill={design.sleeveColor} />
      <Path d={shirt.cuff} fill={design.collarColor} />
      <Path d={shirt.sleeve} fill={`url(#${id}l)`} stroke="#000000" strokeOpacity={0.28} strokeWidth={1} />
      <G clipPath={`url(#${id}s)`}>
        {SLEEVE_FOLDS.map((fold) => (
          <Path key={fold.d} d={fold.d} fill="#000000" fillOpacity={fold.strength} />
        ))}
      </G>
    </>
  );
  return (
    <Svg width={width} height={(width * SHIRT_HEIGHT) / SHIRT_WIDTH} viewBox={`0 0 ${SHIRT_WIDTH} ${SHIRT_HEIGHT}`} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <ClipPath id={`${id}b`}>
          <Path d={shirt.body} />
        </ClipPath>
        <ClipPath id={`${id}s`}>
          <Path d={shirt.sleeve} />
        </ClipPath>
        <LinearGradient id={`${id}h`} x1="46" x2="154" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          {stops(SHADE_ACROSS)}
        </LinearGradient>
        <LinearGradient id={`${id}v`} x1="0" x2="0" y1="0" y2="240" gradientUnits="userSpaceOnUse">
          {stops(SHADE_DOWN)}
        </LinearGradient>
        <LinearGradient id={`${id}l`} x1="10" x2="52" y1="70" y2="88" gradientUnits="userSpaceOnUse">
          {stops(SHADE_SLEEVE)}
        </LinearGradient>
        <LinearGradient id={`${id}p`} x1="0" x2="0" y1="40" y2="225" gradientUnits="userSpaceOnUse">
          <Stop offset={0} stopColor={design.stripeColor} stopOpacity={0} />
          <Stop offset={1} stopColor={design.stripeColor} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <G>{sleeve}</G>
      <G transform={MIRROR}>{sleeve}</G>
      {shirt.neck ? (
        <>
          <Path d={shirt.neck} fill={design.shirtColor} />
          <Path d={shirt.neck} fill="#000000" fillOpacity={0.45} />
        </>
      ) : null}
      <Path d={shirt.body} fill={design.shirtColor} />
      <G clipPath={`url(#${id}b)`}>
        {shirt.pattern ? <Path d={shirt.pattern} fill={shirt.fades ? `url(#${id}p)` : design.stripeColor} /> : null}
        {BODY_FOLDS.map((fold) => (
          <Path key={fold.d} d={fold.d} fill={fold.light ? "#ffffff" : "#000000"} fillOpacity={fold.strength} />
        ))}
        <Path d={HEM} fill="none" stroke="#000000" strokeOpacity={0.2} strokeWidth={0.9} />
        {shirt.yoke ? <Path d={shirt.yoke} fill="none" stroke="#000000" strokeOpacity={0.2} strokeWidth={0.9} /> : null}
      </G>
      <Path d={shirt.body} fill={`url(#${id}h)`} />
      <Path d={shirt.body} fill={`url(#${id}v)`} stroke="#000000" strokeOpacity={0.3} strokeWidth={1} />
      <Path d={shirt.collar} fill={design.collarColor} stroke="#000000" strokeOpacity={0.3} strokeWidth={0.9} />
      {shirt.crest ? <Path d={shirt.crest} fill={shirt.numberColor} fillOpacity={0.92} /> : null}
      {shirt.numberOutline
        ? figures.map((figure, index) => (
            <Path key={`o${index}`} d={figure.d} transform={figure.transform} fill={shirt.numberOutline!} stroke={shirt.numberOutline!} strokeWidth={9 / figure.scale} strokeLinejoin="round" />
          ))
        : null}
      {figures.map((figure, index) => (
        <Path key={index} d={figure.d} transform={figure.transform} fill={shirt.numberColor} />
      ))}
      {shirt.numberOutline
        ? letters.map((letter, index) => (
            <Path key={`l${index}`} d={letter.d} transform={letter.transform} fill={shirt.numberOutline!} stroke={shirt.numberOutline!} strokeWidth={5 / letter.scale} strokeLinejoin="round" />
          ))
        : null}
      {letters.map((letter, index) => (
        <Path key={`n${index}`} d={letter.d} transform={letter.transform} fill={shirt.numberColor} />
      ))}
    </Svg>
  );
});
