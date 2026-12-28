const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** The club enters a day and a time on the clock; this is that moment on this phone. */
export function atTime(date: string, time: string | null): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hours, minutes] = (time ?? "00:00").split(":").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, hours ?? 0, minutes ?? 0);
}

interface Timed {
  date: string;
  startTime: string | null;
  endTime: string | null;
}

export function fixtureStart(fixture: Timed): Date {
  return atTime(fixture.date, fixture.startTime);
}

/** When a fixture is over: its end time, else 90 minutes after it starts, else the end of its day. */
export function fixtureEnd(fixture: Timed): Date {
  const start = fixtureStart(fixture);
  if (!fixture.startTime) return atTime(fixture.date, "23:59");
  const end = fixture.endTime ? atTime(fixture.date, fixture.endTime) : null;
  return end && end > start ? end : new Date(start.getTime() + 90 * 60_000);
}

export function weekdayShort(d: Date): string {
  return (DAYS[d.getDay()] ?? "").slice(0, 3).toUpperCase();
}

export function monthShort(d: Date): string {
  return (MONTHS[d.getMonth()] ?? "").slice(0, 3);
}

/** "Today", "Tomorrow", or "Saturday 26 December". */
export function longDay(d: Date, now: Date): string {
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `${DAYS[d.getDay()] ?? ""} ${d.getDate()} ${MONTHS[d.getMonth()] ?? ""}`;
}

/** "in 4 days", "tomorrow", "in 3 hours", "now": how far off a start is, for a glance. */
export function untilText(start: Date, now: Date, timed: boolean): string {
  const days = Math.round((startOfDay(start) - startOfDay(now)) / 86_400_000);
  if (days > 1) return `in ${days} days`;
  if (days === 1) return "tomorrow";
  if (!timed) return "today";
  const ms = start.getTime() - now.getTime();
  if (ms <= 0) return "now";
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return `in ${hours} ${hours === 1 ? "hour" : "hours"}`;
  return `in ${Math.max(1, Math.round(ms / 60_000))} min`;
}

/** How far off a fixture is, or that it is over: "now" only lasts until it ends. */
export function whenText(fixture: Timed, now: Date): string {
  return fixtureEnd(fixture) <= now ? "finished" : untilText(fixtureStart(fixture), now, fixture.startTime !== null);
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
