/** Words and sums for the academy practice and progress screens, kept free of the phone so they can be tested. */

interface TestResult {
  test: string;
  unit: string | null;
  day: string;
  value: number;
}
export const kindWords: Record<string, string> = { club: "Club training", match: "Match", home: "At home", school: "School", grassroots: "Another team", other_sport: "Another sport" };
export const familyPlaces = ["home", "school", "grassroots", "other_sport"] as const;
export const skillWords: Record<string, string> = {
  goal: "Setting a small goal", picture: "Picturing it", self_talk: "Helpful self-talk", reset: "Resetting after a mistake", routine: "A routine", focus: "Staying switched on", speak_up: "Speaking up",
};
export const stepWords: Record<string, string> = {
  trained_up: "Trained with an older squad", played_up: "Played for an older squad", dual_registration: "Dual registration", loan: "Loan", first_team_training: "Trained with the first team",
  first_team_squad: "In a first-team squad", debut: "First-team debut", international: "International call-up", contract: "Professional contract",
};

export const lengthWords = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} h` : "", rest || !hours ? `${rest} min` : ""].filter(Boolean).join(" ");
};
/** Football over the seven days up to and including today, as minutes and days. */
export function lastWeek(rows: { day: string; kind: string; minutes: number }[], today: string): { minutes: number; days: number } {
  const first = new Date(`${today}T12:00:00Z`);
  first.setUTCDate(first.getUTCDate() - 6);
  const from = first.toISOString().slice(0, 10);
  const inside = rows.filter((row) => row.day >= from && row.day <= today && row.kind !== "other_sport");
  return { minutes: inside.reduce((sum, row) => sum + row.minutes, 0), days: new Set(inside.map((row) => row.day)).size };
}
/** Each test once, with the newest result and the first one to set it against. */
export function byTest(rows: TestResult[]): { test: string; first: TestResult; last: TestResult }[] {
  const found = new Map<string, TestResult[]>();
  for (const row of rows) found.set(row.test, [...(found.get(row.test) ?? []), row]);
  return [...found].map(([test, all]) => ({ test, first: all[0]!, last: all[all.length - 1]! }));
}
export const timeWords = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
