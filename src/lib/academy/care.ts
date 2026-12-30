import { z } from 'zod/v4';
import { addDays, dayText, localDay } from './rules';

/** The parts of academy care the website, the phone's operations and the tests share. */

const text = z.string().nullable();
export const Recovery = z.object({
  injuryId: z.string(),
  concussion: z.boolean(),
  step: z.number(),
  injuredOn: z.string(),
  symptomFreeSince: text,
  summary: z.string(),
  aim: text,
  nextOn: text,
  nextTime: text,
  nextPlace: text,
  contactName: text,
  contactPhone: text,
  exercises: z.array(z.object({ id: z.string(), name: z.string(), how: text, link: text })),
  days: z.array(z.object({ day: z.string(), done: z.enum(['all', 'some', 'none']), pain: z.number(), note: text })),
});
export type Recovery = z.infer<typeof Recovery>;
export const talkTo = ['coach', 'physio', 'officer'] as const;
export type TalkTo = (typeof talkTo)[number];
export const talkToLabel: Record<TalkTo, string> = { coach: 'A coach', physio: 'The physio', officer: 'The wellbeing officer' };
export const foodMoments = ['every_day', 'before_training', 'match_day', 'afterwards', 'drinks', 'travel', 'fasting', 'injured', 'supplements', 'help'] as const;
export type FoodMoment = (typeof foodMoments)[number];
export const momentLabel: Record<FoodMoment, string> = {
  every_day: 'Every day', before_training: 'Before training', match_day: 'Match day', afterwards: 'Afterwards', drinks: 'Drinks', travel: 'Away trips',
  fasting: 'Fasting', injured: 'While injured', supplements: 'Supplements', help: 'Worried about eating?',
};
export const FamilyCare = z.object({
  recovery: z.array(Recovery),
  food: z.array(z.object({ id: z.string(), moment: z.enum(foodMoments), title: z.string(), body: z.string(), approvedBy: z.string(), qualification: z.string(), approvedOn: z.string() })),
  // Null while the academy hasn't switched check-ins on.
  checkin: z
    .object({
      agreed: z.boolean(),
      // A parent agrees for a child.
      mayAgree: z.boolean(),
      latest: z.object({ day: z.string(), sleep: z.number(), energy: z.number(), body: z.number(), mood: z.number(), talkTo: z.enum(talkTo).nullable(), seenBy: text }).nullable(),
    })
    .nullable(),
  clips: z.array(z.object({ id: z.string(), goalId: z.string(), title: z.string(), url: z.string() })),
});
export type FamilyCare = z.infer<typeof FamilyCare>;

export const steps = ['Rest and treatment', 'Moving again', 'Running and strength', 'Ball work alone', 'Training, no contact', 'Full training'] as const;
/** Follows the graduated return in the UK concussion guidelines (November 2024). */
export const concussionSteps = ['Rest for a day or two', 'Normal daily activity', 'Light exercise', 'Ball work, no risk to the head', 'Training, no contact or heading', 'Full training'] as const;
export const stepName = (step: number, concussion: boolean): string => (concussion ? concussionSteps : steps)[Math.min(5, Math.max(0, step))]!;

/** The earliest days the guidelines allow. The database refuses anything sooner. */
export function concussionDates(injuredOn: string, symptomFreeSince: string | null): { fullTraining: string | null; match: string | null } {
  if (!symptomFreeSince) return { fullTraining: null, match: null };
  const fullTraining = addDays(symptomFreeSince, 14);
  const day21 = addDays(injuredOn, 21);
  return { fullTraining, match: fullTraining > day21 ? fullTraining : day21 };
}

export const painWord = (pain: number): string => (pain === 0 ? 'No pain' : pain <= 3 ? 'A little pain' : pain <= 6 ? 'Quite sore' : 'Very sore');
/** Worth a look from the physio: sore at 5 or more, or two points up on the day before. Days come newest first. */
export function painUp(days: { pain: number }[]): boolean {
  const [now, before] = days;
  return !!now && (now.pain >= 5 || (!!before && now.pain - before.pain >= 2));
}

export const checkinQuestions = [
  { key: 'sleep', ask: 'How did you sleep?', low: 'Badly', high: 'Really well' },
  { key: 'energy', ask: 'How much energy have you got?', low: 'None', high: 'Loads' },
  { key: 'body', ask: 'How does your body feel?', low: 'Very sore', high: 'Great' },
  { key: 'mood', ask: 'How are you feeling?', low: 'Really low', high: 'Happy' },
] as const;
export type CheckinKey = (typeof checkinQuestions)[number]['key'];

