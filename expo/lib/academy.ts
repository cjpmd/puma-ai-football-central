import { atTime, monthShort } from "./format";

/** "3 Jan" for a stored day or moment, with the year when it isn't this one. */
export function dayWords(stored: string, now: Date = new Date()): string {
  const day = stored.length === 10 ? atTime(stored, null) : new Date(stored);
  return `${day.getDate()} ${monthShort(day)}${day.getFullYear() === now.getFullYear() ? "" : ` ${day.getFullYear()}`}`;
}
/** This phone's day, the way the club's records store it. */
export function storedDay(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

const goalWords: Record<string, string> = { started: "Just started", improving: "Improving", on_track: "On track", achieved: "Achieved" };
export const goalWord = (status: string): string => goalWords[status] ?? "Working on it";

/** What each effort number means to a young player. Index 0 is unused. */
export const effortWords = ["", "Very easy", "Easy", "Comfortable", "Moderate", "Working hard", "Hard", "Very hard", "Really very hard", "Nearly everything", "Everything I had"];

/** Minutes typed for a session, or null when it isn't a length a session could be. */
export function sessionMinutes(text: string): number | null {
  const value = Number(text);
  return text.trim() !== "" && Number.isInteger(value) && value >= 1 && value <= 300 ? value : null;
}
