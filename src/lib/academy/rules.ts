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
export const adviceLabel = { trial: 'Offer a trial', watch_again: 'Watch again', not_now: 'Not now' } as const;
export type Advice = keyof typeof adviceLabel;
/** Needed before every trial, in any nation. Rulebooks add to them (`checksFor`), and the database checks too. */
export const trialChecks = [
  { key: 'registration_checked_on', label: 'Not registered or pre-registered with another academy' },
  { key: 'parents_agreed_on', label: 'Parents agreed to the trial' },
  { key: 'medical_received_on', label: 'Medical details and emergency contact received' },
  { key: 'decision_explained_on', label: 'Parents told how the decision will be made' },
] as const;
/** What an academy can switch on once its data protection assessment is signed. */
export const academySwitches = [
  { key: 'joining_enabled', label: 'Joining form', detail: 'Families give emergency contacts, health and food details, permissions and kit sizes when a player joins, and check them each season. Deleted 28 days after they leave' },
  { key: 'growth_enabled', label: 'Growth measurements', detail: 'Height, weight and growth bands' },
  { key: 'concerns_enabled', label: 'Report a concern', detail: "Needs a wellbeing officer. Test it with them before you tell anyone it's there." },
  { key: 'recovery_enabled', label: 'Family recovery plans', detail: 'The physio shares a plan and exercises, and families say how each day went' },
  { key: 'availability_enabled', label: 'Availability for the head of academy', detail: "Who isn't fully available, how much they can train and when the physio looks again. Never the injury itself. Tell families before you switch it on" },
  { key: 'checkins_enabled', label: 'Daily check-ins', detail: 'Sleep, energy, soreness and mood. A parent agrees first, and answers are deleted after 28 days' },
  { key: 'ai_drafts_enabled', label: 'Drafted reviews', detail: 'Coaches can ask for a first draft of a review. Goals and notes, with squad names taken out, go to an AI service (Google Gemini, through Lovable). Physio-only notes never do' },
  { key: 'practice_enabled', label: 'Time on the ball', detail: 'Families log practice outside the club, and coaches log training' },
  { key: 'school_enabled', label: 'Exams and school notes', detail: 'Families add exam dates, which coaches see. School notes stay with the education officer, the head of academy and the wellbeing officers' },
  { key: 'mind_enabled', label: 'Mind skills', detail: 'A coach or sport psychologist sets one skill at a time, and the player says how it went' },
  { key: 'early_years_enabled', label: 'Early years names', detail: 'Keep the names of children too young to register, when a parent wants to bring them back to open sessions. No trials, no marks' },
] as const;
/** Roles that can be held for some squads and not others. */
export const SQUAD_ROLES = ['academy_coach', 'physio', 'analyst', 'academy_staff', 'education_officer', 'psychologist'];
/** The levels a rulebook has, best first, and the name of one of them. Empty for a nation whose levels haven't been added. */
export const levelsOf = (book: { levels: unknown }): { value: string; label: string }[] => book.levels as { value: string; label: string }[];
export const levelName = (book: { levels: unknown }, level: string | null): string | null => levelsOf(book).find((entry) => entry.value === level)?.label ?? null;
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
  education_officer: 'Education officer',
  psychologist: 'Sport psychologist',
};
/** Offered when adding someone; the second wellbeing name is only kept for people who already hold it. */
export const ROLES_TO_GIVE = ['head_of_academy', 'academy_admin', 'academy_coach', 'physio', 'academy_welfare_officer', 'nutritionist', 'education_officer', 'psychologist', 'scout', 'analyst', 'academy_staff'];

export interface AcademyAccess {
  head: boolean;
  /** Head of academy or its administrator in their own right. A system admin has no business in who stays and who leaves. */
  leads: boolean;
  /** Head of academy by name. An administrator is not told who is coming back from injury. */
  headInPerson: boolean;
  coach: boolean;
  physio: boolean;
  officer: boolean;
  scout: boolean;
  analyst: boolean;
  nutritionist: boolean;
  education: boolean;
  psychologist: boolean;
  /** Coaches here in their own right, so has a development plan of their own. A system admin does not. */
  onStaff: boolean;
}