/** The season after this one, as "2027/28". Seasons turn over in July. */
export function nextSeason(day: string): string {
  const year = Number(day.slice(0, 4)) + (Number(day.slice(5, 7)) >= 7 ? 1 : 0);
  return `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
}
export const planLabel = { deciding: 'Not decided', stay: 'Staying in this squad', move_up: 'Moving up', leave: 'Leaving' } as const;
export type SeasonPlan = keyof typeof planLabel;

/** Words that have no place in food guidance for children. Returned so that the writer can take them out. */
export function wordsToAvoid(body: string): string[] {
  const found = body.match(/\b(calories?|kcals?|kilojoules?|body[ -]?fat|skinfolds?|weigh(?:-in|ing yourself| yourself)|lose weight|losing weight|weight loss|slim|diet plan|cheat (?:days?|meals?)|bad foods?|junk|burn off|cut(?:ting)? carbs)\b/gi);
  return [...new Set((found ?? []).map((word) => word.toLowerCase()))];
}

/**
 * A first draft for the club's nutritionist to correct and approve. No family sees a word of it until they do.
 * Food before supplements follows the UEFA expert group statement on nutrition in elite football (2021).
 */
export const starterGuides: { moment: FoodMoment; title: string; body: string }[] = [
  {
    moment: 'every_day', title: 'Eating on a normal day',
    body: "You're growing and training, so you need plenty of food. Eat regular meals and have snacks between them.\n\nAt most meals, try to have:\n- something starchy, like pasta, rice, potatoes, bread or cereal\n- something with protein, like chicken, fish, eggs, beans, tofu or yoghurt\n- fruit or vegetables\n\nMilk, yoghurt and cheese, or versions with added calcium, help your bones.\n\nNo food is off limits. Enjoy meals with your family and friends.",
  },
  {
    moment: 'before_training', title: 'Before training',
    body: "Don't train hungry. Have a proper meal a few hours before if you can, then a small snack nearer the time.\n\nEasy snacks: a banana, toast, a bowl of cereal, a cereal bar or a yoghurt.\n\nIf you come straight from school, pack something the night before.",
  },
  {
    moment: 'match_day', title: 'Match day',
    body: "Eat food you know and like. A match day isn't the time to try something new.\n\nHave a meal with plenty of starchy food a few hours before kick-off. Pasta, rice, potatoes, porridge or toast all work.\n\nEarly kick-off? Have a good evening meal the night before and a smaller breakfast.\n\nIf nerves make eating hard, try little bits often and tell a coach. Lots of players feel the same.",
  },
  {
    moment: 'afterwards', title: 'After training or a match',
    body: "Have a drink and a snack soon after you finish, then a normal meal when you get home.\n\nGood snacks: milk or a milkshake, a sandwich, a yoghurt, or fruit and a handful of nuts if you can eat them.\n\nEat whether you won or lost, and however much you played.",
  },
  {
    moment: 'drinks', title: 'What to drink',
    body: "Water is right for most training. Bring your own bottle with your name on it and don't share it.\n\nDrink through the day, not just when you arrive.\n\nMilk is a good drink after training.\n\nEnergy drinks with caffeine aren't for children or teenagers.",
  },
  {
    moment: 'supplements', title: 'Supplements',
    body: "You don't need protein powders, pre-workout drinks or creatine. Food comes first.\n\nSome supplements contain things that are banned in sport or aren't on the label. You are responsible for what is in your body, even if you took it by mistake.\n\nIf a doctor has told you to take something, like vitamin D or iron, keep taking it and let the physio know. Ask them before you take anything else.",
  },
  {
    moment: 'help', title: "If you're worried about eating",
    body: "Worrying a lot about food, skipping meals, or feeling guilty after eating can happen to anyone, including footballers. It isn't your fault, and you won't lose your place for saying so.\n\nTell someone you trust: a parent, the physio or the wellbeing officer. Your GP can help too.\n\nBeat is the UK's eating disorder charity: beateatingdisorders.org.uk. Young people can call Childline free on 0800 1111.",
  },
];

export const injuryParts = ['Ankle', 'Knee', 'Hamstring', 'Quadriceps', 'Groin', 'Hip', 'Calf', 'Shin', 'Foot', 'Shoulder', 'Elbow', 'Wrist', 'Head', 'Back', 'Other'] as const;
export const injuryTypes = ['Muscle strain', 'Ligament sprain', 'Fracture', 'Contusion', 'Tendinopathy', 'Growth-related', 'Laceration', 'Concussion', 'Other'] as const;

/** The usual meaning of an early repeat in football injury research: within two months of coming back. */
export const REPEAT_DAYS = 56;
interface PastInjury { player_id: string; body_part: string; injury_type: string; injury_date: string; resolved_at: string | null }
/** An injury to the same part that they had come back from in the eight weeks before this one. The side isn't recorded, so the physio is asked to check. */
export function samePlaceBefore<T extends PastInjury>(injury: Pick<PastInjury, 'player_id' | 'body_part' | 'injury_date'>, past: T[]): (T & { backOn: string }) | null {
  if (injury.body_part === 'Other') return null;
  const found = past.flatMap((entry) => {
    if (entry.player_id !== injury.player_id || entry.body_part !== injury.body_part || !entry.resolved_at) return [];
    const backOn = localDay(new Date(entry.resolved_at));
    return backOn <= injury.injury_date && backOn >= addDays(injury.injury_date, -REPEAT_DAYS) ? [{ ...entry, backOn }] : [];
  });
  return found.sort((one, two) => two.backOn.localeCompare(one.backOn))[0] ?? null;
}
type AnyInjury = PastInjury & { id: string; rtp_phase: number; notes: string | null };
export interface InjuryLine { id: string; title: string; when: string; step: string | null; repeat: string | null; notes: string | null }
/** One player's injuries for their physio, newest first: those they still have, then those they came back from. No totals or patterns drawn from them. */
export function injuryHistory(injuries: AnyInjury[]): { now: InjuryLine[]; before: InjuryLine[] } {
  const lines = [...injuries].sort((one, two) => two.injury_date.localeCompare(one.injury_date)).map((injury) => {
    const backOn = injury.resolved_at ? localDay(new Date(injury.resolved_at)) : null;
    const days = backOn ? Math.max(0, Math.round((Date.parse(backOn) - Date.parse(injury.injury_date)) / 86_400_000)) : 0;
    const same = samePlaceBefore(injury, injuries);
    return {
      over: backOn !== null,
      line: {
        id: injury.id, title: `${injury.body_part}, ${injury.injury_type.toLowerCase()}`,
        when: backOn ? `${dayText(injury.injury_date, true)}. Back playing ${dayText(backOn, true)}, after ${days} ${days === 1 ? 'day' : 'days'}` : `Since ${dayText(injury.injury_date, true)}`,
        step: backOn ? null : stepName(injury.rtp_phase, injury.injury_type === 'Concussion'),
        repeat: same ? (backOn ? `Same place as before. They had come back from the last one on ${dayText(same.backOn, true)}.` : repeatText(same)) : null, notes: injury.notes,
      },
    };
  });
  return { now: lines.filter((entry) => !entry.over).map((entry) => entry.line), before: lines.filter((entry) => entry.over).map((entry) => entry.line) };
}
export const availabilityStages = ['not_training', 'part_training', 'full_training'] as const;
/** The same words whatever the injury, so none of them gives it away. */
export const availabilityLabel = { not_training: 'Not training with the squad', part_training: 'Training with changes', full_training: 'Full training, no matches yet' } as const;
/** Worked out in the database too (`academy_availability`). Two injuries count as the one furthest back. */
export const stageOf = (step: number): keyof typeof availabilityLabel => (step >= 5 ? 'full_training' : step === 4 ? 'part_training' : 'not_training');
export interface Availability { player_id: string; stage: (typeof availabilityStages)[number]; look_again_on: string | null }
export const lookAgainText = (entry: Availability): string => (entry.look_again_on ? `The physio looks again on ${dayText(entry.look_again_on)}.` : "The physio hasn't set a day to look again.");
export const availabilityNote = 'Only the head of academy and the physio see this. What the injury is stays with the physio and the family.';
/** Those furthest from playing first. */
export const byAvailability = (one: Availability, two: Availability): number => availabilityStages.indexOf(one.stage) - availabilityStages.indexOf(two.stage) || (one.look_again_on ?? '9').localeCompare(two.look_again_on ?? '9');
/** What anyone else who works with the player reads in place of the list. */
export const injuriesKept = 'Injuries are kept to the physio and the family. When something in training has to change, it shows at the top of this page.';
export function repeatText(before: { body_part: string; injury_type: string; backOn: string }): string {
  return `Same place as before. They came back from their last ${before.body_part.toLowerCase()} injury, ${before.injury_type.toLowerCase()}, on ${dayText(before.backOn)}. Check whether it is the same side, and look again at how they came back.`;
}
