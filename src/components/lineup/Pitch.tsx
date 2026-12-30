import { useId, type ReactNode } from 'react';
import { KitShirt } from '@/components/shared/KitShirt';
import type { LineupLook } from '@/lib/line-up-look';
import { layoutPitch, PITCH_HEIGHT, PITCH_WIDTH, type Spot, underName } from '@/lib/pitch';
import { cn } from '@/lib/utils';

// The phone app's pitch (expo/components/Pitch.tsx) drawn for the website: the same picture, colours and places.
const GRASS = ['#14703b', '#187a42'];
const BOARD = '#2c1a4d';

function Grass() {
  const edge = useId().replace(/\W/g, '');
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${PITCH_WIDTH} ${PITCH_HEIGHT}`} className="pointer-events-none absolute inset-0" aria-hidden="true">
      <defs>
        <clipPath id={edge}>
          <path d="M52 36H338L390 170V624H0V170Z" />
        </clipPath>
      </defs>
      <path d="M52 8q0 -6 6 -6H332q6 0 6 6V38H52Z" fill={BOARD} />
      <g clipPath={`url(#${edge})`}>
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={0} y={36 + i * 60} width={PITCH_WIDTH} height={60} fill={GRASS[i % 2]} />
        ))}
      </g>
      <g fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={2}>
        <path d="M6 614V178L60 46H330L384 178V614Z" />
        <path d="M118 46L96 108H294L272 46" />
        <path d="M152 46L143 72H247L238 46" />
        <path d="M150 108Q195 130 240 108" />
        <path d="M6 306H384" />
        <ellipse cx={195} cy={306} rx={66} ry={46} />
        <path d="M82 614L88 512H302L308 614" />
        <path d="M146 512Q195 486 244 512" />
      </g>
      <path d="M162 22H228M162 32H228M172 14V44M184 14V44M196 14V44M208 14V44M219 14V44" stroke="#fff" strokeOpacity={0.3} strokeWidth={1} />
      <path d="M160 44V12H230V44" fill="none" stroke="#fff" strokeWidth={3} />
    </svg>
  );
}

/** The team's name on the board either side of the goal: one line when it is short, two smaller ones when it is not. */
function Boards({ name, scale }: { name: string; scale: number }) {
  const short = name.length <= 14;
  // In capitals, but a year group keeps its small s: "2014s".
  const shown = name.toUpperCase().replace(/(\d)S\b/g, '$1s');
  return (['left', 'right'] as const).map((side) => (
    <div
      key={side}
      aria-hidden="true"
      className="absolute flex items-center justify-center overflow-hidden text-center font-display text-primary"
      style={{ [side]: 56 * scale, top: 2 * scale, width: 100 * scale, height: 34 * scale, fontSize: (short ? 15 : 12) * scale, lineHeight: `${(short ? 20 : 14) * scale}px` }}
    >
      {shown}
    </div>
  ));
}

export interface PitchPlayer {
  key: string;
  x: number;
  y: number;
  /** Short, as it reads under the name: "DL". */
  position: string;
  keeper: boolean;
  /** Null for a position nobody has been picked for. */
  player: { name: string; number: number | null; captain: boolean; /** Who they have just come on for. */ replaced?: string | null } | null;
}

/** One position as it stands on the grass: the shirt, the captain's mark, the name and the position. */
export function PitchSpot({ spot, at, shirt, scale, look, on = false }: { spot: PitchPlayer; at: Spot; shirt: number; scale: number; look: LineupLook; on?: boolean }) {
  return (
    <>
      <span className={cn('relative block', !spot.player && 'opacity-35')} style={{ width: shirt * scale }}>
        <KitShirt design={spot.keeper ? look.keeperKit : look.kit} width={shirt * scale} side="back" {...(spot.player?.number != null ? { squadNumber: spot.player.number } : {})} />
        {spot.player?.captain ? <span className="absolute -left-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-background text-xs font-bold text-white">C</span> : null}
      </span>
      <span className={cn('block max-w-full rounded-md text-center', on ? 'bg-primary px-1.5 text-primary-foreground' : 'text-white')}>
        <span className="block truncate font-bold" style={{ fontSize: Math.max(12, 13 * scale), lineHeight: `${Math.max(15, 17 * scale)}px` }}>
          {spot.player ? spot.player.name : spot.position}
        </span>
        {spot.player ? (
          <span className="block truncate font-medium" style={{ fontSize: Math.max(11, 11 * scale), lineHeight: `${Math.max(12, 13 * scale)}px` }}>
            {underName(spot.position, spot.player.replaced, at.caption)}
          </span>
        ) : null}
      </span>
    </>
  );
}

interface PitchBoardProps {
  look: LineupLook;
  players: PitchPlayer[];
  width: number;
  /** Puts each position in whatever holds it: a button to pick with, a menu on match day. As drawn when left out. */
  children?: (spot: PitchPlayer, index: number, drawn: (on?: boolean) => ReactNode) => ReactNode;
}

/** A team on the pitch from behind its own goal, in its own shirts, the team's name on the boards at the far end. */
export function PitchBoard({ look, players, width, children }: PitchBoardProps) {
  const scale = width / PITCH_WIDTH;
  const { width: shirt, spots } = layoutPitch(players, look.gameFormat);
  return (
    <div className="relative shrink-0" style={{ width, height: PITCH_HEIGHT * scale }}>
      <Grass />
      <Boards name={look.teamName} scale={scale} />
      {players.map((spot, index) => {
        const at = spots[index]!;
        const wide = Math.max(shirt, at.caption);
        const drawn = (on = false) => <PitchSpot spot={spot} at={at} shirt={shirt} scale={scale} look={look} on={on} />;
        return (
          <div key={spot.key} className="absolute flex flex-col items-center" style={{ left: (at.x - wide / 2) * scale, top: at.top * scale, width: wide * scale }}>
            {children ? children(spot, index, drawn) : drawn()}
          </div>
        );
      })}
    </div>
  );
}
