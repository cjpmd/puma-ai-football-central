import { z } from 'zod/v4';
import { milestoneKinds } from './growing';
import { CORNERS, type Corner } from './rules';

/** The development passport: what the website, the phone's operations and the tests share. */

const text = z.string().nullable();
export const feet = ['right', 'left', 'both'] as const;
export type Foot = (typeof feet)[number];
export const footLabel: Record<Foot, string> = { right: 'Right foot', left: 'Left foot', both: 'Both feet' };

export const Passport = z.object({
  name: z.string(),
  teamName: text,
  clubName: text,
  ageGroup: text,
  photoUrl: text,
  about: text,
  foot: z.enum(feet).nullable(),
  likesToPlay: text,
  summary: text,
  summaryBy: text,
  summaryAt: text,
  /** The player or their family, who write the words in it. */
  mayWrite: z.boolean(),
  /** Whoever leads the academy, who writes the closing summary. */
  maySum: z.boolean(),
  played: z.array(z.object({ season: z.number(), team: z.string(), matches: z.number(), minutes: z.number() })),
  positions: z.array(z.object({ season: z.number(), position: z.string(), minutes: z.number() })),
  tests: z.array(z.object({ test: z.string(), unit: text, day: z.string(), value: z.number() })),
  clips: z.array(z.object({ id: z.string(), title: z.string(), url: z.string(), startsAt: z.number().nullable(), goal: z.string() })),
  milestones: z.array(z.object({ kind: z.enum(milestoneKinds), day: z.string(), until: text, detail: text })),
  goals: z.array(z.object({ title: z.string(), corner: z.string(), status: z.string(), since: z.string(), changed: z.string() })),
  reviews: z.array(z.object({ on: z.string(), agreed: text, coach: text })),
  notes: z.array(z.object({ body: z.string(), author: z.string(), at: z.string() })),
});
export type Passport = z.infer<typeof Passport>;

/** The parts a family chooses from when they print it. The name and team always show. */
export const passportParts = ['photo', 'about', 'played', 'goals', 'tests', 'steps', 'clips', 'reviews', 'notes', 'summary'] as const;
export type PassportPart = (typeof passportParts)[number];
export const partLabel: Record<PassportPart, string> = {
  photo: 'Photo', about: 'In their own words', played: 'Matches and minutes', goals: 'Development', tests: 'Fitness tests',
  steps: 'Steps towards the first team', clips: 'Video clips', reviews: 'Reviews', notes: 'From the coaches', summary: 'Closing summary',
};
/** The parts with something in them. */
export const partsWith = (passport: Passport): PassportPart[] => {
  const has: Record<PassportPart, unknown> = {
    photo: passport.photoUrl, about: passport.about || passport.foot || passport.likesToPlay, played: passport.played.length, goals: passport.goals.length, tests: passport.tests.length,
    steps: passport.milestones.length, clips: passport.clips.length, reviews: passport.reviews.length, notes: passport.notes.length, summary: passport.summary,
  };
  return passportParts.filter((part) => has[part]);
};
/** Clips start left out: a link can open a recording that other children are in. */
export const startsWith = (passport: Passport): PassportPart[] => partsWith(passport).filter((part) => part !== 'clips');

/** Whether an academy ever put anything in it. Every player has matches, so those don't say. */
export const fromAcademy = (passport: Passport): boolean =>
  passport.goals.length + passport.reviews.length + passport.notes.length + passport.milestones.length > 0 || passport.summary !== null;

export const seasonLabel = (year: number): string => `${year}/${String(year + 1).slice(2)}`;
export interface SeasonPlayed {
  season: number;
  label: string;
  teams: string[];
  matches: number;
  minutes: number;
  /** The positions played most, most first. */
  positions: string[];
}
/** One line for each season, newest first. */
export function bySeason({ played, positions }: Pick<Passport, 'played' | 'positions'>): SeasonPlayed[] {
  return [...new Set(played.map((row) => row.season))].sort((a, b) => b - a).map((season) => {
    const rows = played.filter((row) => row.season === season);
    const total = (key: 'matches' | 'minutes') => rows.reduce((sum, row) => sum + row[key], 0);
    return {
      season, label: seasonLabel(season), teams: rows.map((row) => row.team), matches: total('matches'), minutes: total('minutes'),
      positions: positions.filter((row) => row.season === season).sort((a, b) => b.minutes - a.minutes).slice(0, 3).map((row) => row.position),
    };
  });
}

/** Goals worked on and achieved in each area that has any. */
export const byCorner = (goals: Passport['goals']): { corner: Corner; worked: number; achieved: number }[] =>
  CORNERS.map((corner) => {
    const here = goals.filter((goal) => goal.corner === corner);
    return { corner, worked: here.length, achieved: here.filter((goal) => goal.status === 'achieved').length };
  }).filter((row) => row.worked > 0);

export interface TestLine {
  test: string;
  unit: string;
  points: { day: string; value: number }[];
}
export const byTest = (tests: Passport['tests']): TestLine[] =>
  [...new Set(tests.map((row) => row.test))].map((test) => {
    const rows = tests.filter((row) => row.test === test).sort((a, b) => a.day.localeCompare(b.day));
    return { test, unit: rows.at(-1)!.unit ?? '', points: rows.map(({ day, value }) => ({ day, value })) };
  });

/** Where a test's points sit in a box: across by date, up by value. */
export function plot(points: TestLine['points'], width: number, height: number, edge: number): { x: number; y: number }[] {
  const days = points.map((point) => Date.parse(point.day)), values = points.map((point) => point.value);
  const firstDay = Math.min(...days), lastDay = Math.max(...days), low = Math.min(...values), high = Math.max(...values);
  const along = (value: number, from: number, to: number) => (to === from ? 0.5 : (value - from) / (to - from));
  return points.map((_, at) => ({ x: edge + along(days[at]!, firstDay, lastDay) * (width - edge * 2), y: height - edge - along(values[at]!, low, high) * (height - edge * 2) }));
}
