import { Box, Copy, Minus, Pause, Pencil, Play, Plus, Redo2, RotateCw, Settings2, Trash2, Undo2, X } from 'lucide-react';
import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  addStep,
  type BoardItem,
  canMove,
  clearMove,
  COLOURS,
  distance,
  type DrillBoard,
  equipmentOf,
  GOALS,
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
  teamNames,
  tokenSize,
  type Vec,
} from '@/lib/drill-board';
import { addThing, dragTo, finishLine, gearFor, half, type Held, hintFor, nameOf, nearest, PITCHES, REPEATS, startLine, type Tool } from '@/lib/drill-edit';
import { ON_END, cameraFor } from '@/lib/drill-scene';
import { readableOn } from '@/lib/shirt';
import { Items, LineHandle, Paths, Pitch } from './BoardScene';
import { usePhone, useSize } from './usePhone';
import { usePlayback, useTilt } from './usePlayback';

interface EditorProps {
  board: DrillBoard;
  /** `run` groups small changes, such as typing, into one undo. */
  onChange: (board: DrillBoard, run?: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** On a phone there is one bar above the pitch. What goes before undo and redo in it, and after. */
  before?: ReactNode;
  after?: ReactNode;
}

/** `tap` is where a finger went down, until it has moved far enough to be a drag. */
type Drag = Held & { from: DrillBoard; tap?: Vec | undefined };

function Stepper({ label, value, step = 1, min, max, unit = '', onChange }: { label: string; value: number; step?: number; min: number; max: number; unit?: string; onChange: (value: number) => void }) {
  const set = (to: number) => onChange(Math.min(max, Math.max(min, Math.round(to * 10) / 10)));
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">{label}</span>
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

/** Lines across and down the pitch through whatever a finger is covering, so a coach can see where it will land. */
function Aim({ board, camera, at, size }: { board: DrillBoard; camera: ReturnType<typeof cameraFor>; at: Vec; size: number }) {
  const { w, h } = board.pitch;
  const lines = [[camera.at(0, at.y), camera.at(w, at.y)], [camera.at(at.x, 0), camera.at(at.x, h)]] as const;
  return (
    <g stroke="#fff" strokeOpacity={0.7} strokeWidth={size * 0.04} pointerEvents="none">
      {lines.map(([from, to], index) => <line key={index} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />)}
    </g>
  );
}

/**
 * Draws a drill and sets it moving. There is no timeline: a coach sets the drill up, then adds moves, and in each move
 * drags people to where they finish. A ball dropped on a player is a pass to them, and a player who has it takes it along.
 */
export function DrillBoardEditor({ board: saved, onChange, undo, redo, canUndo, canRedo, before, after }: EditorProps) {
  const [draft, setDraft] = useState<DrillBoard | null>(null);
  const [chosenStage, setStage] = useState(0);
  const [tool, setTool] = useState<Tool | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [leaning, setLeaning] = useState(false);
  const [pick, setPick] = useState<null | (typeof PITCHES)[number]>(null);
  const drag = useRef<Drag | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const phone = usePhone();
  const room = useSize(frame, phone);
  const [sheet, setSheet] = useState<null | 'item' | 'move' | 'pitch'>(null);
  const [touching, setTouching] = useState(false);
  const chips = useRef<HTMLDivElement>(null);

  const board = draft ?? saved;
  const stage = Math.min(chosenStage, board.steps.length);
  const length = playingTime(board);
  const { playing, setPlaying, time, seek } = usePlayback(length);
  const tilt = useTilt(leaning);
  // Whichever way round the pitch comes out bigger.
  const turned = !!room && Math.min(room.w / board.pitch.h, room.h / board.pitch.w) > Math.min(room.w / board.pitch.w, room.h / board.pitch.h) * 1.05;
  const camera = useMemo(() => cameraFor(board, tilt, turned ? ON_END : 0), [board, tilt, turned]);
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
  const start = () => {
    setTool(null);
    setSelected(null);
    setSheet(null);
    seek(0);
    setPlaying(true);
  };
  const go = (to: number) => {
    stop();
    setStage(to);
  };

  // A quick drag is a flick to the browser, which then swallows the next tap to stop the scrolling. React's own listener can't refuse it.
  useEffect(() => {
    const element = svg.current;
    const refuse = (event: TouchEvent) => event.cancelable && event.preventDefault();
    element?.addEventListener('touchmove', refuse, { passive: false });
    return () => element?.removeEventListener('touchmove', refuse);
  }, [phone]);

  // A long drill has more moves than fit across a phone: keep the one on show in sight.
  useEffect(() => {
    const row = chips.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && chip) row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.clientWidth) / 2;
  }, [showing, phone]);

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
        setSheet(null);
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

