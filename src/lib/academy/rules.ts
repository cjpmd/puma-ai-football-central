/** What the academy's words and dates mean, kept free of the screens so it can be tested and shared with the phone. */

export const CORNERS = ['technical', 'tactical', 'physical', 'psychological', 'social'] as const;
export type Corner = (typeof CORNERS)[number];
export const GOAL_STATUSES = ['started', 'improving', 'on_track', 'achieved', 'dropped'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export type NoteAudience = 'family' | 'staff' | 'medical';

export const goalStatusLabel: Record<GoalStatus, string> = {
  started: 'Just started',
  improving: 'Improving',
  on_track: 'On track',
  achieved: 'Achieved',
  dropped: 'No longer a goal',
};
export const cornerLabel: Record<Corner, string> = {
  technical: 'Technical',
  tactical: 'Tactical',
  physical: 'Physical',
  psychological: 'Psychological',
  social: 'Social',
};
export const audienceLabel: Record<NoteAudience, string> = { family: 'Player and family', staff: 'Staff only', medical: 'Physio only' };
export const stageLabel = { seen: 'Seen', watching: 'Watching', trial: 'On trial', signed: 'Signed', not_now: 'Not now' } as const;
export type Stage = keyof typeof stageLabel;
export const levelLabel = {
  elite: 'Elite',
  performance_progressive: 'Performance (Progressive)',
  performance: 'Performance',
  advanced_youth: 'Advanced Youth',
} as const;
export type Level = keyof typeof levelLabel;
export const roleLabel: Record<string, string> = {
  head_of_academy: 'Head of academy',
  academy_admin: 'Academy administrator',
  academy_coach: 'Coach',
  academy_staff: 'Other staff',
  academy_welfare_officer: 'Wellbeing officer',
  welfare_officer: 'Wellbeing officer',
  physio: 'Physio',
  scout: 'Scout',
  analyst: 'Analyst',
  nutritionist: 'Nutritionist',
};
/** Offered when adding someone; the second wellbeing name is only kept for people who already hold it. */
export const ROLES_TO_GIVE = ['head_of_academy', 'academy_admin', 'academy_coach', 'physio', 'academy_welfare_officer', 'nutritionist', 'scout', 'analyst', 'academy_staff'];

export interface AcademyAccess {
  head: boolean;
  /** Head of academy or its administrator in their own right. A system admin has no business in who stays and who leaves. */
  leads: boolean;
  coach: boolean;
  physio: boolean;
  officer: boolean;
  scout: boolean;
  analyst: boolean;
  nutritionist: boolean;
}

export type Area = 'overview' | 'players' | 'growth' | 'injuries' | 'food' | 'season' | 'recruitment' | 'wellbeing' | 'standards' | 'settings';

/** The areas someone can open. The database decides what they then see; this only spares them empty screens. */
export function areasFor(access: AcademyAccess): Area[] {
  const areas: Area[] = ['overview'];
  if (access.head || access.coach || access.physio || access.officer) areas.push('players');
  if (access.head || access.coach || access.physio) areas.push('growth');
  if (access.physio) areas.push('injuries');
  if (access.head || access.coach || access.physio || access.officer || access.nutritionist) areas.push('food');
  if (access.head || access.scout) areas.push('recruitment');
  areas.push('wellbeing');
  if (access.leads) areas.push('season');
  if (access.head) areas.push('standards', 'settings');
  return areas;
}

export function accessFrom(roles: string[], coachesASquad: boolean, globalAdmin: boolean): AcademyAccess {
  const has = (...wanted: string[]) => wanted.some((role) => roles.includes(role));
  const head = globalAdmin || has('head_of_academy', 'academy_admin');
  return {
    head,
    leads: has('head_of_academy', 'academy_admin'),
    coach: head || coachesASquad || has('academy_coach', 'academy_staff', 'analyst'),
    physio: has('physio'),
    officer: has('academy_welfare_officer', 'welfare_officer'),
    scout: has('scout'),
    analyst: has('analyst'),
    nutritionist: has('nutritionist'),
  };
}

/** A day as "YYYY-MM-DD" in the reader's own time, never UTC, so late evening still counts as today. */
export function localDay(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return localDay(new Date(year!, month! - 1, date! + days));
}

export function dayText(day: string | null | undefined, withYear = false): string {
  if (!day) return '';
  const date = day.length === 10 ? new Date(`${day}T12:00:00`) : new Date(day);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) });
}

