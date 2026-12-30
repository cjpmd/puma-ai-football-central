import { CORNERS, type Corner } from './rules';

/** What each age group works on, what sessions have covered, and two coaches' separate views: the words and sums, free of any screen. */

export interface Topic { id: string; age_group: string; corner: string; title: string; detail: string | null; archived_at: string | null }
export interface TrainingSession { id: string; teamId: string; title: string; day: string; startTime: string | null; topics: string[] }

/** Three or four weeks between visits is ordinary. Past six, a coach may want to come back to it. */
export const A_WHILE = 42;
export interface Coverage<T extends Topic = Topic> { topic: T; sessions: number; last: string | null; state: 'never' | 'a_while' | 'recent' }

const byCorner = (one: Topic, two: Topic) => CORNERS.indexOf(one.corner as Corner) - CORNERS.indexOf(two.corner as Corner) || one.title.localeCompare(two.title);
export const listFor = <T extends Topic>(topics: T[], ageGroup: string | null): T[] => topics.filter((topic) => topic.age_group === ageGroup && !topic.archived_at).sort(byCorner);

/** What a squad's sessions have covered so far. A session still to come is a plan, so it doesn't count. */
export function coverageOf<T extends Topic>(topics: T[], sessions: TrainingSession[], today: string): Coverage<T>[] {
  return topics.map((topic) => {
    const days = sessions.filter((session) => session.day <= today && session.topics.includes(topic.id)).map((session) => session.day).sort();
    const last = days.at(-1) ?? null;
    const gap = last ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000) : null;
    return { topic, sessions: days.length, last, state: gap === null ? 'never' : gap > A_WHILE ? 'a_while' : 'recent' };
  });
}
/** Lines pasted or typed into one box, without the ones already listed or written twice. */
export function newTitles(written: string, listed: { title: string }[]): string[] {
  const known = new Set(listed.map((topic) => topic.title.trim().toLowerCase()));
  return written.split('\n').map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter((line) => {
    const key = line.toLowerCase();
    if (!line || known.has(key)) return false;
    known.add(key);
    return true;
  });
}

// Two coaches, separately -------------------------------------------------------
export const viewAnswers = ['now', 'coming', 'strength', 'not_seen'] as const;
export type ViewAnswer = (typeof viewAnswers)[number];
/** In words, about the player's own next step. Never a number, and never added up. */
export const viewAnswerLabel: Record<ViewAnswer, string> = { now: 'Needs work now', coming: 'Coming along', strength: 'A strength', not_seen: "Haven't seen enough" };
export type ViewAnswers = Record<Corner, ViewAnswer>;
export interface CoachView { mine: boolean; author: string; answers: ViewAnswers; seen: string; at: string }
export interface CoachViews { given: boolean; others: number; views: CoachView[] }

export type Difference = 'far' | 'slightly' | null;
/** Where coaches see one part of the game differently, leaving out anyone who hasn't seen enough of it. */
export function differenceIn(corner: Corner, views: Pick<CoachView, 'answers'>[]): Difference {
  const said = new Set(views.map((view) => view.answers[corner]).filter((answer) => answer !== 'not_seen'));
  return said.size < 2 ? null : said.has('now') && said.has('strength') ? 'far' : 'slightly';
}
export const differenceText = { far: 'You see this very differently', slightly: 'You see this differently' } as const;
