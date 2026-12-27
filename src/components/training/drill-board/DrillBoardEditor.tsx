import { Box, Copy, Minus, Pause, Play, Plus, Redo2, RotateCw, Trash2, Undo2 } from 'lucide-react';
import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  addStep,
  bendMove,
  bendTo,
  type BoardItem,
  canMove,
  clearMove,
  COLOURS,
  distance,
  type DrillBoard,
  equipmentOf,
  GOALS,
  inside,
  MAX_ITEMS,
  MAX_STEPS,
  newId,
  nextNumber,
  pathsOf,
  playerNear,
  playingTime,
  put,
  removeItem,
  resize,
  spotsAfter,
  spotsAt,
  TEAM_NAMES,
  tokenSize,
  type Vec,
} from '@/lib/drill-board';
import { cameraFor } from '@/lib/drill-scene';
import { readableOn } from '@/lib/shirt';
import { Items, LineHandle, Paths, Pitch } from './BoardScene';
import { usePlayback, useTilt } from './usePlayback';

interface EditorProps {
  board: DrillBoard;
  /** `run` groups small changes, such as typing, into one undo. */
  onChange: (board: DrillBoard, run?: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

type Tool = 'team0' | 'team1' | 'team2' | 'team3' | 'ball' | 'cone' | 'area' | 'line' | 'goal' | 'mannequin' | 'pole' | 'ladder' | 'coach';
const GEAR: { tool: Tool; name: string }[] = [
  { tool: 'ball', name: 'Ball' },
  { tool: 'cone', name: 'Cone' },
  { tool: 'area', name: 'Marked area' },
  { tool: 'line', name: 'Line' },
  { tool: 'goal', name: 'Goal' },
  { tool: 'mannequin', name: 'Mannequin' },
  { tool: 'pole', name: 'Pole' },
  { tool: 'ladder', name: 'Ladder' },
  { tool: 'coach', name: 'Coach' },
];
/** These stay picked up, so eight players take eight taps. */
const REPEATS: Tool[] = ['team0', 'team1', 'team2', 'cone', 'mannequin', 'pole'];

const PITCHES = [
  { name: 'Area', lines: 'none', w: 30, h: 20 },
  { name: 'Half pitch', lines: 'half', w: 50, h: 64 },
  { name: 'Full pitch', lines: 'full', w: 100, h: 64 },
] as const;

const nameOf = (item: BoardItem) =>
  item.kind === 'player' ? `${TEAM_NAMES[item.team]!.replace(/s$/, '')} number ${item.number}` : item.kind === 'area' ? 'Marked area' : item.kind === 'goal' ? `${GOALS[item.size].name} goal` : item.kind[0]!.toUpperCase() + item.kind.slice(1);

const half = (n: number) => Math.round(n * 2) / 2;

/** `fresh` is a line still being drawn: a tap with no drag gives one down the pitch. */
type Drag = { what: 'item' | 'corner' | 'bend' | 'start' | 'end'; id: string; from: DrillBoard; grab: Vec; fresh?: boolean };

function Stepper({ label, value, step = 1, min, max, unit = '', onChange }: { label: string; value: number; step?: number; min: number; max: number; unit?: string; onChange: (value: number) => void }) {
  const set = (to: number) => onChange(Math.min(max, Math.max(min, Math.round(to * 10) / 10)));
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-white/80">{label}</span>
      <div className="flex items-center">
        <Button type="button" variant="outline" className="h-11 w-11 p-0" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => set(value - step)}><Minus className="h-4 w-4" aria-hidden="true" /></Button>
        <span className="min-w-16 text-center text-sm font-semibold tabular-nums text-white" aria-live="polite">{value}{unit}</span>
        <Button type="button" variant="outline" className="h-11 w-11 p-0" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => set(value + step)}><Plus className="h-4 w-4" aria-hidden="true" /></Button>
      </div>
    </div>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-11 rounded-lg border px-3 text-sm font-medium text-white transition-colors ${on ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
      {children}
    </button>
  );
}

