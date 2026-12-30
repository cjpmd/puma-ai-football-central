import { useFocusEffect } from "expo-router";
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, PanResponder, Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Circle, G, Path, Polygon, Polyline, Text as Letter } from "react-native-svg";

import DrillFilm, { type Cue } from "@/components/DrillFilm";
import { Button } from "@/components/ui/Button";
import { type BoardItem, canMove, type DrillBoard, pathsOf, playerCount, playingTime, type Spots, spotsAfter, spotsAt } from "@/lib/drill-board";
import { type Camera, cameraFor, dotMarks, drawingOrder, itemMarks, type Look, type Mark, mineMarks, nameMarks, ON_END, pathMarks, pitchMarks, WALK } from "@/lib/drill-scene";
import type { View as View3D } from "@/lib/drill-3d";
import { type DrillTalk, linesFor } from "@/lib/drill-voice";
import { sayerFor } from "@/lib/speech";
import { useThemeColors } from "@/lib/theme";
import { useNarration } from "@/lib/use-narration";

export const Marks = memo(function Marks({ marks }: { marks: Mark[] }) {
  return marks.map((mark, index) => {
    const paint = {
      fill: mark.fill ?? "none",
      ...(mark.fillOpacity === undefined ? {} : { fillOpacity: mark.fillOpacity }),
      ...(mark.stroke ? { stroke: mark.stroke } : {}),
      ...(mark.strokeOpacity === undefined ? {} : { strokeOpacity: mark.strokeOpacity }),
      ...(mark.strokeWidth === undefined ? {} : { strokeWidth: mark.strokeWidth }),
      ...(mark.dash ? { strokeDasharray: mark.dash } : {}),
      ...(mark.round ? ({ strokeLinecap: "round", strokeLinejoin: "round" } as const) : {}),
    };
    switch (mark.mark) {
      case "shape":
        return <Polygon key={index} points={mark.points} {...paint} />;
      case "stroke":
        return <Polyline key={index} points={mark.points} {...paint} />;
      case "circle":
        return <Circle key={index} cx={mark.x} cy={mark.y} r={mark.r} {...paint} />;
      case "path":
        return <Path key={index} d={mark.d} {...(mark.transform ? { transform: mark.transform } : {})} {...paint} />;
      case "letter":
        // Middle baselines differ between iOS and Android, so the letter is set down by hand.
        return (
          <Letter key={index} x={mark.x} y={mark.y + mark.size * 0.36} fontSize={mark.size} fontWeight="700" textAnchor="middle" {...paint} fill={mark.fill ?? "#ffffff"}>
            {mark.text}
          </Letter>
        );
      case "group":
        return (
          <G key={index} transform={mark.transform}>
            <Marks marks={mark.marks} />
          </G>
        );
    }
  });
});

/** A player, coach or ball is drawn once, in the middle, and then only slid about: redrawing every shirt sixty times a second would stutter. The middle looks the same from every side, so `drawn` can be a camera that stays put while the other walks round. */
export const Mover = memo(function Mover({ board, camera, drawn = camera, item, x, y }: { board: Look; camera: Camera; drawn?: Camera; item: BoardItem; x: number; y: number }) {
  const { w, h } = board.pitch;
  const marks = useMemo(() => itemMarks(board, drawn, item, { x: w / 2, y: h / 2 }), [board, drawn, item, w, h]);
  const from = drawn.at(w / 2, h / 2);
  const to = camera.at(x, y);
  // In 3D, whoever is nearer is bigger.
  return (
    <G transform={`translate(${to.x.toFixed(2)},${to.y.toFixed(2)}) scale(${(to.scale / from.scale).toFixed(4)}) translate(${(-from.x).toFixed(2)},${(-from.y).toFixed(2)})`}>
      <Marks marks={marks} />
    </G>
  );
});

function Things({ board, camera, drawn, spots }: { board: DrillBoard; camera: Camera; drawn: Camera; spots: Spots }) {
  const still = useMemo(() => {
    const start = spotsAfter(board, 0);
    return drawingOrder(board, start, camera.spin)
      .filter((item) => !canMove(item))
      .flatMap((item) => itemMarks(board, camera, item, start[item.id]!));
  }, [board, camera]);
  return (
    <>
      <Marks marks={still} />
      {drawingOrder(board, spots, camera.spin)
        .filter(canMove)
        .map((item) => {
          const spot = spots[item.id];
          return spot ? <Mover key={item.id} board={board} camera={camera} drawn={drawn} item={item} x={spot.x} y={spot.y} /> : null;
        })}
    </>
  );
}

