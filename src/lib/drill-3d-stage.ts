// Keeps a canvas showing a drill in 3D. The website uses it as it is; the phone app runs it inside a small web view, so both show the same thing.
import * as THREE from "three";

import { createDrill3D, type Moment } from "./drill-3d";
import type { DrillBoard } from "./drill-board";

export type Showing = Pick<Moment, "time" | "view" | "spin" | "waiting">;

/** `show` says what to draw whenever the screen is ready for another picture. `onFail` is told if this device can't. Returns a way to stop. */
export function startStage(on: HTMLCanvasElement, board: DrillBoard, show: () => Showing, onFail: () => void, onReady?: () => void): () => void {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: on, antialias: true });
  } catch {
    onFail();
    return () => {};
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  let drill = createDrill3D(board);
  let gone = false;
  // The numbers are painted once, so paint them again if their lettering turns up late.
  const lettering = '700 62px "Barlow Condensed"';
  if (document.fonts && !document.fonts.check(lettering))
    void document.fonts.load(lettering).then((found) => {
      if (gone || !found.length) return;
      drill.dispose();
      drill = createDrill3D(board);
    });
  // Sharp on a good screen, but never so sharp that it stutters: it gives up detail before it gives up smoothness.
  let sharp = Math.min(2, window.devicePixelRatio || 1);
  let slow = 0;
  let last = 0;
  let request = 0;
  let told = false;
  const draw = (now: number) => {
    request = requestAnimationFrame(draw);
    const width = on.clientWidth;
    const height = on.clientHeight;
    if (!width || !height) return;
    if (last && now - last > 30 && now - last < 250) slow++;
    else slow = Math.max(0, slow - 0.25);
    last = now;
    if (slow > 25 && sharp > 0.9) {
      sharp = Math.max(0.9, sharp * 0.75);
      slow = 0;
    }
    if (on.width !== Math.floor(width * sharp) || on.height !== Math.floor(height * sharp)) {
      renderer.setPixelRatio(sharp);
      renderer.setSize(width, height, false);
    }
    drill.frame({ ...show(), now: now / 1000, width, height });
    renderer.render(drill.scene, drill.camera);
    if (!told) onReady?.();
    told = true;
  };
  request = requestAnimationFrame(draw);
  const lost = () => onFail();
  on.addEventListener("webglcontextlost", lost);
  return () => {
    gone = true;
    cancelAnimationFrame(request);
    on.removeEventListener("webglcontextlost", lost);
    drill.dispose();
    renderer.dispose();
  };
}
