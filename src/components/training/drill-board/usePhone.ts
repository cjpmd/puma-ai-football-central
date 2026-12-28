import { type RefObject, useEffect, useState, useSyncExternalStore } from 'react';

/** Upright phones, and phones on their side, which are wide but not tall. */
const PHONE = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)';
const watch = (changed: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

export const usePhone = () => useSyncExternalStore(watch, () => window.matchMedia(PHONE).matches, () => false);

/** The part of the screen the keyboard leaves free, so what is being typed stays in sight. */
export function useFreeScreen(on: boolean) {
  const [free, setFree] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!on || !view) return;
    // Zoomed in with two fingers is not the keyboard.
    const measure = () => setFree(view.scale > 1.01 ? null : { height: view.height, top: view.offsetTop });
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
    };
  }, [on]);
  return on && free ? { height: free.height, top: free.top } : undefined;
}

/** How much room a box has, in pixels. */
export function useSize(box: RefObject<HTMLElement | null>, on: boolean) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!on || !element) return;
    const watcher = new ResizeObserver(() => setSize({ w: element.clientWidth, h: element.clientHeight }));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [box, on]);
  return on ? size : null;
}
