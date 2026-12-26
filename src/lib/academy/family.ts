import { stepName, type FamilyCare } from './care';
import type { FamilyPlan } from './db/core';
import type { FamilyGrowing } from './growing';
import { addDays, dayText } from './rules';

export const familyKinds = ['change', 'recovery', 'review', 'sign', 'clips', 'checkin'] as const;
export interface FamilyItem {
  kind: (typeof familyKinds)[number];
  title: string;
  detail: string;
  /** The injury a recovery item is about. */
  about: string | null;
  /** Something is waiting for an answer, rather than only worth knowing. */
  waiting: boolean;
}

/** What a family should see about one child's academy today, most pressing first. Nothing here for a child who isn't in one. */
export function familyItems(plan: FamilyPlan | null, care: FamilyCare | null, growing: FamilyGrowing | null, today: string): FamilyItem[] {
  if (!plan) return [];
  const items: FamilyItem[] = [];
  const add = (kind: FamilyItem['kind'], title: string, detail: string, waiting: boolean, about: string | null = null) => items.push({ kind, title, detail, about, waiting });
  if (plan.change) add('change', `Changed training until ${dayText(plan.change.until)}`, plan.change.what, false);
  for (const recovery of care?.recovery ?? []) {
    const logged = recovery.days.some((day) => day.day === today);
    add('recovery', 'Getting back to playing', logged ? `${stepName(recovery.step, recovery.concussion)}. Today is done` : `${stepName(recovery.step, recovery.concussion)}. Say how today went`, !logged, recovery.injuryId);
  }
  const next = plan.nextReview;
  if (next && next.dueOn >= today && next.dueOn <= addDays(today, 14)) {
    const asked = next.withParent && plan.isParent && !next.coming;
    add('review', `Review on ${dayText(next.dueOn)}`, asked ? "Say if you'll be there" : [next.time, next.place].filter(Boolean).join(', ') || 'The coach will confirm the time and place', asked);
  }
  if (plan.isParent && plan.reviews.some((review) => !review.parentSigned)) add('sign', 'Review to sign', 'Read what was agreed', true);
  const clips = (growing?.clips ?? []).filter((clip) => !clip.answer).length;
  if (clips) add('clips', "Coach's questions", clips === 1 ? 'One clip to answer' : `${clips} clips to answer`, true);
  // A check-in is a choice, so it is offered and never counted as something owed.
  if (care?.checkin?.agreed && care.checkin.latest?.day !== today) add('checkin', 'How are you today?', 'Four quick questions', false);
  return items;
}
