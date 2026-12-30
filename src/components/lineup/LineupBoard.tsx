import { type ReactNode, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { snapCenterToCursor } from '@dnd-kit/modifiers';
import { PitchBoard, type PitchPlayer } from '@/components/lineup/Pitch';
import { KitShirt } from '@/components/shared/KitShirt';
import type { LineupLook } from '@/lib/line-up-look';
import type { Drop } from '@/lib/selection';
import { cn } from '@/lib/utils';

/** Someone picked up, or a place waiting for someone: a position on the pitch, or a player on the bench. */
export type Held = { slot: number } | { benchPlayer: string };

export interface BenchPlayer {
  id: string;
  /** As `pickedName` gives it. */
  shown: string;
  number: number | null;
  goalkeeper: boolean;
}

interface Carried {
  playerId: string;
}

/** A position or a substitute under the pointer comes before the bench they are drawn on. */
const underPointer: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const exact = hits.filter((hit) => hit.id !== 'bench');
  return exact.length > 0 ? exact : hits;
};

/** Anything inside can be dragged with a mouse at once, or on a touch screen after holding it for a moment. */
export function DragArea({ children, onMove, shirt }: { children: ReactNode; onMove: (playerId: string, to: Drop) => void; shirt: (playerId: string) => ReactNode }) {
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }));
  const [flying, setFlying] = useState<string | null>(null);
  const lifted = ({ active }: DragStartEvent) => setFlying((active.data.current as Carried | undefined)?.playerId ?? null);
  const dropped = ({ active, over }: DragEndEvent) => {
    setFlying(null);
    const carried = active.data.current as Carried | undefined;
    const to = over?.data.current?.['to'] as Drop | undefined;
    if (carried && to) onMove(carried.playerId, to);
  };
  return (
    <DndContext sensors={sensors} collisionDetection={underPointer} modifiers={[snapCenterToCursor]} onDragStart={lifted} onDragEnd={dropped} onDragCancel={() => setFlying(null)} accessibility={{ screenReaderInstructions: { draggable: '' } }}>
      {children}
      {/* On the page itself: inside the dialog, which is moved into place, it would float beside the pointer. */}
      {createPortal(<DragOverlay dropAnimation={null} zIndex={100} style={{ pointerEvents: 'none' }}>{flying ? <div className="flex h-full w-full items-center justify-center drop-shadow-lg">{shirt(flying)}</div> : null}</DragOverlay>, document.body)}
    </DndContext>
  );
}

/** Whatever it holds can be dragged and, with `to`, dropped on. */
export function Movable({ id, playerId, to, children }: { id: string; playerId: string | null; to?: Drop; children: (state: { over: boolean; lifted: boolean }) => ReactNode }) {
  const drag = useDraggable({ id, data: { playerId } satisfies { playerId: string | null }, disabled: playerId === null });
  const drop = useDroppable({ id: `on-${id}`, data: { to }, disabled: !to });
  const lifted = drag.isDragging;
  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.listeners}
      className={cn('w-full select-none', playerId && 'cursor-grab', lifted && 'opacity-30')}
    >
      {children({ over: drop.isOver && !lifted, lifted })}
    </div>
  );
}

interface PickPitchProps {
  look: LineupLook;
  players: PitchPlayer[];
  /** Who stands in each position, in the same order. */
  holders: (string | null)[];
  width: number;
  chosen: Held | null;
  onTap: (held: Held) => void;
}

/** The pitch to pick on: drag a shirt, or press one and then where it goes. */
export function PickPitch({ look, players, holders, width, chosen, onTap }: PickPitchProps) {
  return (
    <PitchBoard look={look} players={players} width={width}>
      {(spot, index, drawn) => (
        <Movable id={`s${index}`} playerId={holders[index] ?? null} to={{ slot: index }}>
          {({ over }) => {
            const on = over || (chosen !== null && 'slot' in chosen && chosen.slot === index);
            return (
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${spot.position}, ${spot.player ? `${spot.player.name}${spot.player.captain ? ', captain' : ''}${spot.player.replaced ? `, on for ${spot.player.replaced}` : ''}` : 'empty'}`}
                onClick={() => onTap({ slot: index })}
                className="flex w-full flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-white"
              >
                {drawn(on)}
              </button>
            );
          }}
        </Movable>
      )}
    </PitchBoard>
  );
}

/** The bench: each substitute in the shirt they will wear. */
export function Bench({ look, bench, chosen, onTap, className }: { look: LineupLook; bench: BenchPlayer[]; chosen: Held | null; onTap: (held: Held) => void; className?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'bench', data: { to: 'bench' satisfies Drop } });
  return (
    <section ref={setNodeRef} aria-label="Bench" className={cn('rounded-xl bg-card px-4 pb-3 pt-2 transition-colors', isOver && 'bg-primary/20', className)}>
      <div className="flex min-h-9 items-center justify-between gap-3">
        <h3 className="font-display text-[17px] font-semibold tracking-wide">BENCH · {bench.length}</h3>
        <p className="text-[13px] text-muted-foreground">Drag to swap</p>
      </div>
      {bench.length === 0 ? <p className="flex min-h-20 items-center text-[15px] text-muted-foreground">Nobody yet. Press a player in the squad, or drag one here.</p> : null}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))]">
        {bench.map((player) => (
          <Movable key={player.id} id={`b${player.id}`} playerId={player.id} to={{ benchPlayer: player.id }}>
            {({ over }) => {
              const on = over || (chosen !== null && 'benchPlayer' in chosen && chosen.benchPlayer === player.id);
              return (
                <button type="button" aria-pressed={on} aria-label={`${player.shown}, on the bench`} onClick={() => onTap({ benchPlayer: player.id })} className="flex h-[88px] w-full flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
                  <KitShirt design={player.goalkeeper ? look.keeperKit : look.kit} width={46} side="back" {...(player.number !== null ? { squadNumber: player.number } : {})} />
                  <span className={cn('max-w-full truncate rounded-md px-1.5 text-xs font-semibold leading-5', on && 'bg-primary text-primary-foreground')}>{player.shown}</span>
                </button>
              );
            }}
          </Movable>
        ))}
      </div>
    </section>
  );
}
