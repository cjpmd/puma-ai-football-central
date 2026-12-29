import { memo, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Circle, G, Path, Polygon, Polyline, Text as Letter } from "react-native-svg";

import { Button } from "@/components/ui/Button";
import { type BoardItem, canMove, type DrillBoard, pathsOf, playerCount, playingTime, type Spots, spotsAfter, spotsAt } from "@/lib/drill-board";
import { type Camera, cameraFor, drawingOrder, itemMarks, type Look, type Mark, pathMarks, pitchMarks } from "@/lib/drill-scene";
import { useThemeColors } from "@/lib/theme";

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
          <Letter key={index} x={mark.x} y={mark.y + mark.size * 0.36} fontSize={mark.size} fontWeight="700" textAnchor="middle" fill={mark.fill ?? "#ffffff"}>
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

/** A player, coach or ball is drawn once, in the middle, and then only slid about: redrawing every shirt sixty times a second would stutter. */
export const Mover = memo(function Mover({ board, camera, item, x, y }: { board: Look; camera: Camera; item: BoardItem; x: number; y: number }) {
  const { w, h } = board.pitch;
  const marks = useMemo(() => itemMarks(board, camera, item, { x: w / 2, y: h / 2 }), [board, camera, item, w, h]);
  const from = camera.at(w / 2, h / 2);
  const to = camera.at(x, y);
  // In 3D, whoever is nearer is bigger.
  return (
    <G transform={`translate(${to.x.toFixed(2)},${to.y.toFixed(2)}) scale(${(to.scale / from.scale).toFixed(4)}) translate(${(-from.x).toFixed(2)},${(-from.y).toFixed(2)})`}>
      <Marks marks={marks} />
    </G>
  );
});

function Things({ board, camera, spots }: { board: DrillBoard; camera: Camera; spots: Spots }) {
  const still = useMemo(() => {
    const start = spotsAfter(board, 0);
    return drawingOrder(board, start)
      .filter((item) => !canMove(item))
      .flatMap((item) => itemMarks(board, camera, item, start[item.id]!));
  }, [board, camera]);
  return (
    <>
      <Marks marks={still} />
      {drawingOrder(board, spots)
        .filter(canMove)
        .map((item) => {
          const spot = spots[item.id];
          return spot ? <Mover key={item.id} board={board} camera={camera} item={item} x={spot.x} y={spot.y} /> : null;
        })}
    </>
  );
}

function useDrawing(board: DrillBoard, leaning = false) {
  return useMemo(() => {
    const camera = cameraFor(board, leaning ? 1 : 0);
    const { x, y, w, h } = camera.box;
    return { camera, viewBox: `${x} ${y} ${w} ${h}`, shape: w / h, pitch: pitchMarks(board, camera), paths: board.steps.map((_, index) => pathMarks(board, camera, pathsOf(board, index))) };
  }, [board, leaning]);
}

/** A small picture of a drill for a list. Decoration to a screen reader: the row beside it says the name. */
export const DrillStill = memo(function DrillStill({ board, width = 76 }: { board: DrillBoard; width?: number }) {
  const { camera, viewBox, pitch, paths } = useDrawing(board);
  const spots = useMemo(() => spotsAfter(board, 0), [board]);
  return (
    <View className="overflow-hidden rounded-control" style={{ width, height: width * 0.66, backgroundColor: "#2a7340" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={viewBox} pointerEvents="none">
        <Marks marks={pitch} />
        {paths[0] ? <Marks marks={paths[0]} /> : null}
        <Things board={board} camera={camera} spots={spots} />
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

/** A drill to watch: play it, go to any move, slow it down, or see it in 3D. `autoPlay` starts it straight away, unless the phone is set to reduce motion. */
export function DrillPlayer({ board, autoPlay = false }: { board: DrillBoard; autoPlay?: boolean }) {
  const c = useThemeColors();
  const [leaning, setLeaning] = useState(false);
  const { camera, viewBox, pitch, paths } = useDrawing(board, leaning);
  // The picture keeps its shape in 3D, so the buttons don't move under a finger.
  const shape = useMemo(() => {
    const { w, h } = cameraFor(board, 0).box;
    return w / h;
  }, [board]);
  const length = playingTime(board);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [time, setTime] = useState(0);
  const clock = useRef(0);

  useEffect(() => {
    if (!autoPlay) return;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (live && !reduced) setPlaying(true);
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
      clock.current += (Math.min(100, last === null ? 0 : now - last) / 1000) * (slow ? 0.5 : 1);
      last = now;
      if (clock.current > length + 0.8) clock.current = 0;
      setTime(Math.min(length, clock.current));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, length, slow]);

  const { spots, step } = length > 0 ? spotsAt(board, time) : { spots: spotsAfter(board, 0), step: 0 };
  const go = (index: number) => {
    setPlaying(false);
    clock.current = board.steps.slice(0, index).reduce((sum, one) => sum + one.seconds, 0);
    setTime(clock.current);
  };
  const view = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="3D view"
      accessibilityState={{ selected: leaning }}
      onPress={() => setLeaning(!leaning)}
      className={`min-h-[44px] w-[52px] items-center justify-center rounded-control ${leaning ? "bg-primary" : "bg-primary/15 active:bg-primary/20"}`}
    >
      <Cube colour={leaning ? c.primaryForeground : c.primary} />
    </Pressable>
  );
  return (
    <View className="overflow-hidden rounded-card bg-card">
      <View accessible accessibilityRole="image" accessibilityLabel={`Drill with ${playerCount(board)} players and ${board.steps.length} moves`} style={{ aspectRatio: Math.max(0.8, shape), backgroundColor: leaning ? "#14281b" : "#2a7340" }}>
        <Svg width="100%" height="100%" viewBox={viewBox} pointerEvents="none">
          <Marks marks={pitch} />
          {paths[step] ? <Marks marks={paths[step]} /> : null}
          <Things board={board} camera={camera} spots={spots} />
        </Svg>
      </View>
      {length > 0 ? null : <View className="items-end p-item">{view}</View>}
      {length > 0 ? (
        <View className="gap-stack p-item">
          {/* Two lines are kept free, so the buttons stay put as the words change. */}
          <Text className="min-h-[44px] text-[17px] leading-[22px] text-foreground" accessibilityLiveRegion={playing ? "none" : "polite"}>
            {board.steps[step]?.note ?? ""}
          </Text>
          <View className="flex-row gap-stack">
            <Button className="flex-1" onPress={() => setPlaying(!playing)}>
              {playing ? "Pause" : "Play"}
            </Button>
            <Button variant="tinted" className="flex-1" accessibilityState={{ selected: slow }} onPress={() => setSlow(!slow)}>
              {slow ? "Normal" : "Slow down"}
            </Button>
            {view}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {board.steps.map((one, index) => (
              <Pressable
                key={one.id}
                accessibilityRole="button"
                accessibilityLabel={`Go to move ${index + 1}`}
                accessibilityState={{ selected: index === step }}
                onPress={() => go(index)}
                className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 ${index === step ? "bg-primary" : "bg-secondary active:bg-primary/15"}`}
              >
                <Text className={index === step ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{index + 1}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}