export type Area =
  | 'overview' | 'meeting' | 'notices' | 'teams' | 'joining' | 'fixtures' | 'callups' | 'yearmove' | 'players' | 'playing' | 'video' | 'mind' | 'school' | 'growth' | 'late' | 'tests' | 'injuries' | 'food'
  | 'season' | 'steps' | 'recruitment' | 'wellbeing' | 'staff' | 'coaches' | 'checks' | 'curriculum' | 'training' | 'standards' | 'report' | 'settings';

/** Thirty tabs in a row is a wall, so areas sit in seven groups. */
export const areaGroups: { label: string; areas: Area[] }[] = [
  { label: 'Today', areas: ['overview', 'meeting', 'notices'] },
  { label: 'Teams', areas: ['teams', 'joining', 'fixtures', 'callups', 'yearmove'] },
  { label: 'Development', areas: ['players', 'training', 'curriculum', 'playing', 'video', 'mind', 'school'] },
  { label: 'Body', areas: ['growth', 'late', 'tests', 'injuries', 'food'] },
  { label: 'Pathway', areas: ['season', 'steps', 'recruitment'] },
  { label: 'Wellbeing', areas: ['wellbeing'] },
  { label: 'Club', areas: ['staff', 'coaches', 'checks', 'standards', 'report', 'settings'] },
];

export const areaLabel: Record<Area, string> = {
  overview: 'Overview',
  meeting: 'Staff meeting',
  notices: 'Notices',
  teams: 'Teams',
  joining: 'Joining',
  fixtures: 'Fixtures',
  callups: 'Call-ups',
  yearmove: 'End of year',
  players: 'Players',
  playing: 'Playing time',
  video: 'Video',
  mind: 'Mind skills',
  school: 'School and life',
  growth: 'Growth and load',
  late: 'Late developers',
  tests: 'Fitness tests',
  injuries: 'Injuries',
  food: 'Food',
  season: 'Next season',
  steps: 'First-team steps',
  recruitment: 'Recruitment',
  wellbeing: 'Wellbeing',
  staff: 'Staff',
  coaches: 'Coaches',
  checks: 'Staff checks',
  curriculum: 'Curriculum',
  training: 'Training',
  standards: 'Standards',
  report: 'Report',
  settings: 'Settings',
};

/** The areas someone can open. The database decides what they then see; this only spares them empty screens. */
export function areasFor(access: AcademyAccess): Area[] {
  const { head, coach, physio, officer, education, psychologist, analyst } = access;
  const open: Record<Area, boolean> = {
    overview: true,
    meeting: coach || physio || officer || education || psychologist,
    // A coach writes to their own squads, and leaders to everyone.
    notices: access.leads || access.onStaff && coach,
    teams: coach || physio || officer || education || psychologist,
    fixtures: coach || physio || officer || education || psychologist || access.nutritionist,
    // What is missing. Only staff who look after the squad can open the answers, and the database holds that.
    joining: access.leads || access.onStaff && coach || physio || officer,
    callups: coach,
    yearmove: access.leads,
    players: coach || physio || officer,
    playing: coach || physio || analyst,
    video: coach || analyst,
    mind: coach || psychologist,
    school: coach || officer || education,
    growth: coach || physio || analyst,
    late: coach,
    tests: coach || physio || analyst,
    injuries: physio,
    food: coach || physio || officer || access.nutritionist,
    season: access.leads,
    steps: coach,
    recruitment: head || access.scout,
    wellbeing: true,
    // Everyone who works here sees who else does. A scout works alone.
    staff: head || access.onStaff || officer || education || psychologist || access.nutritionist,
    coaches: access.leads || access.onStaff,
    // Everyone who works here can see their own. A scout's are in Recruitment.
    checks: access.leads || access.onStaff || officer || education || psychologist || access.nutritionist,
    curriculum: coach,
    training: coach,
    standards: head,
    // Counts injuries, so a system admin has no business in it.
    report: access.leads,
    settings: head,
  };
  return areaGroups.flatMap((group) => group.areas).filter((area) => open[area]);
}

