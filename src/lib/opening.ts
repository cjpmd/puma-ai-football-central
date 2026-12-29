/** Away this long, and someone is greeted when they come back; the phone app's `AWAY` is the same. */
export const AWAY = 8 * 60 * 60 * 1000;

/** Whether the site has been left alone long enough. A clock that has gone backwards says nothing, so it stays quiet. */
export const beenAway = (usedAt: number | null, now: number): boolean =>
  usedAt === null || now - usedAt >= AWAY;

/** Greeted on the way in, never by a link to something: an event, a trip, an invitation or a page to print. */
export const isWayIn = (path: string, search: string): boolean =>
  ["/", "/auth", "/dashboard"].includes(path.replace(/(.)\/$/, "$1")) &&
  !new URLSearchParams(search).has("invitation");

const KEY = "origin.opening.usedAt";
export function lastUsed(): number | null {
  try {
    return Number(localStorage.getItem(KEY)) || null;
  } catch {
    // Storage is shut: say "just now", or every page would greet.
    return Date.now();
  }
}
export function used(): void {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Greeted again next time.
  }
}