export type ReviewState = 'none' | 'planned' | 'overdue';
/** Where a player stands with reviews: nothing planned, one ahead, or one that should have happened. */
export function reviewState(openDueOn: string | null | undefined, today: string): ReviewState {
  if (!openDueOn) return 'none';
  return openDueOn < today ? 'overdue' : 'planned';
}

/** The season a day falls in, from 1 July, as its first and last day. */
export function seasonOf(day: string): { from: string; to: string; label: string } {
  const year = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 7 ? 1 : 0);
  return { from: `${year}-07-01`, to: `${year + 1}-06-30`, label: `${year}/${String(year + 1).slice(2)}` };
}

const PROBLEMS: Record<string, string> = {
  not_allowed: "You don't have access to do that.",
  no_officer: 'Name a wellbeing officer first. Without one, nobody would receive a concern.',
  concerns_off: "This academy isn't taking concerns through the app yet. Speak to its wellbeing officer directly.",
  agreed_needed: 'Write what was agreed before signing.',
  already_signed: 'This review is already signed.',
  review_closed: 'This review is already signed, so nothing more can be added.',
  trial_checks_missing: 'Finish all four checks before the trial starts.',
  trial_limit: 'They have played every trial match allowed. Decide before they play again.',
  not_on_trial: 'Start the trial before adding a match.',
  squad_not_in_club: 'That team belongs to another club.',
  already_has_academy: 'This club already has an academy.',
  reference_needed: 'Add the COMET reference first.',
  no_account: 'Nobody has an account with that email. Ask them to sign up first, then add them here.',
  name_needed: 'Give the academy a name.',
  concussion_14_days: 'After a concussion, full training needs 14 days with no symptoms at rest. Record the first day without symptoms.',
  concussion_21_days: 'After a concussion, no matches before day 21, and only after 14 days with no symptoms.',
  concussion_dates: 'The first day without symptoms needs to be after the injury and no later than today.',
  concussion_fixed: "A concussion's type can't be changed, and its date can't be moved back.",
  day_out_of_range: 'Choose a day in the last week.',
  guide_changed: 'Somebody has changed this guide since you opened it. Read it again before you approve it.',
  nutritionist_needed: "Add the nutritionist's name and qualification.",
  checkin_agreement_needed: 'A parent or guardian needs to agree to check-ins first.',
  nobody_to_talk_to: "The academy hasn't named anyone for that role yet. Choose someone else, or speak to a coach in person.",
  aftercare_started: 'Support has already started for this player.',
  academies_assessment_first: 'Record the signed data protection assessment first.',
  academy_reviews_one_open: 'This player already has a review planned.',
  items_outside_dates: 'Something is planned outside those dates. Move or remove it first.',
  team_trips_length: 'The last day needs to be on or after the first, and within 30 days of it.',
  team_trips_people_first: "Name the trip's wellbeing officer and the contact at home first, both with phone numbers.",
  already_shared: "Families can already see this trip. Cancel it if it isn't going ahead.",
  player_not_in_team: "That player isn't in this team.",
  trip_cancelled: 'This trip has been cancelled.',
  trip_over: 'This trip has finished.',
  contact_needed: 'Add someone to call and answer the question about medical treatment.',
  nobody_going: 'Nobody has said they are going yet, so there is nobody to count.',
  too_long: 'One of the answers is too long. Shorten it and try again.',
  academy_growth_player_id_measured_on_key: 'This player already has a measurement for that day.',
};

/** What went wrong, in words someone can act on. */
export function problemText(error: unknown): string {
  const raw = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : '';
  // Words the server wrote for people to read.
  if (raw.startsWith('said: ')) return raw.slice(6);
  for (const [code, text] of Object.entries(PROBLEMS)) if (raw.includes(code)) return text;
  if (/row-level security|permission denied/i.test(raw)) return PROBLEMS['not_allowed']!;
  return "That wasn't saved. Check your connection and try again.";
}
