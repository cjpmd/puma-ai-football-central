import type { ChangeTripInput, GetTripOutput } from "./api.gen";
import { atTime, longDay } from "./format";

export type TripCopy = GetTripOutput;
export type Trip = GetTripOutput["trip"];
export type TripItem = Trip["items"][number];
export type TripPerson = NonNullable<Trip["people"]>[number];
type Act = ChangeTripInput["act"];
export type TripChange = Extract<Act, { kind: "change" }>["change"];
export type TripPlan = Extract<TripChange, { kind: "plan" }>["plan"];
export type TripDetails = NonNullable<Extract<Act, { kind: "reply" }>["reply"]["details"]>;

export type ItemKind = Extract<TripChange, { kind: "item" }>["item"]["kind"];

export const kinds: { value: ItemKind; label: string }[] = [
  { value: "travel", label: "Travel" },
  { value: "match", label: "Match" },
  { value: "training", label: "Training" },
  { value: "meal", label: "Meal" },
  { value: "stay", label: "Hotel" },
  { value: "free", label: "Free time" },
  { value: "other", label: "Other" },
];
export const kindWord = (kind: string): string => kinds.find((entry) => entry.value === kind)?.label ?? "Other";

/** "Tuesday 12 January", never "Today": a trip's days are read next to each other. */
export const dayName = (day: string): string => longDay(atTime(day, null), new Date(0));
export const itemTimes = (item: Pick<TripItem, "startsAt" | "endsAt">): string => `${item.startsAt.slice(0, 5)}${item.endsAt ? ` to ${item.endsAt.slice(0, 5)}` : ""}`;

/** Each day of the trip in order, with what is planned. */
export function tripDays(trip: Pick<Trip, "startsOn" | "endsOn" | "items">): { day: string; items: TripItem[] }[] {
  const days: { day: string; items: TripItem[] }[] = [];
  const at = new Date(`${trip.startsOn}T12:00:00Z`);
  for (let i = 0; i <= 31; i += 1) {
    const day = at.toISOString().slice(0, 10);
    if (day > trip.endsOn) break;
    days.push({ day, items: trip.items.filter((item) => item.day === day) });
    at.setUTCDate(at.getUTCDate() + 1);
  }
  return days;
}

/** What is happening now or comes next, on the clock of the phone reading it. Null once the plan is done. */
export function nextItem(items: TripItem[], now: Date): { item: TripItem; on: boolean } | null {
  for (const item of items) {
    const start = atTime(item.day, item.startsAt);
    const end = item.endsAt ? atTime(item.day, item.endsAt) : start;
    if (now < start) return { item, on: false };
    if (now < end) return { item, on: true };
  }
  return null;
}

export function alertWords(sent: number | null): string {
  if (sent === null) return "The alert didn't go. Tell families another way.";
  if (sent === 0) return "No family has alerts on. Tell them another way.";
  return `Alert sent to ${sent} ${sent === 1 ? "device" : "devices"}`;
}

/** The copies worth keeping on the phone: trips that aren't over yet. */
export function keepCopies<T extends { copy: { trip: { endsOn: string } } }>(copies: Record<string, T>, today: string): Record<string, T> {
  return Object.fromEntries(Object.entries(copies).filter(([, saved]) => saved.copy.trip.endsOn >= today));
}
