import { z } from 'zod/v4';
import type { GrowthBand } from './growth';
import { addDays } from './rules';

/** Practice, playing time, tests, clips, steps and mind skills: what the website, the phone's operations and the tests share. */

const text = z.string().nullable();
/** What a family can add. Club training comes from the coaches, matches from the match records. */
export const familyKinds = ['home', 'school', 'grassroots', 'other_sport'] as const;
export type FamilyKind = (typeof familyKinds)[number];
export const practiceKinds = ['club', 'match', ...familyKinds] as const;
export type PracticeKind = (typeof practiceKinds)[number];
export const kindLabel: Record<PracticeKind, string> = { club: 'Club training', match: 'Matches', home: 'At home', school: 'School', grassroots: 'Another team', other_sport: 'Another sport' };

export const helpedWords = ['yes', 'a_bit', 'not_yet'] as const;
export type Helped = (typeof helpedWords)[number];
export const helpedLabel: Record<Helped, string> = { yes: 'It helped', a_bit: 'A bit', not_yet: 'Not yet' };
export const mindSkills = ['goal', 'picture', 'self_talk', 'reset', 'routine', 'focus', 'speak_up'] as const;
export type MindSkill = (typeof mindSkills)[number];
/** Starting points for a coach or psychologist to put in their own words. Skills to practise, never a way to treat how someone feels. */
export const mindSkill: Record<MindSkill, { label: string; practice: string }> = {
  goal: { label: 'Setting a small goal', practice: 'Before training, pick one thing you control. Afterwards, tell someone how it went.' },
  picture: { label: 'Picturing it', practice: 'Close your eyes for a minute and see yourself doing it well: what you see, hear and feel.' },
  self_talk: { label: 'Helpful self-talk', practice: "Choose two or three words that help you, such as 'head up'. Say them to yourself before you receive the ball." },
  reset: { label: 'Resetting after a mistake', practice: 'One slow breath, a tap on your sock, then find your next job on the pitch.' },
  routine: { label: 'A routine', practice: 'Do the same three small things before every free kick or kick-off.' },
  focus: { label: 'Staying switched on', practice: "Each time the ball goes out, look over both shoulders and name one thing you've seen." },
  speak_up: { label: 'Speaking up', practice: 'Give a teammate one clear, useful call in every drill.' },
};

export const milestoneKinds = ['trained_up', 'played_up', 'dual_registration', 'loan', 'first_team_training', 'first_team_squad', 'debut', 'international', 'contract'] as const;
export type MilestoneKind = (typeof milestoneKinds)[number];
export const milestoneLabel: Record<MilestoneKind, string> = {
  trained_up: 'Trained with an older squad',
  played_up: 'Played for an older squad',
  dual_registration: 'Dual registration',
  loan: 'Loan',
  first_team_training: 'Trained with the first team',
  first_team_squad: 'In a first-team squad',
  debut: 'First-team debut',
  international: 'International call-up',
  contract: 'Professional contract',
};

export const FamilyGrowing = z.object({
  // Null while the academy hasn't switched it on.
  practice: z.array(z.object({ id: z.string(), day: z.string(), kind: z.enum(practiceKinds), minutes: z.number(), what: text })).nullable(),
  groups: z.array(z.object({ id: z.string(), title: z.string(), day: z.string(), time: text, place: text })),
  exams: z.array(z.object({ id: z.string(), what: z.string(), from: z.string(), to: z.string() })).nullable(),
  workshops: z.array(z.object({ id: z.string(), title: z.string(), day: z.string() })),
  // Clips the coach asked a question about.
  clips: z.array(z.object({ id: z.string(), goalId: z.string(), title: z.string(), url: z.string(), startsAt: z.number().nullable(), question: z.string(), answer: text })),
  tests: z.array(z.object({ test: z.string(), unit: text, day: z.string(), value: z.number() })),
  milestones: z.array(z.object({ id: z.string(), kind: z.enum(milestoneKinds), day: z.string(), until: text, detail: text })),
  mindOn: z.boolean(),
  mind: z.object({ id: z.string(), skill: z.enum(mindSkills), practice: z.string(), setBy: z.string(), tries: z.array(z.object({ day: z.string(), helped: z.enum(helpedWords) })) }).nullable(),
});
export type FamilyGrowing = z.infer<typeof FamilyGrowing>;

export interface TimeRow {
  day: string;
  kind: string;
  minutes: number;
}
export interface Week {
  /** Minutes of football, every kind. */
  football: number;
  otherSport: number;
  /** Days with football on them. */
  days: number;
  /** Minutes somebody else ran: everything but practice at home. */
  organised: number;
  byKind: Partial<Record<PracticeKind, number>>;
  /** Days with any sport at all. */
  active: number;
}
/** The seven days up to and including one day. */
export function weekTo(rows: TimeRow[], last: string): Week {
  const first = addDays(last, -6);
  const inside = rows.filter((row) => row.day >= first && row.day <= last);
  const byKind: Partial<Record<PracticeKind, number>> = {};
  for (const row of inside) byKind[row.kind as PracticeKind] = (byKind[row.kind as PracticeKind] ?? 0) + row.minutes;
  const total = (keep: (row: TimeRow) => boolean) => inside.filter(keep).reduce((sum, row) => sum + row.minutes, 0);
  const isFootball = (row: TimeRow) => row.kind !== 'other_sport';
  return {
    football: total(isFootball),
    otherSport: total((row) => !isFootball(row)),
    days: new Set(inside.filter(isFootball).map((row) => row.day)).size,
    organised: total((row) => row.kind !== 'home'),
    byKind,
    active: new Set(inside.map((row) => row.day)).size,
  };
}
/** Average football minutes a week over the four weeks before this one. */
export const usualFootball = (rows: TimeRow[], today: string): number => Math.round([7, 14, 21, 28].reduce((sum, back) => sum + weekTo(rows, addDays(today, -back)).football, 0) / 4);
/**
 * More hours of organised sport a week than years of age goes with more overuse injuries (Jayanthi and others, American Journal of Sports Medicine, 2015).
 * It is a reason to talk to the family, not a prediction about one child.
 */