export function accessFrom(roles: string[], coachesASquad: boolean, globalAdmin: boolean): AcademyAccess {
  const has = (...wanted: string[]) => wanted.some((role) => roles.includes(role));
  const head = globalAdmin || has('head_of_academy', 'academy_admin');
  return {
    head,
    leads: has('head_of_academy', 'academy_admin'),
    headInPerson: has('head_of_academy'),
    coach: head || coachesASquad || has('academy_coach', 'academy_staff'),
    physio: has('physio'),
    officer: has('academy_welfare_officer', 'welfare_officer'),
    scout: has('scout'),
    analyst: has('analyst'),
    nutritionist: has('nutritionist'),
    education: has('education_officer'),
    psychologist: has('psychologist'),
    onStaff: coachesASquad || has('head_of_academy', 'academy_coach', 'academy_staff', 'analyst', 'physio'),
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
  joining_contact: 'Each person to call needs a name and a phone number.',
  joining_phone: "That phone number doesn't look right. Check it.",
  joining_health: 'Write anything we should know, or tick that there is nothing, and answer the question about urgent treatment.',
  ask_the_child: 'Ask your child first, then tick the box.',
  adult_answers: 'This player is an adult, so only they can answer.',
  register_ahead: "That session hasn't happened yet.",
  session_registers_minutes_check: 'A session lasts between 1 and 300 minutes.',
  squad_list_length: 'Add between 1 and 60 players at a time.',
  squad_list_details: 'Every player needs a name and a date of birth that makes sense.',
  academy_notices_link_check: 'A link has to start with https://',
  report_dates: 'Choose a first day before the last, and no more than a year or so between them.',
  not_allowed: "You don't have access to do that.",
  last_academy_admin: 'An academy keeps at least one administrator or head, with no end date. Give someone else the role first.',
  level_unknown: "That level isn't one of this association's.",
  no_play_down_rule: "No rule on playing down has been added for this association, so there is nothing to record. Ask the league first.",
  change_not_yours: 'Only the person who set this change, or the physio, can end it.',
  no_officer: 'Name a wellbeing officer first. Without one, nobody would receive a concern.',
  concerns_off: "This academy isn't taking concerns through the app yet. Speak to its wellbeing officer directly.",
  agreed_needed: 'Write what was agreed before signing.',
  already_signed: 'This review is already signed.',
  review_closed: 'This review is already signed, so nothing more can be added.',
  trial_checks_missing: 'Finish all four checks before the trial starts.',
  trial_limit: 'They have played every trial match allowed. Decide before they play again.',
  not_on_trial: 'Start the trial before adding a match.',
  trial_plan_missing: "Choose the trial's last day and name one person who looks after the family.",
  registered_with_needed: 'Say where the player is registered first.',
  rulebook_needed: 'Choose which rules the academy follows.',
  rulebook_in_use: 'You are following players under the current rules. Sign, or delete, each of them before changing rules.',
  rules_not_ready: "Recruitment isn't open for this nation yet, because its rules haven't been added.",
  academy_consent_first: 'Their academy has to agree in writing first. Record the day and who agreed.',
  club_notice_first: 'Their club needs its full notice in writing before the trial starts.',
  school_notice_first: 'Their school needs its full notice in writing before the trial starts.',
  travel_first: 'Check how far they would travel first.',
  league_first: 'The league has to confirm the trial first.',
  trial_this_season: 'They have already had a trial with you this season.',
  trial_too_long: "That's longer than the rules allow for a trial. Choose an earlier last day, or record the league's extension.",
  registered_elsewhere: "They are registered with another academy, so nobody may contact them or their family.",
  club_agreement_first: "Their club comes first. Record the day it agreed and who agreed.",
  feedback_first: 'Give the family feedback first. Write it down, with the day you told them.',
  tell_family_first: 'Tell the family what you keep about their child before keeping it for longer than a year.',
  academy_prospects_look_again: "That's after this record is deleted. Choose an earlier day, or keep the record for longer first.",
  early_years_off: 'Names of children this young are switched off. The head of academy can switch them on in Settings.',
  early_parent_first: "A parent or carer needs to agree before a young child's name is kept.",
  early_no_trial: 'Children this young can come to open sessions. There are no trials or signings at this age.',
  early_no_judging: 'At this age, write what you saw in words. No marks and no trials.',
  scout_not_cleared: 'This scout has checks missing or out of date. Finish them in Scouts first.',
  not_a_scout: 'Give them the scout role in Settings first.',
  check_in_future: "A check can't be dated in the future.",
  academy_open_sessions_counts: "The numbers don't add up. Check how many came.",
  academy_open_sessions_ages: 'The oldest age needs to be the same as or above the youngest.',
  squad_not_in_club: 'That team belongs to another club.',
  academy_team_details: 'Give the team a name, an age group and how many play a side.',
  academy_team_name_taken: 'Your academy already has a team with that name.',
  fixture_details: 'Each fixture needs a day and an opponent or a name. Check that nothing is too long.',
  call_up_own_squad: 'That is already their main squad.',
  call_up_other_academy: "This player can't go to that team. Whoever leads the academy chooses, in Teams, which club teams players can go up to and from what age.",
  pathway_own_squad: 'That team is already in the academy, so its coach can ask for players without this.',
  call_up_past: 'That day has gone.',
  call_up_play_down: "They are too old for this squad's age group, so they can't play until playing down is approved. Record the approval in Growth and load.",
  call_up_answered: 'Somebody has already answered this one.',
  call_up_played: 'They have minutes recorded in this match, so the call-up stays.',
  year_move_day: 'Choose today or a day in the next year.',
  year_move_closed: 'This has already happened, or was cancelled. Look at it again.',
  year_move_squad: 'Choose one of the academy\'s squads.',
  year_move_undecided: 'Somebody still needs a decision. New players may have joined since you started.',
  already_has_academy: 'This club already has an academy.',
  reference_needed: 'Add the reference first.',
  no_account: 'Nobody has an account with that email. Ask them to sign up first, then add them here.',
  name_needed: 'Give the academy a name.',
  concussion_14_days: 'After a concussion, full training needs 14 days with no symptoms at rest. Record the first day without symptoms.',
  concussion_21_days: 'After a concussion, no matches before day 21, and only after 14 days with no symptoms.',
  concussion_dates: 'The first day without symptoms needs to be after the injury and no later than today.',
  concussion_fixed: "A concussion's type can't be changed, and its date can't be moved back.",
  practice_day_range: 'Choose a day in the last two weeks.',
  practice_too_long: "That's more than ten hours in one day. Check the minutes.",
  training_day_range: 'Choose a day in the last two months.',
  group_needs_players: 'Choose at least one player.',
  group_in_past: 'Choose today or a later day.',
  owner_not_staff: "That person doesn't work in the academy any more. Choose someone else.",
  answer_needed: 'Write an answer first.',
  test_incomplete: 'Choose a test, a day that has happened, and at least one result.',
  academy_curriculum_once: "That's already on this age group's list.",
  view_given: "Another coach has given their view, so yours can't be changed now. Add what has changed to what you agree.",
  view_incomplete: "Answer every part. If you haven't seen enough of one, say so.",
  academy_exams_dates: 'The last day needs to be on or after the first, and within 60 days of it.',
  academy_mind_focus_one: 'This player already has a skill. Finish it before starting another.',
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
  birth_dates_differ: 'The two teams have different birth dates for this player. Ask the team with the wrong one to correct it, then try again.',
  same_team: 'Those are two players in one team, so they stay separate.',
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
