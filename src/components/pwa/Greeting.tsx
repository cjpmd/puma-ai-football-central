import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { useAuth } from "@/contexts/AuthContext";
import { drawKickOff, FACE, KICK_OFF } from "@/lib/kick-off";
import { beenAway, isWayIn, lastUsed, used } from "@/lib/opening";
import { getFirstName } from "@/utils/nameUtils";

const FADE = 220;
/** The longest the page stays covered while the saved session is read. */
const PATIENCE = 1500;
const here = () => isWayIn(window.location.pathname, window.location.search);

/**
 * Greets someone who signs in, or comes back after a good while away, over the page loading behind; the phone app does the
 * same. Signed-out visitors, and anyone who followed a link to something, go straight there. A press or a key skips it.
 */
export function Greeting() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? null;
  // Covered from the first moment, so the page behind never shows first.
  const [showing, setShowing] = useState<"covered" | "playing" | null>(() =>
    here() && beenAway(lastUsed(), Date.now()) ? "covered" : null,
  );
  const signedOut = useRef(false);

  useLayoutEffect(() => {
    if (loading) return;
    if (!userId) {
      signedOut.current = true;
      return setShowing(null);
    }
    const arrived = signedOut.current && here();
    signedOut.current = false;
    setShowing((now) => (now || arrived ? "playing" : null));
    used();
  }, [userId, loading]);

  useEffect(() => {
    if (showing !== "covered") return;
    const wait = setTimeout(() => setShowing(null), PATIENCE);
    return () => clearTimeout(wait);
  }, [showing]);

  useEffect(() => {
    if (!userId) return;
    const using = setInterval(
      () => document.visibilityState === "visible" && used(),
      60_000,
    );
    const change = () => {
      if (
        document.visibilityState === "visible" &&
        here() &&
        beenAway(lastUsed(), Date.now())
      )
        setShowing("playing");
      used();
    };
    document.addEventListener("visibilitychange", change);
    return () => {
      clearInterval(using);
      document.removeEventListener("visibilitychange", change);
    };
  }, [userId]);

  const done = useCallback(() => setShowing(null), []);
  if (!showing) return null;
  return showing === "playing" ? (
    <KickOff onDone={done} />
  ) : (
    <div aria-hidden className="fixed inset-0 z-[9999] bg-[#0b0614]" />
  );
}

function KickOff({ onDone }: { onDone: () => void }) {
  const { profile } = useAuth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [leaving, setLeaving] = useState(false);
  // Read as each moment is drawn: it can arrive after the watch has started.
  const name = useRef<string | null>(null);
  useEffect(() => {
    name.current =
      profile?.name && !profile.name.includes("@")
        ? getFirstName(profile.name) || null
        : null;
  }, [profile]);

  useEffect(() => {
    const drawing = canvas.current;
    const c = drawing?.getContext("2d");
    if (!drawing || !c) return onDone();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const face = new FontFace(
      "Barlow Condensed Opening",
      'url("/fonts/barlow-condensed-700.woff2")',
      { weight: "700" },
    );
    // Without it the words are in the next narrow face the device has.
    void face.load().then(
      (loaded) => document.fonts.add(loaded),
      () => {},
    );

    let began: number | null = null;
    let frame = 0;
    const draw = (now: number) => {
      began ??= now;
      const at = (now - began) / 1000;
      const { clientWidth: width, clientHeight: height } = drawing;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      if (
        drawing.width !== Math.round(width * sharp) ||
        drawing.height !== Math.round(height * sharp)
      ) {
        drawing.width = Math.round(width * sharp);
        drawing.height = Math.round(height * sharp);
      }
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      // One picture, held long enough to read, where someone has asked for less movement.
      drawKickOff(c, still ? KICK_OFF.still : at, width, height, name.current);
      if (at < (still ? 0.9 : KICK_OFF.length))
        frame = requestAnimationFrame(draw);
      else if (still) setLeaving(true);
      else onDone();
    };
    frame = requestAnimationFrame(draw);
    // Whatever happens to the drawing, nobody is left behind it.
    const stuck = setTimeout(onDone, KICK_OFF.length * 1000 + 1500);
    const skip = () => setLeaving(true);
    window.addEventListener("keydown", skip);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(stuck);
      window.removeEventListener("keydown", skip);
      document.fonts.forEach(
        (font) => font === face && document.fonts.delete(font),
      );
    };
  }, [onDone]);

  useEffect(() => {
    if (!leaving) return;
    const wait = setTimeout(onDone, FADE);
    return () => clearTimeout(wait);
  }, [leaving, onDone]);

  // Decoration to a screen reader: the page behind is already there to be read.
  return (
    <div
      aria-hidden
      data-greeting
      className="fixed inset-0 z-[9999] cursor-pointer transition-opacity"
      style={{
        opacity: leaving ? 0 : 1,
        transitionDuration: `${FADE}ms`,
        fontFamily: FACE,
      }}
      onPointerDown={() => setLeaving(true)}
    >
      <canvas ref={canvas} className="block h-full w-full" />
    </div>
  );
}
