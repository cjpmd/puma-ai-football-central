/** What the development passport's numbers mean, kept free of the phone so it can be tested. The website's are in src/lib/academy/passport.ts. */

export const footWords = { right: "Right foot", left: "Left foot", both: "Both feet" } as const;
export type Foot = keyof typeof footWords;
/** Null for none, and for a word a later version adds. */
export const footOf = (value: string | null): Foot | null => (value !== null && Object.hasOwn(footWords, value) ? (value as Foot) : null);
export const areaWords: Record<string, string> = { technical: "Technical", tactical: "Tactical", physical: "Physical", psychological: "Psychological", social: "Social" };

interface Season {
  season: number;
  label: string;
  teams: string[];
  matches: number;
  minutes: number;
  /** The positions played most, most first. */
  positions: string[];
}
/** One line for each season, newest first. */
export function bySeason({ played, positions }: { played: { season: number; team: string; matches: number; minutes: number }[]; positions: { season: number; position: string; minutes: number }[] }): Season[] {
  return [...new Set(played.map((row) => row.season))]
    .sort((a, b) => b - a)
    .map((season) => {
      const rows = played.filter((row) => row.season === season);
      return {
        season,
        label: `${season}/${String(season + 1).slice(2)}`,
        teams: rows.map((row) => row.team),
        matches: rows.reduce((sum, row) => sum + row.matches, 0),
        minutes: rows.reduce((sum, row) => sum + row.minutes, 0),
        positions: positions
          .filter((row) => row.season === season)
          .sort((a, b) => b.minutes - a.minutes)
          .slice(0, 3)
          .map((row) => row.position),
      };
    });
}

/** Goals worked on and achieved in each area that has any. */
export const byArea = (goals: { corner: string; status: string }[]) =>
  Object.keys(areaWords)
    .map((corner) => {
      const here = goals.filter((goal) => goal.corner === corner);
      return { corner, worked: here.length, achieved: here.filter((goal) => goal.status === "achieved").length };
    })
    .filter((row) => row.worked > 0);

interface Point {
  day: string;
  value: number;
}
export const testLines = (tests: { test: string; unit: string | null; day: string; value: number }[]): { test: string; unit: string; points: Point[] }[] =>
  [...new Set(tests.map((row) => row.test))].map((test) => {
    const rows = tests.filter((row) => row.test === test).sort((a, b) => a.day.localeCompare(b.day));
    return { test, unit: rows[rows.length - 1]!.unit ?? "", points: rows.map(({ day, value }) => ({ day, value })) };
  });
export const lowerIsFaster = (test: string): boolean => /sprint|agility|direction|speed|time/i.test(test);

/** Where a test's points sit in a box: across by date, up by value. */
export function plot(points: Point[], width: number, height: number, edge: number): { x: number; y: number }[] {
  const days = points.map((point) => Date.parse(point.day));
  const values = points.map((point) => point.value);
  const along = (value: number, all: number[]) => {
    const from = Math.min(...all);
    const to = Math.max(...all);
    return to === from ? 0.5 : (value - from) / (to - from);
  };
  return points.map((_, at) => ({ x: edge + along(days[at]!, days) * (width - edge * 2), y: height - edge - along(values[at]!, values) * (height - edge * 2) }));
}