/** A name is drawn once in the middle, like its shirt, and slid along with it. */
const Name = memo(function Name({ board, camera, drawn, x, y, name }: { board: DrillBoard; camera: Camera; drawn: Camera; x: number; y: number; name: string }) {
  const { w, h } = board.pitch;
  const marks = useMemo(() => nameMarks(board, drawn, { x: w / 2, y: h / 2 }, name), [board, drawn, w, h, name]);
  const from = drawn.at(w / 2, h / 2);
  const to = camera.at(x, y);
  return (
    <G transform={`translate(${to.x.toFixed(2)},${to.y.toFixed(2)}) scale(${(to.scale / from.scale).toFixed(4)}) translate(${(-from.x).toFixed(2)},${(-from.y).toFixed(2)})`}>
      <Marks marks={marks} />
    </G>
  );
});

/** A small picture of a match tactic, two moves in, where its shape shows. A shirt each would be specks, and slow to draw in a list. */
export const TacticStill = memo(function TacticStill({ board, width = 108 }: { board: DrillBoard; width?: number }) {
  const { box, marks } = useMemo(() => {
    const camera = cameraFor(board, 0);
    return { box: camera.box, marks: [...pitchMarks(board, camera), ...dotMarks(board, camera, spotsAfter(board, Math.min(2, board.steps.length)))] };
  }, [board]);
  return (
    <View className="overflow-hidden rounded-control" style={{ width, height: (width * box.h) / box.w }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} pointerEvents="none">
        <Marks marks={marks} />
      </Svg>
    </View>
  );
});

function useDrawing(board: DrillBoard, leaning = false, spin = 0) {
  const drawn = useMemo(() => cameraFor(board, leaning ? 1 : 0), [board, leaning]);
  return useMemo(() => {
    const camera = spin ? cameraFor(board, leaning ? 1 : 0, spin) : drawn;
    const { x, y, w, h } = camera.box;
    return { camera, drawn, viewBox: `${x} ${y} ${w} ${h}`, shape: w / h, pitch: pitchMarks(board, camera) };
  }, [board, leaning, spin, drawn]);
}