function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (colour: string) => void }) {
  return (
    <div className="grid grid-cols-8" role="group" aria-label={label}>
      {COLOURS.map((colour) => (
        <button key={colour} type="button" aria-label={`${label}: ${COLOUR_NAMES[colour]}`} aria-pressed={value === colour} onClick={() => onChange(colour)} className="grid h-11 place-items-center">
          <span className={`h-6 w-6 rounded-full border ${value === colour ? 'border-white ring-2 ring-white' : 'border-white/40'}`} style={{ background: colour }} />
        </button>
      ))}
    </div>
  );
}
const COLOUR_NAMES: Record<(typeof COLOURS)[number], string> = { '#2563eb': 'blue', '#dc2626': 'red', '#facc15': 'yellow', '#16a34a': 'green', '#f97316': 'orange', '#9333ea': 'purple', '#111827': 'black', '#ffffff': 'white' };

const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.06] p-4">
    <h2 className="font-semibold text-white">{title}</h2>
    {children}
  </section>
);

/**
 * Draws a drill and sets it moving. There is no timeline: a coach sets the drill up, then adds moves, and in each move
 * drags people to where they finish. A ball dropped on a player is a pass to them, and a player who has it takes it along.
 */
export function DrillBoardEditor({ board: saved, onChange, undo, redo, canUndo, canRedo }: EditorProps) {
  const [draft, setDraft] = useState<DrillBoard | null>(null);
  const [chosenStage, setStage] = useState(0);
  const [tool, setTool] = useState<Tool | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [leaning, setLeaning] = useState(false);
  const [pick, setPick] = useState<null | (typeof PITCHES)[number]>(null);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const board = draft ?? saved;
  const stage = Math.min(chosenStage, board.steps.length);
  const length = playingTime(board);
  const { playing, setPlaying, time, seek } = usePlayback(length);
  const tilt = useTilt(leaning);
  const camera = useMemo(() => cameraFor(board, tilt), [board, tilt]);
  const moment = playing ? spotsAt(board, time) : null;
  const spots = moment?.spots ?? spotsAfter(board, stage);
  const showing = moment ? moment.step + 1 : stage;
  const paths = pathsOf(board, showing - 1);
  const size = tokenSize(board);
  const item = board.items.find((one) => one.id === selected) ?? null;
  const step = stage > 0 ? board.steps[stage - 1] : undefined;
  const { x, y, w, h } = camera.box;
  const path = item ? paths.find((one) => one.item === item.id) : undefined;

  const stop = () => {
    setPlaying(false);
    seek(0);
  };
  const go = (to: number) => {
    stop();
    setStage(to);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const at = event.target instanceof Element ? event.target : null;
      if (at?.closest('input, textarea, select')) return;
      // A question or menu on top of the builder has the keys to itself.
      const open = at?.closest('[role="dialog"], [role="alertdialog"]');
      if (open && !open.contains(svg.current)) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (event.key === 'Escape') {
        setTool(null);
        setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const placeOf = (event: { clientX: number; clientY: number }): Vec => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return camera.ground(at);
  };

  /** A dotted line straight through a place, from one side of the pitch to the other. */
  const downThePitch = (spot: Vec & { id: string }): BoardItem => ({ ...spot, kind: 'line', y: 0, dx: 0, dy: saved.pitch.h, colour: '#ffffff', dotted: true });

  const add = (what: Tool, at: Vec) => {
    if (saved.items.length >= MAX_ITEMS) return;
    const spot = { id: newId(), x: half(at.x), y: half(at.y) };
    const team = what.startsWith('team') ? Number(what.slice(4)) : 0;
    let made: BoardItem;
    if (what.startsWith('team')) made = { ...spot, kind: 'player', team, number: nextNumber(saved, team) };
    else if (what === 'cone') made = { ...spot, kind: 'cone', colour: COLOURS[4] };
    else if (what === 'area') {
      const wide = Math.max(2, half(saved.pitch.w * 0.4));
      const high = Math.max(2, half(saved.pitch.h * 0.5));
      made = { ...spot, kind: 'area', x: spot.x - wide / 2, y: spot.y - high / 2, w: wide, h: high, colour: COLOURS[4], cones: true };
    } else if (what === 'goal') made = { ...spot, kind: 'goal', size: saved.pitch.lines === 'none' ? 'small' : 'full', turn: at.x > saved.pitch.w / 2 ? 180 : 0 };
    else if (what === 'ladder') made = { ...spot, kind: 'ladder', turn: 0 };
    else if (what === 'line') made = downThePitch(spot);
    else made = { ...spot, kind: what as 'mannequin' | 'pole' | 'coach' | 'ball' };
    // Putting it down where it was made keeps it inside, and gives a ball to the player under it.
    onChange(put({ ...saved, items: [...saved.items, made] }, made.id, 0, { x: Math.max(0, made.x), y: Math.max(0, made.y) }));
    setSelected(made.id);
    if (!REPEATS.includes(what)) setTool(null);
  };

  const down = (event: PointerEvent<SVGElement>, what?: Drag['what'], key?: string) => {
    if (event.button !== 0) return;
    if (playing) return stop();
    const at = placeOf(event);
    if (tool && (!what || what === 'item')) {
      event.stopPropagation();
      if (stage > 0) setStage(0);
      if (tool === 'line' && saved.items.length < MAX_ITEMS) {
        const from = inside(saved, { x: half(at.x), y: half(at.y) });
        const made: BoardItem = { ...from, id: newId(), kind: 'line', dx: 0, dy: 0, colour: '#ffffff', dotted: true };
        const next = { ...saved, items: [...saved.items, made] };
        drag.current = { what: 'end', id: made.id, from: next, grab: { x: 0, y: 0 }, fresh: true };
        svg.current?.setPointerCapture(event.pointerId);
        setSelected(made.id);
        return setDraft(next);
      }
      return add(tool, at);
    }
    if (!what || !key) return setSelected(null);
    event.stopPropagation();
    const spot = spots[key]!;
    drag.current = { what, id: key, from: saved, grab: { x: spot.x - at.x, y: spot.y - at.y } };
    svg.current?.setPointerCapture(event.pointerId);
    setSelected(key);
  };

  const move = (event: PointerEvent<SVGElement>) => {
    const held = drag.current;
    if (!held) return;
    const at = placeOf(event);
    const { from, id } = held;
    if (held.what === 'item') {
      setDraft(put(from, id, stage, { x: half(at.x + held.grab.x), y: half(at.y + held.grab.y) }));
    } else if (held.what === 'corner') {
      setDraft({
        ...from,
        items: from.items.map((one) => (one.id === id && one.kind === 'area' ? { ...one, w: Math.max(1, Math.min(from.pitch.w - one.x, half(at.x - one.x))), h: Math.max(1, Math.min(from.pitch.h - one.y, half(at.y - one.y))) } : one)),
      });
    } else if (held.what === 'start' || held.what === 'end') {
      const to = inside(from, { x: half(at.x), y: half(at.y) });
      setDraft({
        ...from,
        items: from.items.map((one) => {
          if (one.id !== id || one.kind !== 'line') return one;
          const moved = held.what === 'end' ? { ...one, dx: to.x - one.x, dy: to.y - one.y } : { ...one, ...to, dx: one.x + one.dx - to.x, dy: one.y + one.dy - to.y };
          return !held.fresh && Math.hypot(moved.dx, moved.dy) < 1 ? one : moved;
        }),
      });
    } else {
      setDraft(bendMove(from, id, stage, bendTo(spotsAfter(from, stage - 1)[id]!, spotsAfter(from, stage)[id]!, at)));
    }
  };

  const up = () => {
    const held = drag.current;
    if (held && draft) {
      const short = held.fresh && draft.items.some((one) => one.id === held.id && one.kind === 'line' && Math.hypot(one.dx, one.dy) < 1);
      onChange(short ? { ...draft, items: draft.items.map((one) => (one.id === held.id ? downThePitch({ id: one.id, x: one.x, y: 0 }) : one)) } : draft);
      if (held.fresh) setTool(null);
    }
    drag.current = null;
    setDraft(null);
  };
  const drop = () => {
    drag.current = null;
    setDraft(null);
  };

  const change = (key: string, to: Partial<BoardItem>) => onChange({ ...saved, items: saved.items.map((one) => (one.id === key ? ({ ...one, ...to } as BoardItem) : one)) });
  const remove = (key: string) => {
    onChange(removeItem(saved, key));
    setSelected(null);
  };
  const setStep = (to: Partial<{ seconds: number; note: string }>, run: string) => onChange({ ...saved, steps: saved.steps.map((one, index) => (index === stage - 1 ? { ...one, ...to } : one)) }, run);
  const addMove = () => {
    onChange(addStep(saved, stage));
    setTool(null);
    go(stage + 1);
  };
  const resizeTo = (one: (typeof PITCHES)[number]) => {
    onChange(resize(saved, one.w, one.h, one.lines));
    setPick(null);
  };

  const kit = equipmentOf(board);
  const hint = playing
    ? (board.steps[showing - 1]?.note ?? '')
    : tool
      ? tool === 'line'
        ? 'Press and drag to draw the line. A tap draws one right across.'
        : 'Tap the pitch to put it down.'
      : board.items.length === 0
        ? 'Choose a player or some equipment, then tap the pitch.'
        : stage === 0
          ? board.steps.length === 0
            ? 'Set the drill up, then add a move.'
            : 'The set-up: where everyone starts.'
          : paths.length === 0
            ? 'Drag players to where they finish. Drop the ball on a player to pass to them.'
            : path
              ? `${path.kind === 'pass' ? 'Pass' : path.kind === 'dribble' ? 'Dribble' : 'Run'} of about ${Math.round(distance(spotsAfter(board, stage - 1)[path.item]!, spotsAfter(board, stage)[path.item]!))} m. Drag the yellow dot to curve it.`
              : 'Drag a yellow dot to curve a run or a pass.';

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#14281b]">
        <div className="flex gap-2 overflow-x-auto bg-black/40 p-2 lg:flex-wrap" role="toolbar" aria-label="Add to the pitch">
          {TEAM_NAMES.map((name, team) => {
            const what = `team${team}` as Tool;
            return (
              <button key={name} type="button" aria-pressed={tool === what} onClick={(event) => (event.detail === 0 ? add(what, { x: saved.pitch.w / 2, y: saved.pitch.h / 2 }) : setTool(tool === what ? null : what))} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium text-white ${tool === what ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
                <span className="grid h-6 w-6 place-items-center rounded-full border border-white/50 text-xs font-bold" style={{ background: board.teams[team], color: readableOn(board.teams[team]!) }} aria-hidden="true">{nextNumber(board, team)}</span>
                {name}
              </button>
            );
          })}
          {GEAR.map((one) => (
            <button key={one.tool} type="button" aria-pressed={tool === one.tool} onClick={(event) => (event.detail === 0 ? add(one.tool, { x: saved.pitch.w / 2, y: saved.pitch.h / 2 }) : setTool(tool === one.tool ? null : one.tool))} className={`min-h-11 shrink-0 rounded-lg border px-3 text-sm font-medium text-white ${tool === one.tool ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
              {one.name}
            </button>
          ))}
        </div>

        <svg
          ref={svg}
          viewBox={`${x} ${y} ${w} ${h}`}
          className={`block max-h-[64vh] w-full select-none ${tool ? 'cursor-crosshair' : ''}`}
          style={{ touchAction: 'none' }}
          role="group"
          aria-label="The pitch"
          onPointerDown={(event) => down(event)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={drop}
        >
          <Pitch board={board} camera={camera} />
          {!playing && stage > 0
            ? paths.map((one) => {
                const start = spotsAfter(board, stage - 1)[one.item]!;
                const at = camera.at(start.x, start.y);
                return <circle key={one.item} cx={at.x} cy={at.y} r={size * 0.3 * at.scale} fill="#000" fillOpacity={0.18} stroke="#fff" strokeOpacity={0.55} strokeWidth={size * 0.03} strokeDasharray={`${size * 0.1} ${size * 0.08}`} />;
              })
            : null}
          <Paths board={board} camera={camera} paths={paths} />
          <Items
            board={board}
            camera={camera}
            spots={spots}
            wrap={(one, shape) => {
              const spot = spots[one.id]!;
              const at = camera.at(spot.x, spot.y);
              const chosen = one.id === selected && !playing;
              const target = draft && drag.current?.what === 'item' && item?.kind === 'ball' && one.id === (playerNear(board, spots, spots[item.id]!) ?? '');
              return (
                <g
                  key={one.id}
                  tabIndex={playing ? -1 : 0}
                  role="button"
                  aria-label={nameOf(one)}
                  aria-pressed={chosen}
                  className={`outline-none [&:focus-visible>.ring]:opacity-100 ${tool ? '' : 'cursor-grab'}`}
                  onFocus={(event) => !playing && event.currentTarget.matches(':focus-visible') && setSelected(one.id)}
                  onPointerDown={(event) => down(event, 'item', one.id)}
                  onKeyDown={(event) => {
                    const by = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[event.key];
                    if (by) {
                      event.preventDefault();
                      onChange(put(saved, one.id, stage, { x: spot.x + by[0]!, y: spot.y + by[1]! }), `key-${one.id}-${stage}`);
                    } else if (event.key === 'Delete' || event.key === 'Backspace') {
                      event.preventDefault();
                      remove(one.id);
                    }
                  }}
                >
                  {one.kind !== 'area' && one.kind !== 'line' ? (
                    <>
                      <circle cx={at.x} cy={at.y} r={size * (one.kind === 'ball' ? 0.36 : 0.62) * at.scale} fill="transparent" />
                      <circle className="ring" cx={at.x} cy={at.y} r={size * (one.kind === 'ball' ? 0.34 : one.kind === 'goal' ? 0.9 : 0.62) * at.scale} fill="#fff" fillOpacity={0.16} stroke="#fff" strokeWidth={size * 0.05} opacity={chosen || target ? 1 : 0} />
                    </>
                  ) : null}
                  {one.kind === 'line' ? <LineHandle board={board} camera={camera} item={one} /> : null}
                  {shape}
                </g>
              );
            }}
          />
          {!playing && item?.kind === 'area' ? (
            <circle cx={camera.at(item.x + item.w, item.y + item.h).x} cy={camera.at(item.x + item.w, item.y + item.h).y} r={size * 0.28} fill="#fff" stroke="#111827" strokeWidth={size * 0.05} className="cursor-nwse-resize" onPointerDown={(event) => down(event, 'corner', item.id)}>
              <title>Drag to change the size</title>
            </circle>
          ) : null}
          {!playing && item?.kind === 'line'
            ? ([['start', item.x, item.y], ['end', item.x + item.dx, item.y + item.dy]] as const).map(([what, endX, endY]) => {
                const at = camera.at(endX, endY);
                return (
                  <g key={what} className="cursor-move" onPointerDown={(event) => down(event, what, item.id)}>
                    <circle cx={at.x} cy={at.y} r={size * 0.5} fill="transparent" />
                    <circle cx={at.x} cy={at.y} r={size * 0.22} fill="#fff" stroke="#111827" strokeWidth={size * 0.05} />
                  </g>
                );
              })
            : null}
          {!playing && stage > 0
            ? paths.map((one) => {
                const at = camera.at(one.middle.x, one.middle.y);
                return (
                  <g key={one.item} className="cursor-pointer" onPointerDown={(event) => down(event, 'bend', one.item)}>
                    <circle cx={at.x} cy={at.y} r={size * 0.36} fill="transparent" />
                    <circle cx={at.x} cy={at.y} r={size * 0.13} fill="#fde047" stroke="#111827" strokeWidth={size * 0.035} />
                  </g>
                );
              })
            : null}
        </svg>

        <div className="space-y-3 bg-black/40 p-3">
          <p className="min-h-10 text-sm text-white" aria-live={playing ? 'off' : 'polite'}>{hint}</p>
          <div className="flex items-center gap-2">
            <Button type="button" className="h-11 shrink-0" disabled={length === 0} onClick={() => { setTool(null); setSelected(null); if (playing) stop(); else { seek(0); setPlaying(true); } }}>
              {playing ? <Pause className="mr-2 h-4 w-4" aria-hidden="true" /> : <Play className="mr-2 h-4 w-4" aria-hidden="true" />}
              {playing ? 'Stop' : 'Play'}
            </Button>
            <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="group" aria-label="Moves">
              {['Set-up', ...board.steps.map((_, index) => String(index + 1))].map((name, index) => (
                <button key={index} type="button" aria-label={index ? `Move ${index}` : 'Set-up'} aria-pressed={showing === index} onClick={() => go(index)} className={`min-h-11 min-w-11 shrink-0 rounded-lg border px-3 text-sm font-semibold text-white ${showing === index ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
                  {name}
                </button>
              ))}
              <Button type="button" variant="outline" className="h-11 shrink-0" disabled={board.steps.length >= MAX_STEPS || board.items.length === 0} onClick={addMove}>
                <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                Add move
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" className="h-11 w-11 p-0" aria-label="Undo" disabled={!canUndo} onClick={() => { stop(); undo(); }}><Undo2 className="h-5 w-5" aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" className="h-11 w-11 p-0" aria-label="Redo" disabled={!canRedo} onClick={() => { stop(); redo(); }}><Redo2 className="h-5 w-5" aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" className="ml-auto h-11" aria-pressed={leaning} onClick={() => setLeaning(!leaning)}>
              <Box className="mr-2 h-4 w-4" aria-hidden="true" />
              {leaning ? 'From above' : 'From the touchline'}
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {step ? (
          <Panel title={`Move ${stage}`}>
            <label className="block space-y-1.5 text-sm text-white/80">
              <span>What happens</span>
              <Input value={step.note} maxLength={300} placeholder="Pass, then overlap" onChange={(event) => setStep({ note: event.target.value }, `note-${step.id}`)} />
            </label>
            <Stepper label="Lasts" value={step.seconds} step={0.2} min={0.6} max={20} unit=" s" onChange={(seconds) => setStep({ seconds }, `seconds-${step.id}`)} />
            <Button type="button" variant="ghost" className="h-11 w-full justify-start text-red-300" onClick={() => { onChange({ ...saved, steps: saved.steps.filter((one) => one.id !== step.id) }); go(stage - 1); }}>
              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
              Delete this move
            </Button>
          </Panel>
        ) : null}

        {item ? (
          <Panel title={nameOf(item)}>
            {item.kind === 'player' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {TEAM_NAMES.map((name, team) => <Choice key={name} on={item.team === team} onClick={() => item.team !== team && change(item.id, { team, number: nextNumber(saved, team) })}>{name}</Choice>)}
                </div>
                <Stepper label="Number" value={item.number} min={1} max={99} onChange={(number) => change(item.id, { number })} />
              </>
            ) : null}
            {item.kind === 'goal' ? (
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(GOALS) as (keyof typeof GOALS)[]).map((one) => <Choice key={one} on={item.size === one} onClick={() => change(item.id, { size: one })}>{GOALS[one].name}</Choice>)}
              </div>
            ) : null}
            {item.kind === 'goal' || item.kind === 'ladder' ? (
              <Button type="button" variant="outline" className="h-11 w-full" onClick={() => change(item.id, { turn: (item.turn + 45) % 360 })}>
                <RotateCw className="mr-2 h-4 w-4" aria-hidden="true" />
                Turn
              </Button>
            ) : null}
            {item.kind === 'area' ? (
              <>
                <Stepper label="Length" value={item.w} min={1} max={Math.max(1, saved.pitch.w - item.x)} unit=" m" onChange={(wide) => change(item.id, { w: wide })} />
                <Stepper label="Width" value={item.h} min={1} max={Math.max(1, saved.pitch.h - item.y)} unit=" m" onChange={(high) => change(item.id, { h: high })} />
                <Choice on={item.cones} onClick={() => change(item.id, { cones: !item.cones })}>Cones on the corners</Choice>
              </>
            ) : null}
            {item.kind === 'line' ? (
              <>
                <p className="text-sm text-white/80">About {Math.round(Math.hypot(item.dx, item.dy))} m long. Drag either end to change it.</p>
                <div className="grid grid-cols-2 gap-2">
                  <Choice on={item.dotted} onClick={() => change(item.id, { dotted: true })}>Dotted</Choice>
                  <Choice on={!item.dotted} onClick={() => change(item.id, { dotted: false })}>Solid</Choice>
                </div>
              </>
            ) : null}
            {item.kind === 'area' || item.kind === 'cone' || item.kind === 'line' ? <Swatches label="Colour" value={item.colour} onChange={(colour) => change(item.id, { colour })} /> : null}
            {step?.moves[item.id] && canMove(item) ? (
              <Button type="button" variant="outline" className="h-11 w-full" onClick={() => onChange(clearMove(saved, item.id, stage))}>Stay still in move {stage}</Button>
            ) : null}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-11 flex-1" disabled={saved.items.length >= MAX_ITEMS} onClick={() => {
                const start = spotsAfter(saved, 0)[item.id]!;
                const copy = { ...item, id: newId(), ...(item.kind === 'player' ? { number: nextNumber(saved, item.team) } : {}) } as BoardItem;
                onChange(put({ ...saved, items: [...saved.items, copy] }, copy.id, 0, { x: start.x + half(size), y: start.y + half(size) }));
                go(0);
                setSelected(copy.id);
              }}>
                <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
                Copy
              </Button>
              <Button type="button" variant="outline" className="h-11 flex-1 text-red-300" onClick={() => remove(item.id)}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </Panel>
        ) : null}

        <Panel title="Pitch">
          <div className="grid grid-cols-3 gap-2">
            {PITCHES.map((one) => <Choice key={one.name} on={board.pitch.lines === one.lines} onClick={() => (board.pitch.lines === one.lines ? undefined : saved.items.length ? setPick(one) : resizeTo(one))}>{one.name}</Choice>)}
          </div>
          {pick ? (
            <div className="space-y-2 rounded-lg bg-black/30 p-3 text-sm text-white">
              <p>Everything will be spread out to fit {pick.w} × {pick.h} m.</p>
              <div className="flex gap-2">
                <Button type="button" className="h-11 flex-1" onClick={() => resizeTo(pick)}>Change it</Button>
                <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => setPick(null)}>Keep it</Button>
              </div>
            </div>
          ) : null}
          <Stepper label="Length" value={board.pitch.w} step={board.pitch.lines === 'none' ? 1 : 5} min={6} max={120} unit=" m" onChange={(wide) => onChange(resize(saved, wide, saved.pitch.h), 'pitch-size')} />
          <Stepper label="Width" value={board.pitch.h} step={board.pitch.lines === 'none' ? 1 : 5} min={6} max={90} unit=" m" onChange={(high) => onChange(resize(saved, saved.pitch.w, high), 'pitch-size')} />
          <Choice on={board.pitch.grid} onClick={() => onChange({ ...saved, pitch: { ...saved.pitch, grid: !saved.pitch.grid } })}>5 m grid</Choice>
        </Panel>

        <Panel title="Shirts">
          {TEAM_NAMES.map((name, team) => (
            <div key={name}>
              <p className="text-sm text-white/80">{name}</p>
              <Swatches label={name} value={board.teams[team]!} onChange={(colour) => onChange({ ...saved, teams: saved.teams.map((one, index) => (index === team ? colour : one)) })} />
            </div>
          ))}
        </Panel>

        <Panel title="What to bring">
          <p className="text-sm text-white/85">{kit.length ? kit.join(', ') : 'Counted from the drawing as you add equipment.'}</p>
        </Panel>
      </div>
    </div>
  );
}