  const add = (what: Tool, at: Vec) => {
    const made = addThing(saved, what, at);
    if (!made) return;
    onChange(made.board);
    setSelected(made.id);
    if (!REPEATS.includes(what)) setTool(null);
  };

  const closest = (event: { clientX: number; clientY: number }) => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const seen = (at: Vec) => {
      const drawn = camera.at(at.x, at.y);
      return new DOMPoint(drawn.x, drawn.y).matrixTransform(matrix);
    };
    return nearest({ board, spots, paths, stage, selected, seen }, { x: event.clientX, y: event.clientY });
  };

  const down = (event: PointerEvent<SVGElement>, target?: Drag['what'], held?: string) => {
    if (event.button !== 0) return;
    if (playing) return stop();
    // A second finger is not a second drag.
    if (!event.isPrimary) return event.stopPropagation();
    const finger = event.pointerType === 'touch';
    const close = finger && !tool ? closest(event) : null;
    const what = close?.what ?? target;
    const key = close?.key ?? held;
    const at = placeOf(event);
    if (tool && (!what || what === 'item')) {
      event.stopPropagation();
      if (stage > 0) setStage(0);
      const line = tool === 'line' ? startLine(saved, at) : null;
      if (line) {
        drag.current = { what: 'end', id: line.id, from: line.board, grab: { x: 0, y: 0 }, fresh: true };
        svg.current?.setPointerCapture(event.pointerId);
        setSelected(line.id);
        return setDraft(line.board);
      }
      return add(tool, at);
    }
    if (!what || !key) return setSelected(null);
    event.stopPropagation();
    const spot = spots[key]!;
    drag.current = { what, id: key, from: saved, grab: { x: spot.x - at.x, y: spot.y - at.y }, tap: finger ? { x: event.clientX, y: event.clientY } : undefined };
    svg.current?.setPointerCapture(event.pointerId);
    setSelected(key);
  };

  const move = (event: PointerEvent<SVGElement>) => {
    const held = drag.current;
    if (!held || !event.isPrimary) return;
    if (held.tap) {
      if (distance(held.tap, { x: event.clientX, y: event.clientY }) < 6) return;
      held.tap = undefined;
      setTouching(true);
    }
    setDraft(dragTo(held.from, held, stage, placeOf(event)));
  };

  const up = () => {
    const held = drag.current;
    if (held && draft) {
      onChange(held.fresh ? finishLine(draft, held.id) : draft);
      if (held.fresh) setTool(null);
    }
    drag.current = null;
    setDraft(null);
    setTouching(false);
  };
  const drop = () => {
    drag.current = null;
    setDraft(null);
    setTouching(false);
  };

  const change = (key: string, to: Partial<BoardItem>) => onChange({ ...saved, items: saved.items.map((one) => (one.id === key ? ({ ...one, ...to } as BoardItem) : one)) });
  const remove = (key: string) => {
    onChange(removeItem(saved, key));
    setSelected(null);
    setSheet(null);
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
  const hint = playing ? (board.steps[showing - 1]?.note ?? '') : hintFor({ board, stage, tool, paths, selected });

  const held = item && touching && drag.current?.what === 'item' && item.kind !== 'area' && item.kind !== 'line' ? spots[item.id] : undefined;

  const tools = (
    <>
          {teamNames(board).map((name, team) => {
            const what = `team${team}` as Tool;
            return (
              <button key={name} type="button" aria-pressed={tool === what} onClick={(event) => (event.detail === 0 ? add(what, { x: saved.pitch.w / 2, y: saved.pitch.h / 2 }) : setTool(tool === what ? null : what))} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium text-white ${tool === what ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
                <span className="grid h-6 w-6 place-items-center rounded-full border border-white/50 text-xs font-bold" style={{ background: board.teams[team], color: readableOn(board.teams[team]!) }} aria-hidden="true">{nextNumber(board, team)}</span>
                {name}
              </button>
            );
          })}
          {gearFor(board).map((one) => (
            <button key={one.tool} type="button" aria-pressed={tool === one.tool} onClick={(event) => (event.detail === 0 ? add(one.tool, { x: saved.pitch.w / 2, y: saved.pitch.h / 2 }) : setTool(tool === one.tool ? null : one.tool))} className={`min-h-11 shrink-0 rounded-lg border px-3 text-sm font-medium text-white ${tool === one.tool ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
              {one.name}
            </button>
          ))}
    </>
  );
  const moves = (
    <>
              {['Set-up', ...board.steps.map((_, index) => String(index + 1))].map((name, index) => (
                <button key={index} type="button" aria-label={index ? `Move ${index}` : 'Set-up'} aria-pressed={showing === index} onClick={() => go(index)} className={`min-h-11 min-w-11 shrink-0 rounded-lg border px-3 text-sm font-semibold text-white ${showing === index ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
                  {name}
                </button>
              ))}
              <Button type="button" variant="outline" className="h-11 shrink-0" disabled={board.steps.length >= MAX_STEPS || board.items.length === 0} onClick={addMove}>
                <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                Add move
              </Button>
    </>
  );
  const pitch = (
        <svg
          ref={svg}
          viewBox={`${x} ${y} ${w} ${h}`}
          className={`block w-full select-none ${phone ? 'h-full' : 'max-h-[64vh]'} ${tool ? 'cursor-crosshair' : ''}`}
          // Holding a finger still must not bring up the phone's own menu.
          onContextMenu={(event) => phone && event.preventDefault()}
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
          {touching && held ? <Aim camera={camera} board={board} at={held} size={size} /> : null}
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
                  aria-label={nameOf(one, teamNames(board))}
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
                    <circle cx={at.x} cy={at.y} r={size * (phone ? 0.2 : 0.13)} fill="#fde047" stroke="#111827" strokeWidth={size * 0.035} />
                  </g>
                );
              })
            : null}
        </svg>
  );
  const movePanel = step ? (
          <Panel title={`Move ${stage}`}>
            <label className="block space-y-1.5 text-sm text-muted-foreground">
              <span>What happens</span>
              <Input value={step.note} maxLength={300} placeholder="Pass, then overlap" onChange={(event) => setStep({ note: event.target.value }, `note-${step.id}`)} />
            </label>
            <Stepper label="Lasts" value={step.seconds} step={0.2} min={0.6} max={20} unit=" s" onChange={(seconds) => setStep({ seconds }, `seconds-${step.id}`)} />
            <Button type="button" variant="ghost" className="h-11 w-full justify-start text-destructive" onClick={() => { onChange({ ...saved, steps: saved.steps.filter((one) => one.id !== step.id) }); go(stage - 1); }}>
              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
              Delete this move
            </Button>
          </Panel>
        ) : null;
  const itemPanel = item ? (
          <Panel title={nameOf(item, teamNames(board))}>
            {item.kind === 'player' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {teamNames(board).map((name, team) => <Choice key={name} on={item.team === team} onClick={() => item.team !== team && change(item.id, { team, number: nextNumber(saved, team) })}>{name}</Choice>)}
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
                <p className="text-sm text-muted-foreground">About {Math.round(Math.hypot(item.dx, item.dy))} m long. Drag either end to change it.</p>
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
              <Button type="button" variant="outline" className="h-11 flex-1 text-destructive" onClick={() => remove(item.id)}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Remove
              </Button>
            </div>
          </Panel>
        ) : null;
  const pitchPanels = (
    <>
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
          {board.pitch.tactic ? <p className="text-sm text-muted-foreground">Your team wears its own kit.</p> : null}
          {teamNames(board).map((name, team) => board.pitch.tactic && team % 2 === 0 ? null : (
            <div key={name}>
              <p className="text-sm text-muted-foreground">{name}</p>
              <Swatches label={name} value={board.teams[team]!} onChange={(colour) => onChange({ ...saved, teams: saved.teams.map((one, index) => (index === team ? colour : one)) })} />
            </div>
          ))}
        </Panel>

        {board.pitch.tactic ? null : (
          <Panel title="What to bring">
            <p className="text-sm text-white/85">{kit.length ? kit.join(', ') : 'Counted from the drawing as you add equipment.'}</p>
          </Panel>
        )}
    </>
  );

  if (phone) {
    const open = sheet === 'move' ? movePanel : sheet === 'item' ? itemPanel : sheet === 'pitch' ? pitchPanels : null;
    return (
      <div className="relative flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-1 px-2 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-1">{before}</div>
          <Button type="button" variant="ghost" className="h-11 w-10 shrink-0 p-0" aria-label="Undo" disabled={!canUndo} onClick={() => { stop(); undo(); }}><Undo2 className="h-5 w-5" aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" className="h-11 w-10 shrink-0 p-0" aria-label="Redo" disabled={!canRedo} onClick={() => { stop(); redo(); }}><Redo2 className="h-5 w-5" aria-hidden="true" /></Button>
          {after}
        </div>
        <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        <div ref={frame} className="relative min-h-0 min-w-0 flex-1 bg-[#14281b]">
          {pitch}
        </div>
        <div className="shrink-0 space-y-2 bg-[#120b1f] px-3 py-2 landscape:w-72 landscape:overflow-y-auto">
          <div className="flex min-h-11 items-center gap-2">
            <p className="line-clamp-2 min-w-0 flex-1 text-sm text-white" aria-live={playing ? 'off' : 'polite'}>{(!item && !tool && step?.note) || hint}</p>
            {step && !playing ? (
              <Button type="button" variant="outline" className="h-11 shrink-0 px-3" aria-label={`Edit move ${stage}`} onClick={() => setSheet('move')}>
                <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
            ) : null}
            <Button type="button" variant="ghost" className={`h-11 w-11 shrink-0 p-0 ${leaning ? 'bg-white/20' : ''}`} aria-label="3D view" aria-pressed={leaning} onClick={() => setLeaning(!leaning)}><Box className="h-5 w-5" aria-hidden="true" /></Button>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" className="h-11 w-11 shrink-0 p-0" aria-label={playing ? 'Stop' : 'Play'} disabled={length === 0} onClick={playing ? stop : start}>
              {playing ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
            </Button>
            <div ref={chips} className="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="group" aria-label="Moves">{moves}</div>
          </div>
          {item && !tool ? (
            <div className="flex h-11 items-center gap-2">
              <p className="min-w-0 flex-1 text-sm font-semibold leading-tight text-white">{nameOf(item, teamNames(board))}</p>
              <Button type="button" variant="outline" className="h-11 shrink-0 px-3" onClick={() => setSheet('item')}>
                <Settings2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Change
              </Button>
              <Button type="button" variant="outline" className="h-11 w-11 shrink-0 p-0 text-destructive" aria-label={`Remove ${nameOf(item, teamNames(board))}`} onClick={() => remove(item.id)}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" className="h-11 shrink-0 px-3" onClick={() => setSelected(null)}>Done</Button>
            </div>
          ) : (
            <div className="flex h-11 gap-2 overflow-x-auto landscape:h-auto landscape:flex-wrap" role="toolbar" aria-label="Add to the pitch">
              {tool ? <Button type="button" className="sticky left-0 z-10 h-11 shrink-0 px-4" onClick={() => { setTool(null); setSelected(null); }}>Done</Button> : null}
              {tools}
              <button type="button" onClick={() => { setTool(null); setSheet('pitch'); }} className="min-h-11 shrink-0 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-sm font-medium text-white">Pitch and shirts</button>
            </div>
          )}
        </div>
        </div>
        {open ? (
          <div className="absolute inset-0 z-20 flex flex-col justify-end" role="dialog" aria-label="Options">
            <button type="button" aria-label="Close options" className="min-h-0 flex-1" onClick={() => setSheet(null)} />
            <div className="max-h-[75%] space-y-3 overflow-y-auto overscroll-contain rounded-t-2xl border-t border-white/20 bg-[#1b1329] p-3 landscape:max-h-full">
              <div className="flex justify-end">
                <Button type="button" variant="ghost" className="h-11" onClick={() => setSheet(null)}><X className="mr-2 h-4 w-4" aria-hidden="true" />Close</Button>
              </div>
              {open}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#14281b]">
        <div className="flex gap-2 overflow-x-auto bg-black/40 p-2 lg:flex-wrap" role="toolbar" aria-label="Add to the pitch">{tools}</div>
        {pitch}

        <div className="space-y-3 bg-black/40 p-3">
          <p className="min-h-10 text-sm text-white" aria-live={playing ? 'off' : 'polite'}>{hint}</p>
          <div className="flex items-center gap-2">
            <Button type="button" className="h-11 shrink-0" disabled={length === 0} onClick={playing ? stop : start}>
              {playing ? <Pause className="mr-2 h-4 w-4" aria-hidden="true" /> : <Play className="mr-2 h-4 w-4" aria-hidden="true" />}
              {playing ? 'Stop' : 'Play'}
            </Button>
            <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto" role="group" aria-label="Moves">
              {moves}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" className="h-11 w-11 p-0" aria-label="Undo" disabled={!canUndo} onClick={() => { stop(); undo(); }}><Undo2 className="h-5 w-5" aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" className="h-11 w-11 p-0" aria-label="Redo" disabled={!canRedo} onClick={() => { stop(); redo(); }}><Redo2 className="h-5 w-5" aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" className={`ml-auto h-11 w-11 p-0 ${leaning ? 'bg-white/20' : ''}`} aria-label="3D view" title="3D view" aria-pressed={leaning} onClick={() => setLeaning(!leaning)}>
              <Box className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {movePanel}
        {itemPanel}
        {pitchPanels}
      </div>
    </div>
  );
}