/** A small picture of a drill for a list. Decoration to a screen reader: the row beside it says the name. */
export const DrillStill = memo(function DrillStill({ board, width = 76 }: { board: DrillBoard; width?: number }) {
  const { camera, drawn, viewBox, pitch } = useDrawing(board);
  const paths = useMemo(() => (board.steps.length ? pathMarks(board, camera, pathsOf(board, 0)) : []), [board, camera]);
  const spots = useMemo(() => spotsAfter(board, 0), [board]);
  return (
    <View className="overflow-hidden rounded-control" style={{ width, height: width * 0.66, backgroundColor: "#2a7340" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={viewBox} pointerEvents="none">
        <Marks marks={pitch} />
        <Marks marks={paths} />
        <Things board={board} camera={camera} drawn={drawn} spots={spots} />
      </Svg>
    </View>
  );
});

const CUBE = ["M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z", "m3.3 7 8.7 5 8.7-5", "M12 22V12"];

/** The sign for the 3D view, the same as on the website. */
export const Cube = ({ colour }: { colour: string }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24" pointerEvents="none">
    {CUBE.map((d) => (
      <Path key={d} d={d} fill="none" stroke={colour} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    ))}
  </Svg>
);

const SOUND = ["M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z", "M16 9a5 5 0 0 1 0 6", "M19.364 18.364a9 9 0 0 0 0-12.728"];

const ORBIT = ["M20.341 6.484A10 10 0 0 1 10.266 21.85", "M3.659 17.516A10 10 0 0 1 13.74 2.152", "M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6", "M19 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4", "M5 17a2 2 0 1 0 0 4a2 2 0 1 0 0-4"];

/** The web view that draws in 3D: it never scrolls, bounces or takes a finger. */
const FILM = { scrollEnabled: false, bounces: false, style: { flex: 1, backgroundColor: "transparent" } } as const;

/** A sign on a button beside Play. */
function Sign({ label, on, onPress, children }: { label: string; on: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} className={`min-h-[44px] w-[52px] items-center justify-center rounded-control ${on ? "bg-primary" : "bg-primary/15 active:bg-primary/20"}`}>
      {children}
    </Pressable>
  );
}

/**
 * A drill to watch: play it, go to any move, slow it down, or have it read out. In 3D the camera walks round while it plays, and
 * a finger can turn it. `autoPlay` starts it straight away, unless the phone is set to reduce motion; `talk` is what is read out besides the moves.
 * A match tactic (`tactic`) starts flat and on end, so all twenty-two can be seen, with the names and own shirts it is given.
 */
export function DrillPlayer({ board, autoPlay = false, talk, tactic }: { board: DrillBoard; autoPlay?: boolean; talk?: DrillTalk; tactic?: { names: Record<string, string>; mine: readonly string[] } | undefined }) {
  const end = tactic ? ON_END : 0;
  const c = useThemeColors();
  const length = playingTime(board);
  const starts = useMemo(() => board.steps.map((_, index) => board.steps.slice(0, index).reduce((sum, one) => sum + one.seconds, 0)), [board]);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [time, setTime] = useState(0);
  const [running, setRunning] = useState(0);
  const [still, setStill] = useState(true);
  const clock = useRef(0);
  const [jump, setJump] = useState(0);
  const total = useRef(0);
  // While a drill is read out, the picture waits here for the voice.
  const hold = useRef<number | null>(null);

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!live) return;
        setStill(reduced);
        if (autoPlay && !reduced) setPlaying(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [autoPlay]);

  useEffect(() => {
    if (!playing || length <= 0) return;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      // The app comes back from the background with a long gap: carry on from where it was.
      const gone = Math.min(100, last === null ? 0 : now - last) / 1000;
      last = now;
      clock.current += gone * (slow ? 0.5 : 1);
      total.current += gone;
      if (hold.current !== null) clock.current = Math.min(hold.current, clock.current);
      else if (clock.current > length + 0.8) clock.current = 0;
      setTime(Math.min(length, clock.current));
      // The whole pitch is drawn again each time the camera moves, so it moves 30 times a second and the players 60.
      setRunning(Math.floor(total.current * 30) / 30);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, length, slow]);

  /* ---------- the camera ---------- */

  const [leaning, setLeaning] = useState(autoPlay && !tactic);
  const [view, setView] = useState<View3D>("follow");
  // The 3D picture takes a moment to start, and some phones can't draw it: the plain drawing is there until it can, or for good.
  const [film, setFilm] = useState<"coming" | "on" | "never">("coming");
  // Where a finger left it, and how long the drill had been playing when it last set off by itself.
  const [turned, setTurned] = useState(0);
  const [walkedFrom, setWalkedFrom] = useState(0);
  const [walks, setWalks] = useState(true);
  const spin = leaning ? turned + (walks && view === "round" ? (running - walkedFrom) * WALK : 0) : 0;
  const lean = (on: boolean, how = view) => {
    setView(how);
    if (!on && film === "on") setFilm("coming");
    setTurned(0);
    setWalkedFrom(running);
    setWalks(!still);
    setLeaning(on);
  };
  const now = useRef({ leaning, spin });
  now.current = { leaning, spin };
  const [wide, setWide] = useState(320);
  const grip = useRef(0);
  const turning = useMemo(
    () =>
      PanResponder.create({
        // Only sideways, so the page still scrolls under a finger on the pitch.
        onMoveShouldSetPanResponder: (_, { dx, dy }) => now.current.leaning && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          grip.current = now.current.spin;
          setTurned(now.current.spin);
          setWalks(false);
        },
        onPanResponderMove: (_, { dx }) => setTurned(grip.current - (dx / wide) * Math.PI),
      }),
    [wide],
  );
  const filmed = leaning && film === "on";
  // Nothing to work out for the plain drawing while the 3D one is showing.
  const ready = useCallback(async () => setFilm("on"), []);
  const fails = useCallback(async () => setFilm("never"), []);
  const { camera, drawn, viewBox, pitch } = useDrawing(board, leaning, filmed ? 0 : spin + end);
  // The picture keeps its shape in 3D, so the buttons don't move under a finger.
  const shape = useMemo(() => {
    const { w, h } = cameraFor(board, 0, end).box;
    if (end) return w / h;
    // Never long and low: everyone would be tiny.
    return Math.min(0.95, Math.max(0.8, w / h));
  }, [board, end]);

  /* ---------- the voice ---------- */

  const seek = (to: number) => {
    clock.current = to;
    setTime(to);
    setJump((was) => was + 1);
  };
  const lines = useMemo(() => linesFor(board, talk), [board, talk]);
  const say = useMemo(() => sayerFor(lines), [lines]);
  const { line, said, start, stop, next } = useNarration(
    lines,
    say,
    ({ move }) => {
      const from = starts[move];
      if (from !== undefined) {
        // A move plays as it is described, and waits at its end for the voice.
        hold.current = starts[move + 1] ?? length;
        seek(from);
      } else if (still) {
        hold.current = move < 0 ? 0 : length;
        seek(hold.current);
      } else {
        // The set-up and the coaching points aren't about one move, so the whole drill keeps going round.
        hold.current = null;
      }
      setPlaying(true);
    },
    () => {
      hold.current = null;
      setPlaying(!still);
    },
  );
  const reading = line !== null;
  // On to the next line once this one has been said and its move has played.
  useEffect(() => {
    if (reading && said && (hold.current === null || time >= hold.current - 0.01)) next();
  }, [reading, said, time, next]);
  const quiet = () => {
    hold.current = null;
    stop();
  };
  const read = () => {
    if (reading) {
      quiet();
      setPlaying(!still);
      return;
    }
    if (!leaning && !still && !tactic) lean(true);
    start();
  };
  // Not while another screen covers this one.
  const hush = useRef(quiet);
  hush.current = quiet;
  useFocusEffect(useCallback(() => () => hush.current(), []));

  const { spots, step } = length > 0 ? spotsAt(board, time) : { spots: spotsAfter(board, 0), step: 0 };
  const showing = line && board.steps[line.move] ? line.move : step;
  const paths = useMemo(() => (length <= 0 ? [] : pathMarks(board, camera, pathsOf(board, showing))), [length, board, camera, showing]);
  const go = (index: number) => {
    if (reading) quiet();
    setPlaying(false);
    seek(starts[index] ?? 0);
  };
  const view3D = (
    <Sign label="3D view" on={leaning} onPress={() => lean(!leaning)}>
      <Cube colour={leaning ? c.primaryForeground : c.primary} />
    </Sign>
  );
  const round = leaning ? (
    <Sign label="Fly round" on={view === "round"} onPress={() => lean(true, view === "round" ? "follow" : "round")}>
      <Svg width={24} height={24} viewBox="0 0 24 24" pointerEvents="none">
        {ORBIT.map((d) => (
          <Path key={d} d={d} fill="none" stroke={view === "round" ? c.primaryForeground : c.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
    </Sign>
  ) : null;
  // The 3D picture keeps its own clock, and is told only when something changes, or once a move so that the two never drift.
  const cue = useMemo<Cue>(
    () => ({ time: clock.current, playing, rate: slow ? 0.5 : 1, hold: hold.current, length, view, spin, walk: walks && view === "round" ? WALK : 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playing, slow, length, view, turned, walks, step, line, jump],
  );
  return (
    <View className="overflow-hidden rounded-card bg-card">
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${tactic ? "Tactic" : "Drill"} with ${playerCount(board)} players and ${board.steps.length} moves`}
        style={{ aspectRatio: shape, backgroundColor: leaning ? "#14281b" : "#2a7340" }}
        onLayout={(event) => setWide(event.nativeEvent.layout.width || 320)}
        {...turning.panHandlers}
      >
        {filmed ? null : (
          <Svg width="100%" height="100%" viewBox={viewBox} pointerEvents="none">
            <Marks marks={pitch} />
            {(tactic?.mine ?? []).map((id) => (spots[id] ? <Marks key={id} marks={mineMarks(board, camera, spots[id])} /> : null))}
            <Marks marks={paths} />
            <Things board={board} camera={camera} drawn={drawn} spots={spots} />
            {Object.entries(tactic?.names ?? {}).map(([id, name]) => (spots[id] ? <Name key={id} board={board} camera={camera} drawn={drawn} x={spots[id].x} y={spots[id].y} name={name} /> : null))}
          </Svg>
        )}
        {leaning && film !== "never" ? (
          <View pointerEvents="none" className="absolute inset-0" style={{ opacity: filmed ? 1 : 0 }}>
            <DrillFilm board={board} cue={cue} onReady={ready} onFail={fails} dom={FILM} />
          </View>
        ) : null}
      </View>
      {length > 0 ? null : <View className="flex-row justify-end gap-stack p-item">
          {view3D}
          {round}
        </View>}
      {length > 0 ? (
        <View className="gap-stack p-item">
          {/* Two lines are kept free, so the buttons stay put as the words change. */}
          <Text className="min-h-[44px] text-[17px] leading-[22px] text-foreground" accessibilityLiveRegion={playing ? "none" : "polite"}>
            {line ? line.text : (board.steps[step]?.note ?? "")}
          </Text>
          <View className="flex-row gap-stack">
            <Button
              className="flex-1"
              onPress={() => {
                if (reading) quiet();
                setPlaying(!playing);
              }}
            >
              {playing ? "Pause" : "Play"}
            </Button>
            <Button variant="tinted" className="flex-1" accessibilityState={{ selected: slow }} onPress={() => setSlow(!slow)}>
              {slow ? "Normal" : "Slow"}
            </Button>
            {view3D}
            {round}
            <Sign label={reading ? "Stop reading" : "Read it out"} on={reading} onPress={read}>
              <Svg width={24} height={24} viewBox="0 0 24 24" pointerEvents="none">
                {reading ? <Path d="M7 7h10v10H7z" fill={c.primaryForeground} /> : SOUND.map((d) => <Path key={d} d={d} fill="none" stroke={c.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />)}
              </Svg>
            </Sign>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {board.steps.map((one, index) => (
              <Pressable
                key={one.id}
                accessibilityRole="button"
                accessibilityLabel={`Go to move ${index + 1}`}
                accessibilityState={{ selected: index === showing }}
                onPress={() => go(index)}
                className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 ${index === showing ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
              >
                <Text className={index === showing ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{index + 1}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
