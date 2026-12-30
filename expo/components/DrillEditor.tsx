import { SymbolView } from "expo-symbols";
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, type LayoutChangeEvent, PanResponder, Platform, Pressable, ScrollView, type ScrollViewInstance, Text, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";

import { Cube, Marks, Mover } from "@/components/DrillDrawing";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { addStep, type BoardItem, canMove, clearMove, COLOURS, distance, type DrillBoard, equipmentOf, GOALS, MAX_ITEMS, MAX_STEPS, newId, nextNumber, pathsOf, playingTime, put, removeItem, resize, spotsAfter, spotsAt, teamNames, tokenSize, type Vec } from "@/lib/drill-board";
import { addThing, dragTo, finishLine, flatThingAt, gearFor, half, type Held, hintFor, nameOf, nearest, PITCHES, REPEATS, startLine, type Tool } from "@/lib/drill-edit";
import { type Camera, cameraFor, drawingOrder, itemMarks, type Look, ON_END, pathMarks, pitchMarks } from "@/lib/drill-scene";
import { tick } from "@/lib/haptics";
import { readableOn } from "@/lib/shirt";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const COLOUR_NAMES = ["Blue", "Red", "Yellow", "Green", "Orange", "Purple", "Black", "White"];

function Chip({ on = false, label, onPress, disabled = false, children }: { on?: boolean; label?: string; onPress: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...(label ? { accessibilityLabel: label } : {})}
      accessibilityState={{ selected: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-stack rounded-control px-item ${on ? "bg-primary" : "bg-secondary active:bg-primary/15"} ${disabled ? "opacity-40" : ""}`}
    >
      {typeof children === "string" ? <Text className={`text-[15px] font-semibold ${on ? "text-primary-foreground" : "text-foreground"}`}>{children}</Text> : children}
    </Pressable>
  );
}

function Stepper({ label, value, step = 1, min, max, unit = "", onChange }: { label: string; value: number; step?: number; min: number; max: number; unit?: string; onChange: (value: number) => void }) {
  const set = (to: number) => onChange(Math.min(max, Math.max(min, Math.round(to * 10) / 10)));
  return (
    <View className="flex-row items-center justify-between">
      <Text className="text-[17px] text-foreground">{label}</Text>
      <View className="flex-row items-center">
        <Chip label={`Less: ${label}`} disabled={value <= min} onPress={() => set(value - step)}>−</Chip>
        <Text className="min-w-[72px] text-center text-[17px] font-semibold text-foreground" accessibilityLiveRegion="polite">{`${value}${unit}`}</Text>
        <Chip label={`More: ${label}`} disabled={value >= max} onPress={() => set(value + step)}>+</Chip>
      </View>
    </View>
  );
}

function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (colour: string) => void }) {
  return (
    <View className="flex-row justify-between">
      {COLOURS.map((colour, index) => (
        <Pressable key={colour} accessibilityRole="button" accessibilityLabel={`${label}: ${COLOUR_NAMES[index]}`} accessibilityState={{ selected: value === colour }} onPress={() => onChange(colour)} className="h-[44px] flex-1 items-center justify-center">
          <View className={`h-[30px] w-[30px] rounded-full ${value === colour ? "border-[3px] border-foreground" : "border border-muted-foreground"}`} style={{ backgroundColor: colour }} />
        </Pressable>
      ))}
    </View>
  );
}

const Sub = ({ children }: { children: string }) => (
  <Text accessibilityRole="header" className="text-[15px] font-semibold text-foreground">
    {children}
  </Text>
);

/** Something that stays where it is put, drawn again only when it changes. */
const Fixed = memo(function Fixed({ look, camera, item }: { look: Look; camera: Camera; item: BoardItem }) {
  return <Marks marks={useMemo(() => itemMarks(look, camera, item, item), [look, camera, item])} />;
});

interface DrillEditorProps {
  board: DrillBoard;
  /** `run` groups small changes, such as typing, into one undo. */
  onChange: (board: DrillBoard, run?: string) => void;
}

/**
 * Draws a drill and sets it moving, as on the website: set it up, add a move, and drag people to where they finish.
 * What a finger does is worked out in drill-edit.ts, which the website shares.
 */
export function DrillEditor({ board: saved, onChange }: DrillEditorProps) {
  const c = useThemeColors();
  const [draft, setDraft] = useState<DrillBoard | null>(null);
  const [chosenStage, setStage] = useState(0);
  const [tool, setTool] = useState<Tool | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [leaning, setLeaning] = useState(false);
  const [sheet, setSheet] = useState<null | "item" | "move" | "pitch">(null);
  const [pick, setPick] = useState<null | (typeof PITCHES)[number]>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  const [aiming, setAiming] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);

  const board = draft ?? saved;
  const { pitch, teams, kits } = board;
  const look = useMemo<Look>(() => ({ pitch, teams, kits }), [pitch, teams, kits]);
  const stage = Math.min(chosenStage, board.steps.length);
  const length = playingTime(board);
  const turned = room.h > 0 && Math.min(room.w / pitch.h, room.h / pitch.w) > Math.min(room.w / pitch.w, room.h / pitch.h) * 1.05;
  const camera = useMemo(() => cameraFor(look, leaning ? 1 : 0, turned ? ON_END : 0), [look, leaning, turned]);
  const grass = useMemo(() => pitchMarks(look, camera), [look, camera]);
  const moment = playing ? spotsAt(board, time) : null;
  const spots = moment?.spots ?? spotsAfter(board, stage);
  const showing = moment ? moment.step + 1 : stage;
  const paths = pathsOf(board, showing - 1);
  const size = tokenSize(board);
  const item = board.items.find((one) => one.id === selected) ?? null;
  const step = stage > 0 ? board.steps[stage - 1] : undefined;
  const { x, y, w, h } = camera.box;
  // The drawing keeps its shape and sits in the middle, as SVG does by itself.
  const zoom = Math.min(room.w / w, room.h / h) || 1;
  const left = (room.w - w * zoom) / 2;
  const top = (room.h - h * zoom) / 2;
  const seen = (at: Vec): Vec => {
    const drawn = camera.at(at.x, at.y);
    return { x: (drawn.x - x) * zoom + left, y: (drawn.y - y) * zoom + top };
  };
  const placeOf = (finger: Vec): Vec => camera.ground({ x: (finger.x - left) / zoom + x, y: (finger.y - top) / zoom + y });

  useEffect(() => {
    if (!playing || length <= 0) return;
    let frame = 0;
    let clock = 0;
    let last: number | null = null;
    const run = (now: number) => {
      clock += Math.min(100, last === null ? 0 : now - last) / 1000;
      last = now;
      if (clock > length + 0.8) clock = 0;
      setTime(Math.min(length, clock));
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [playing, length]);

  const chips = useRef<ScrollViewInstance>(null);
  // A long drill has more moves than fit across: keep the one on show in sight.
  useEffect(() => {
    chips.current?.scrollTo({ x: Math.max(0, (showing - 2) * 52), animated: true });
  }, [showing]);

  const go = (to: number) => {
    setPlaying(false);
    setStage(to);
  };
  const add = (what: Tool, at: Vec) => {
    const made = addThing(saved, what, at);
    if (!made) return;
    tick();
    onChange(made.board);
    setSelected(made.id);
    if (!REPEATS.includes(what)) setTool(null);
  };

  /* ---------- the finger ---------- */

  const held = useRef<(Held & { from: DrillBoard; down: Vec; moved: boolean }) | null>(null);
  const last = useRef<DrillBoard | null>(null);
  const show = (to: DrillBoard | null) => {
    last.current = to;
    setDraft(to);
  };
  const down = (finger: Vec) => {
    if (playing) return setPlaying(false);
    const at = placeOf(finger);
    if (tool) {
      if (stage > 0) setStage(0);
      const line = tool === "line" ? startLine(saved, at) : null;
      if (!line) return add(tool, at);
      held.current = { what: "end", id: line.id, from: line.board, grab: { x: 0, y: 0 }, fresh: true, down: finger, moved: true };
      setSelected(line.id);
      return show(line.board);
    }
    const close = nearest({ board, spots, paths, stage, selected, seen }, finger);
    const flat = close ? null : flatThingAt(board, at, size * 0.4);
    const key = close?.key ?? flat;
    setSelected(key);
    if (!key) return;
    const spot = spots[key]!;
    held.current = { what: close?.what ?? "item", id: key, from: saved, grab: { x: spot.x - at.x, y: spot.y - at.y }, down: finger, moved: false };
  };
  const move = (dx: number, dy: number) => {
    const has = held.current;
    if (!has) return;
    if (!has.moved) {
      // Until it has gone far enough to be a drag, it is a tap.
      if (Math.hypot(dx, dy) < 6) return;
      has.moved = true;
      setAiming(true);
      tick();
    }
    show(dragTo(has.from, has, stage, placeOf({ x: has.down.x + dx, y: has.down.y + dy })));
  };
  const up = (keep: boolean) => {
    const has = held.current;
    if (has && last.current && keep) {
      onChange(has.fresh ? finishLine(last.current, has.id) : last.current);
      if (has.fresh) setTool(null);
    }
    held.current = null;
    setAiming(false);
    show(null);
  };
  // The responder is made once, and always asks for what these are now.
  const hand = useRef({ down, move, up });
  hand.current = { down, move, up };
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => hand.current.down({ x: event.nativeEvent.locationX, y: event.nativeEvent.locationY }),
        // A second finger is not a second drag.
        onPanResponderMove: (_, gesture) => gesture.numberActiveTouches <= 1 && hand.current.move(gesture.dx, gesture.dy),
        onPanResponderRelease: () => hand.current.up(true),
        onPanResponderTerminate: () => hand.current.up(false),
      }),
    [],
  );

  /* ---------- changing it ---------- */

  const change = (key: string, to: Partial<BoardItem>) => onChange({ ...saved, items: saved.items.map((one) => (one.id === key ? ({ ...one, ...to } as BoardItem) : one)) });
  const remove = (key: string) => {
    onChange(removeItem(saved, key));
    setSelected(null);
    setSheet(null);
  };
  const setMove = (to: Partial<{ seconds: number; note: string }>, run: string) => onChange({ ...saved, steps: saved.steps.map((one, index) => (index === stage - 1 ? { ...one, ...to } : one)) }, run);
  const resizeTo = (one: (typeof PITCHES)[number]) => {
    onChange(resize(saved, one.w, one.h, one.lines));
    setPick(null);
  };
  const copy = (one: BoardItem) => {
    const start = spotsAfter(saved, 0)[one.id]!;
    const made = { ...one, id: newId(), ...(one.kind === "player" ? { number: nextNumber(saved, one.team) } : {}) } as BoardItem;
    onChange(put({ ...saved, items: [...saved.items, made] }, made.id, 0, { x: start.x + half(size), y: start.y + half(size) }));
    go(0);
    setSelected(made.id);
    setSheet(null);
  };

  const hint = playing ? (board.steps[showing - 1]?.note ?? "") : (!item && !tool && step?.note) || hintFor({ board, stage, tool, paths, selected });
  const ring = item && !playing && item.kind !== "area" && item.kind !== "line" ? camera.at(spots[item.id]!.x, spots[item.id]!.y) : null;
  const target = aiming && item && held.current?.what === "item" && item.kind !== "area" && item.kind !== "line" ? spots[item.id]! : null;
  const dots: Vec[] = item && !playing && item.kind === "area" ? [{ x: item.x + item.w, y: item.y + item.h }] : item && !playing && item.kind === "line" ? [item, { x: item.x + item.dx, y: item.y + item.dy }] : [];
  const kit = equipmentOf(board);

  const icon = (name: string, colour: string = c.foreground) => <SymbolView {...symbolProps(name as never)} size={20} tintColor={colour} />;

  return (
    <View className="flex-1">
      <View
        {...responder.panHandlers}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`The pitch, with ${board.items.length} things on it and ${board.steps.length} moves`}
        testID="pitch"
        onLayout={(event: LayoutChangeEvent) => setRoom({ w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height })}
        className="flex-1 overflow-hidden"
        style={[{ backgroundColor: "#14281b" }, Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none" } as object) : null]}
      >
        {room.h > 0 ? (
          <Svg width={room.w} height={room.h} viewBox={`${x} ${y} ${w} ${h}`} pointerEvents="none">
            <Marks marks={grass} />
            {target
              ? [[camera.at(0, target.y), camera.at(pitch.w, target.y)], [camera.at(target.x, 0), camera.at(target.x, pitch.h)]].map(([from, to], index) => (
                  <Line key={index} x1={from!.x} y1={from!.y} x2={to!.x} y2={to!.y} stroke="#ffffff" strokeOpacity={0.7} strokeWidth={size * 0.04} />
                ))
              : null}
            {!playing && stage > 0
              ? paths.map((one) => {
                  const from = spotsAfter(board, stage - 1)[one.item]!;
                  const at = camera.at(from.x, from.y);
                  return <Circle key={one.item} cx={at.x} cy={at.y} r={size * 0.3 * at.scale} fill="#000000" fillOpacity={0.18} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={size * 0.03} />;
                })
              : null}
            <Marks marks={pathMarks(board, camera, paths)} />
            {ring ? <Circle cx={ring.x} cy={ring.y} r={size * (item?.kind === "ball" ? 0.34 : item?.kind === "goal" ? 0.9 : 0.62) * ring.scale} fill="#ffffff" fillOpacity={0.16} stroke="#ffffff" strokeWidth={size * 0.05} /> : null}
            {drawingOrder(board, spots, camera.spin).map((one) => {
              const spot = spots[one.id];
              if (!spot) return null;
              return canMove(one) ? <Mover key={one.id} board={look} camera={camera} item={one} x={spot.x} y={spot.y} /> : <Fixed key={one.id} look={look} camera={camera} item={one} />;
            })}
            {dots.map((dot, index) => {
              const at = camera.at(dot.x, dot.y);
              return <Circle key={index} cx={at.x} cy={at.y} r={size * 0.26} fill="#ffffff" stroke="#111827" strokeWidth={size * 0.05} />;
            })}
            {!playing && stage > 0
              ? paths.map((one) => {
                  const at = camera.at(one.middle.x, one.middle.y);
                  return <Circle key={one.item} cx={at.x} cy={at.y} r={size * 0.2} fill="#fde047" stroke="#111827" strokeWidth={size * 0.035} />;
                })
              : null}
          </Svg>
        ) : null}
      </View>

      <View className="gap-stack bg-background pb-stack pt-stack">
        <View className="min-h-[44px] flex-row items-center gap-stack px-item">
          <Text className="flex-1 text-[15px] leading-[20px] text-foreground" numberOfLines={2} accessibilityLiveRegion={playing ? "none" : "polite"}>
            {hint}
          </Text>
          {step && !playing ? (
            <Chip label={`Edit move ${stage}`} onPress={() => setSheet("move")}>
              {icon("pencil")}
              <Text className="text-[15px] font-semibold text-foreground">Edit</Text>
            </Chip>
          ) : null}
          <Chip label="3D view" on={leaning} onPress={() => setLeaning(!leaning)}>
            <Cube colour={leaning ? c.primaryForeground : c.foreground} />
          </Chip>
        </View>

        <View className="flex-row gap-stack pl-item">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? "Stop" : "Play"}
            accessibilityState={{ disabled: length === 0 }}
            disabled={length === 0}
            onPress={() => {
              setTool(null);
              setSelected(null);
              setTime(0);
              setPlaying(!playing);
            }}
            className={`h-[44px] w-[52px] items-center justify-center rounded-control bg-primary active:bg-primary/90 ${length === 0 ? "opacity-40" : ""}`}
          >
            {icon(playing ? "pause" : "play", c.primaryForeground)}
          </Pressable>
          <ScrollView ref={chips} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 12 }}>
            {["Set-up", ...board.steps.map((_, index) => String(index + 1))].map((name, index) => (
              <Chip key={index} label={index ? `Move ${index}` : "Set-up"} on={showing === index} onPress={() => go(index)}>
                {name}
              </Chip>
            ))}
            <Chip
              disabled={board.steps.length >= MAX_STEPS || board.items.length === 0}
              onPress={() => {
                onChange(addStep(saved, stage));
                setTool(null);
                setSelected(null);
                go(stage + 1);
              }}
            >
              + Add move
            </Chip>
          </ScrollView>
        </View>

        {item && !tool ? (
          <View className="h-[44px] flex-row items-center gap-stack px-item">
            <Text className="flex-1 text-[15px] font-semibold leading-[18px] text-foreground" numberOfLines={2}>
              {nameOf(item, teamNames(board))}
            </Text>
            <Chip onPress={() => setSheet("item")}>Change</Chip>
            <Chip label={`Remove ${nameOf(item, teamNames(board))}`} onPress={() => remove(item.id)}>
              {icon("trash", c.destructive)}
            </Chip>
            <Chip onPress={() => setSelected(null)}>Done</Chip>
          </View>
        ) : (
          <View className="h-[44px] flex-row">
            {tool ? (
              <View className="pl-item">
                <Chip
                  on
                  onPress={() => {
                    setTool(null);
                    setSelected(null);
                  }}
                >
                  Done
                </Chip>
              </View>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
              {teamNames(board).map((name, team) => {
                const what = `team${team}` as Tool;
                const shirt = teams[team]!;
                return (
                  <Chip key={name} label={name} on={tool === what} onPress={() => setTool(tool === what ? null : what)}>
                    <View className="h-[24px] w-[24px] items-center justify-center rounded-full border border-muted-foreground" style={{ backgroundColor: shirt }}>
                      <Text className="text-[12px] font-bold" style={{ color: readableOn(shirt) }}>{nextNumber(board, team)}</Text>
                    </View>
                    <Text className={`text-[15px] font-semibold ${tool === what ? "text-primary-foreground" : "text-foreground"}`}>{name}</Text>
                  </Chip>
                );
              })}
              {gearFor(board).map((one) => (
                <Chip key={one.tool} on={tool === one.tool} onPress={() => setTool(tool === one.tool ? null : one.tool)}>
                  {one.name}
                </Chip>
              ))}
              <Chip onPress={() => setSheet("pitch")}>Pitch and shirts</Chip>
            </ScrollView>
          </View>
        )}
      </View>

      {sheet ? (
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, justifyContent: "flex-end" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close options" className="flex-1" onPress={() => setSheet(null)} />
          <View className="max-h-[78%] rounded-t-card border-t border-border bg-card">
            <View className="flex-row items-center justify-between px-margin pt-stack">
              <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">
                {(sheet === "move" ? `Move ${stage}` : sheet === "item" && item ? nameOf(item, teamNames(board)) : "Pitch and shirts").toUpperCase()}
              </Text>
              <Button variant="ghost" onPress={() => setSheet(null)}>
                Close
              </Button>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingBottom: 28, paddingTop: 4 }}>
              {sheet === "move" && step ? (
                <>
                  <Field label="What happens" value={step.note} maxLength={300} placeholder="Pass, then overlap" onChangeText={(note) => setMove({ note }, `note-${step.id}`)} />
                  <Stepper label="Lasts" value={step.seconds} step={0.2} min={0.6} max={20} unit=" s" onChange={(seconds) => setMove({ seconds }, `seconds-${step.id}`)} />
                  <Button
                    variant="tinted"
                    onPress={() => {
                      onChange({ ...saved, steps: saved.steps.filter((one) => one.id !== step.id) });
                      go(stage - 1);
                      setSheet(null);
                    }}
                  >
                    Delete this move
                  </Button>
                </>
              ) : null}

              {sheet === "item" && item ? (
                <>
                  {item.kind === "player" ? (
                    <>
                      <View className="flex-row flex-wrap gap-stack">
                        {teamNames(board).map((name, team) => (
                          <Chip key={name} on={item.team === team} onPress={() => item.team !== team && change(item.id, { team, number: nextNumber(saved, team) })}>
                            {name}
                          </Chip>
                        ))}
                      </View>
                      <Stepper label="Number" value={item.number} min={1} max={99} onChange={(number) => change(item.id, { number })} />
                    </>
                  ) : null}
                  {item.kind === "goal" ? (
                    <View className="flex-row flex-wrap gap-stack">
                      {(Object.keys(GOALS) as (keyof typeof GOALS)[]).map((one) => (
                        <Chip key={one} on={item.size === one} onPress={() => change(item.id, { size: one })}>
                          {GOALS[one].name}
                        </Chip>
                      ))}
                    </View>
                  ) : null}
                  {item.kind === "goal" || item.kind === "ladder" ? (
                    <Button variant="tinted" onPress={() => change(item.id, { turn: (item.turn + 45) % 360 })}>
                      Turn it round
                    </Button>
                  ) : null}
                  {item.kind === "area" ? (
                    <>
                      <Stepper label="Length" value={item.w} min={1} max={Math.max(1, pitch.w - item.x)} unit=" m" onChange={(wide) => change(item.id, { w: wide })} />
                      <Stepper label="Width" value={item.h} min={1} max={Math.max(1, pitch.h - item.y)} unit=" m" onChange={(high) => change(item.id, { h: high })} />
                      <Chip on={item.cones} onPress={() => change(item.id, { cones: !item.cones })}>
                        Cones on the corners
                      </Chip>
                    </>
                  ) : null}
                  {item.kind === "line" ? (
                    <>
                      <Text className="text-[15px] text-muted-foreground">{`About ${Math.round(distance({ x: 0, y: 0 }, { x: item.dx, y: item.dy }))} m long. Drag either end to change it.`}</Text>
                      <View className="flex-row gap-stack">
                        <Chip on={item.dotted} onPress={() => change(item.id, { dotted: true })}>Dotted</Chip>
                        <Chip on={!item.dotted} onPress={() => change(item.id, { dotted: false })}>Solid</Chip>
                      </View>
                    </>
                  ) : null}
                  {item.kind === "area" || item.kind === "cone" || item.kind === "line" ? <Swatches label="Colour" value={item.colour} onChange={(colour) => change(item.id, { colour })} /> : null}
                  {step?.moves[item.id] && canMove(item) ? (
                    <Button variant="tinted" onPress={() => onChange(clearMove(saved, item.id, stage))}>{`Stay still in move ${stage}`}</Button>
                  ) : null}
                  <View className="flex-row gap-stack">
                    <Button variant="tinted" className="flex-1" disabled={saved.items.length >= MAX_ITEMS} onPress={() => copy(item)}>
                      Copy
                    </Button>
                    <Button variant="tinted" className="flex-1" onPress={() => remove(item.id)}>
                      Remove
                    </Button>
                  </View>
                </>
              ) : null}

              {sheet === "pitch" ? (
                <>
                  <View className="flex-row flex-wrap gap-stack">
                    {PITCHES.map((one) => (
                      <Chip key={one.name} on={pitch.lines === one.lines} onPress={() => (pitch.lines === one.lines ? undefined : saved.items.length ? setPick(one) : resizeTo(one))}>
                        {one.name}
                      </Chip>
                    ))}
                  </View>
                  {pick ? (
                    <View className="gap-stack rounded-control bg-background p-item">
                      <Text className="text-[15px] text-foreground">{`Everything will be spread out to fit ${pick.w} × ${pick.h} m.`}</Text>
                      <View className="flex-row gap-stack">
                        <Button className="flex-1" onPress={() => resizeTo(pick)}>
                          Change it
                        </Button>
                        <Button variant="tinted" className="flex-1" onPress={() => setPick(null)}>
                          Keep it
                        </Button>
                      </View>
                    </View>
                  ) : null}
                  <Stepper label="Length" value={pitch.w} step={pitch.lines === "none" ? 1 : 5} min={6} max={120} unit=" m" onChange={(wide) => onChange(resize(saved, wide, pitch.h), "pitch-size")} />
                  <Stepper label="Width" value={pitch.h} step={pitch.lines === "none" ? 1 : 5} min={6} max={90} unit=" m" onChange={(high) => onChange(resize(saved, pitch.w, high), "pitch-size")} />
                  <Chip on={pitch.grid} onPress={() => onChange({ ...saved, pitch: { ...pitch, grid: !pitch.grid } })}>
                    5 m grid
                  </Chip>
                  {pitch.tactic ? <Text className="text-[15px] leading-[20px] text-muted-foreground">Your team wears its own kit.</Text> : null}
                  {teamNames(board).map((name, team) => pitch.tactic && team % 2 === 0 ? null : (
                    <View key={name}>
                      <Sub>{name}</Sub>
                      <Swatches label={name} value={teams[team]!} onChange={(colour) => onChange({ ...saved, teams: teams.map((one, index) => (index === team ? colour : one)) })} />
                    </View>
                  ))}
                  {pitch.tactic ? null : (
                    <>
                      <Sub>What to bring</Sub>
                      <Text className="text-[15px] leading-[20px] text-muted-foreground">{kit.length ? kit.join(", ") : "Counted from the drawing as you add equipment."}</Text>
                    </>
                  )}
                </>
              ) : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      ) : null}
    </View>
  );
}
