import React, { useId } from 'react';
import {
  BODY_FOLDS,
  drawShirt,
  HEM,
  MIRROR,
  readableOn,
  SHADE_ACROSS,
  SHADE_DOWN,
  SHADE_SLEEVE,
  SHIRT_HEIGHT,
  SHIRT_WIDTH,
  shirtNumber,
  type ShirtSide,
  SLEEVE_FOLDS,
} from '@/lib/shirt';
import { KitDesign, KitPattern, normalizeKitDesign } from '@/types/team';

export interface KitShirtProps {
  /** Shirt body fill (hex). */
  primary?: string;
  /** Sleeve / pattern accent (hex). */
  secondary?: string;
  /** Collar fill (hex). */
  collar?: string;
  /** Shirt pattern. Defaults to 'solid'. */
  pattern?: KitPattern;
  /** Squad number, worn on the back. */
  squadNumber?: number | string;
  /** Render size in px (square). Drives the SVG width/height. */
  size?: number;
  /** Sized by the shirt's own width instead, with no empty space beside it; the height follows. */
  width?: number;
  /** Optional: pass a full KitDesign and we'll normalise it. Overrides individual props. */
  design?: Partial<KitDesign> | null;
  className?: string;
  /** Hides the squad number even if provided. Useful for tiny avatars. */
  hideNumber?: boolean;
  /** Which side to draw. Defaults to the back when there is a number to show, otherwise the front. */
  side?: ShirtSide;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

const stops = (shade: typeof SHADE_DOWN) =>
  shade.map((stop) => <stop key={stop.at} offset={stop.at} stopColor={stop.color} stopOpacity={stop.opacity} />);

/**
 * Single source of truth for shirt rendering on the website: Kit Designer preview, formation pitch tokens and
 * calendar avatars. The shapes come from `@/lib/shirt`, which the phone app draws from too.
 */
export const KitShirt: React.FC<KitShirtProps> = ({
  primary,
  secondary,
  collar,
  pattern = 'solid',
  squadNumber,
  size = 56,
  width,
  design,
  className = '',
  hideNumber = false,
  side,
}) => {
  const id = useId().replace(/\W/g, '');

  // If a `design` is supplied, it wins.
  const body = primary ?? '#3b82f6';
  const kit = normalizeKitDesign(
    design ?? {
      shirtColor: body,
      sleeveColor: secondary ?? body,
      stripeColor: secondary ?? body,
      collarColor: collar ?? '#ffffff',
      pattern,
    }
  );
  // Contrast can only be measured on a full hex colour, and not while one is still being typed into the designer.
  const measured = HEX.test(kit.shirtColor) ? kit.shirtColor : '#ffffff';
  const numberColor = kit.numberColor && HEX.test(kit.numberColor) ? kit.numberColor : readableOn(measured);

  const showNumber = !hideNumber && squadNumber !== undefined && squadNumber !== '' && squadNumber !== null;
  const shown = side ?? (showNumber ? 'back' : 'front');
  const shirt = drawShirt(
    {
      ...kit,
      shirtColor: measured,
      numberColor,
      collarColor: kit.collarColor ?? '#ffffff',
      pattern: kit.pattern ?? 'solid',
      collarStyle: kit.collarStyle ?? 'crew',
      longSleeves: kit.longSleeves ?? false,
    },
    shown
  );
  const figures = showNumber && shown === 'back' ? shirtNumber(squadNumber) : [];

  const sleeve = (
    <>
      <path d={shirt.sleeve} fill={kit.sleeveColor} />
      <path d={shirt.cuff} fill={kit.collarColor} />
      <path d={shirt.sleeve} fill={`url(#${id}l)`} stroke="#000" strokeOpacity={0.28} />
      <g clipPath={`url(#${id}s)`}>
        {SLEEVE_FOLDS.map((fold) => (
          <path key={fold.d} d={fold.d} fillOpacity={fold.strength} />
        ))}
      </g>
    </>
  );

  return (
    <svg
      width={width ?? size}
      height={width ? (width * SHIRT_HEIGHT) / SHIRT_WIDTH : size}
      viewBox={`0 0 ${SHIRT_WIDTH} ${SHIRT_HEIGHT}`}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      style={{ display: 'block' }}
    >
      <defs>
        <clipPath id={`${id}b`}>
          <path d={shirt.body} />
        </clipPath>
        <clipPath id={`${id}s`}>
          <path d={shirt.sleeve} />
        </clipPath>
        <linearGradient id={`${id}h`} x1="46" x2="154" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          {stops(SHADE_ACROSS)}
        </linearGradient>
        <linearGradient id={`${id}v`} x1="0" x2="0" y1="0" y2="240" gradientUnits="userSpaceOnUse">
          {stops(SHADE_DOWN)}
        </linearGradient>
        <linearGradient id={`${id}l`} x1="10" x2="52" y1="70" y2="88" gradientUnits="userSpaceOnUse">
          {stops(SHADE_SLEEVE)}
        </linearGradient>
        <linearGradient id={`${id}p`} x1="0" x2="0" y1="40" y2="225" gradientUnits="userSpaceOnUse">
          <stop offset={0} stopColor={kit.stripeColor} stopOpacity={0} />
          <stop offset={1} stopColor={kit.stripeColor} stopOpacity={1} />
        </linearGradient>
      </defs>
      <g>{sleeve}</g>
      <g transform={MIRROR}>{sleeve}</g>
      {shirt.neck && (
        <>
          <path d={shirt.neck} fill={kit.shirtColor} />
          <path d={shirt.neck} fillOpacity={0.45} />
        </>
      )}
      <path d={shirt.body} fill={kit.shirtColor} />
      <g clipPath={`url(#${id}b)`}>
        {shirt.pattern && <path d={shirt.pattern} fill={shirt.fades ? `url(#${id}p)` : kit.stripeColor} />}
        {BODY_FOLDS.map((fold) => (
          <path key={fold.d} d={fold.d} fill={fold.light ? '#fff' : '#000'} fillOpacity={fold.strength} />
        ))}
        <path d={HEM} fill="none" stroke="#000" strokeOpacity={0.2} strokeWidth={0.9} />
        {shirt.yoke && <path d={shirt.yoke} fill="none" stroke="#000" strokeOpacity={0.2} strokeWidth={0.9} />}
      </g>
      <path d={shirt.body} fill={`url(#${id}h)`} />
      <path d={shirt.body} fill={`url(#${id}v)`} stroke="#000" strokeOpacity={0.3} />
      <path d={shirt.collar} fill={kit.collarColor} stroke="#000" strokeOpacity={0.3} strokeWidth={0.9} />
      {shirt.crest && <path d={shirt.crest} fill={shirt.numberColor} fillOpacity={0.92} />}
      {shirt.numberOutline &&
        figures.map((figure, index) => (
          <path
            key={`o${index}`}
            d={figure.d}
            transform={figure.transform}
            fill={kit.shirtColor}
            stroke={kit.shirtColor}
            strokeWidth={9 / figure.scale}
            strokeLinejoin="round"
          />
        ))}
      {figures.map((figure, index) => (
        <path key={index} d={figure.d} transform={figure.transform} fill={shirt.numberColor} />
      ))}
    </svg>
  );
};

export default KitShirt;