export const tooMuch = (week: Week, age: number | null): boolean => age !== null && week.organised / 60 > age;
export const hoursText = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours ? `${hours} h` : '', rest || !hours ? `${rest} min` : ''].filter(Boolean).join(' ');
};

/** Lower is better when the clock is running. */
export const academyTestsList = [
  { name: '10 m sprint', unit: 's', lower: true },
  { name: '30 m sprint', unit: 's', lower: true },
  { name: '505 change of direction', unit: 's', lower: true },
  { name: 'Standing jump', unit: 'cm', lower: false },
  { name: 'Yo-Yo test', unit: 'm', lower: false },
  { name: 'Grip strength', unit: 'kg', lower: false },
] as const;
export const lowerIsBetter = (test: string): boolean => academyTestsList.find((entry) => entry.name === test)?.lower ?? /sprint|agility|direction|speed|time/i.test(test);

export const SMALLEST_GROUP = 5;
export type Place = 'lower' | 'middle' | 'upper';
export const placeLabel: Record<Place, string> = { lower: 'Lower third', middle: 'Middle third', upper: 'Upper third' };
/** Which third of a group a result falls in, or null when the group is too small to mean anything. No rank and no percentile: a squad is not a league table. */
export function placeIn(value: number, group: number[], lower: boolean): Place | null {
  if (group.length < SMALLEST_GROUP) return null;
  const beaten = group.filter((other) => (lower ? other > value : other < value)).length;
  const level = group.filter((other) => other === value).length;
  // The middle of a tie, so equal results land together.
  const share = (beaten + level / 2) / group.length;
  return share < 1 / 3 ? 'lower' : share > 2 / 3 ? 'upper' : 'middle';
}

export interface Tested {
  id: string;
  value: number;
  band: GrowthBand | null;
  age: number | null;
}
/** The same result beside players at the same growth stage, and beside players within half a year of their age. */
export function comparisons(player: Tested, everyone: Tested[], lower: boolean): { stage: Place | null; stageSize: number; age: Place | null; ageSize: number } {
  const stage = player.band === null ? [] : everyone.filter((other) => other.band === player.band);
  const age = player.age === null ? [] : everyone.filter((other) => other.age !== null && Math.abs(other.age - player.age!) <= 0.5);
  return {
    stage: placeIn(player.value, stage.map((other) => other.value), lower),
    stageSize: stage.length,
    age: placeIn(player.value, age.map((other) => other.value), lower),
    ageSize: age.length,
  };
}

export const quarterLabel = ['January to March', 'April to June', 'July to September', 'October to December'] as const;
/** How many of a squad were born in each quarter. */
export const quarterCounts = (quarters: number[]): [number, number, number, number] => [1, 2, 3, 4].map((quarter) => quarters.filter((value) => value === quarter).length) as [number, number, number, number];

export const positions = ['goalkeeper', 'defender', 'midfielder', 'forward'] as const;
export const positionLabel: Record<(typeof positions)[number], string> = { goalkeeper: 'Goalkeeper', defender: 'Defender', midfielder: 'Midfielder', forward: 'Forward' };
export const moments = ['with_ball', 'without_ball', 'winning_it', 'losing_it', 'set_piece'] as const;
export const momentsLabel: Record<(typeof moments)[number], string> = { with_ball: 'We have the ball', without_ball: 'They have the ball', winning_it: 'Just won it', losing_it: 'Just lost it', set_piece: 'Set piece' };

/** "1:20" as seconds, or null when it isn't a time. */
export function clipSeconds(written: string): number | null {
  const parts = /^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/.exec(written.trim());
  if (!parts) return null;
  const seconds = Number(parts[1] ?? 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
  return seconds <= 36000 ? seconds : null;
}
export const clipTime = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
/** Starts a YouTube or Vimeo clip at the right moment. Other sites get the plain link, and the screen says when to look. */
export function clipLink(url: string, startsAt: number | null): string {
  if (!startsAt) return url;
  try {
    const link = new URL(url);
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(link.hostname)) link.searchParams.set('t', `${startsAt}s`);
    else if (/(^|\.)vimeo\.com$/.test(link.hostname)) link.hash = `t=${startsAt}s`;
    return link.toString();
  } catch {
    return url;
  }
}

export const goingLabel = { well: 'Going well', some_help: 'Needs a little help', needs_help: 'Needs help now' } as const;
export type Going = keyof typeof goingLabel;
export const coachLogKinds = ['observed', 'course', 'visit', 'mentoring', 'reflection'] as const;
export type CoachLogKind = (typeof coachLogKinds)[number];
export const coachLogLabel: Record<CoachLogKind, string> = { observed: 'Observed', course: 'Course', visit: 'Visit', mentoring: 'Mentoring', reflection: 'Reflection' };
