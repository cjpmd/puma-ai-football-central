/// <reference lib="dom" />
"use dom";
import { useEffect, useRef, useState } from "react";

import type { View } from "@/lib/drill-3d";
import { LETTERING } from "@/lib/drill-3d-lettering";
import { type Showing, startStage } from "@/lib/drill-3d-stage";
import type { DrillBoard } from "@/lib/drill-board";

/** Where the drill has got to, sent only when something changes. Between times this keeps the same clock as the player. */
export interface Cue {
  time: number;
  playing: boolean;
  rate: number;
  /** While a drill is read out, the picture waits here for the voice. */
  hold: number | null;
  length: number;
  view: View;
  spin: number;
  /** How fast the camera walks round, in radians a second. */
  walk: number;
}

/** The 3D picture, in a web view of its own because that is where three.js can draw. It takes no touches: the player around it does. */
export default function DrillFilm({ board, cue, onReady, onFail }: { board: DrillBoard; cue: Cue; onReady: () => Promise<void>; onFail: () => Promise<void>; dom?: import("expo/dom").DOMProps }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ ...cue, last: 0 });
  const [lettered, setLettered] = useState(false);
  useEffect(() => {
    const face = new FontFace("Barlow Condensed", `url(${LETTERING})`, { weight: "700" });
    face
      .load()
      .then((one) => document.fonts.add(one))
      .catch(() => {})
      .finally(() => setLettered(true));
  }, []);
  useEffect(() => {
    const { time, last } = now.current;
    // A word from the player always takes a moment to arrive: only believe it when it is about something new.
    const near = cue.playing && Math.abs(cue.time - time) < 0.12;
    now.current = { ...cue, time: near ? time : cue.time, last };
  }, [cue]);
  useEffect(() => {
    if (!lettered || !canvas.current) return;
    const show = (): Showing => {
      const here = now.current;
      const at = performance.now();
      const gone = Math.min(100, here.last ? at - here.last : 0) / 1000;
      here.last = at;
      if (here.playing) {
        here.time += gone * here.rate;
        if (here.hold !== null) here.time = Math.min(here.hold, here.time);
        else if (here.time > here.length + 0.8) here.time = 0;
        here.spin += gone * here.walk;
      }
      return { time: Math.min(here.length, here.time), view: here.view, spin: here.spin, waiting: here.hold !== null && here.time >= here.hold - 0.01 };
    };
    return startStage(canvas.current, board, show, () => void onFail(), () => void onReady());
    // The two answers go to the same player for as long as this is on the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, lettered]);
  return (
    <div style={{ position: "absolute", inset: 0, background: "#3f8537", overflow: "hidden" }}>
      <canvas ref={canvas} aria-hidden style={{ display: "block", width: "100%", height: "100%" }} />
    </div>
  );
}
