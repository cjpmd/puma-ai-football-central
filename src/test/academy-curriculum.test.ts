import { describe, expect, it } from 'vitest';
import { sessionsToShow } from '@/lib/academy/phone/curriculum';
import { availabilityLabel, byAvailability, concussionSteps, injuryHistory, injuryParts, injuryTypes, lookAgainText, REPEAT_DAYS, repeatText, samePlaceBefore, stageOf, steps } from '@/lib/academy/care';
import { checkLines, checksDue, checksNote, checksSummary, checksToDo, type StaffChecks } from '@/lib/academy/checks';
import { coverageOf, differenceIn, listFor, newTitles, viewAnswerLabel, type Topic, type TrainingSession, type ViewAnswers } from '@/lib/academy/curriculum';
import { accessFrom, addDays, areasFor, CORNERS, problemText } from '@/lib/academy/rules';

const today = '2026-12-30';
const topic = (id: string, extra: Partial<Topic> = {}): Topic => ({ id, age_group: 'U13', corner: 'technical', title: id, detail: null, archived_at: null, ...extra });
const session = (day: string, ...topics: string[]): TrainingSession => ({ id: day, teamId: 't', title: 'Training', day, startTime: null, topics });

describe('the curriculum', () => {
  it("shows one age group's list by part of the game, without what was taken off", () => {
    const all = [topic('b', { corner: 'social' }), topic('z'), topic('a'), topic('old', { archived_at: 'x' }), topic('other', { age_group: 'U14' })];
    expect(listFor(all, 'U13').map((entry) => entry.id)).toEqual(['a', 'z', 'b']);
    expect(listFor(all, null)).toEqual([]);
  });
  it('counts sessions that have happened, and never one still to come', () => {
    const [turning, pressing, resting] = coverageOf([topic('turning'), topic('pressing'), topic('resting')], [session('2026-12-01', 'turning'), session(today, 'turning'), session('2027-01-05', 'pressing'), session('2026-11-17', 'resting')], today);
    expect(turning).toMatchObject({ sessions: 2, last: today, state: 'recent' });
    expect(pressing).toMatchObject({ sessions: 0, last: null, state: 'never' });
    expect(resting).toMatchObject({ sessions: 1, state: 'a_while' });
    expect(coverageOf([topic('edge')], [session('2026-11-18', 'edge')], today)[0]!.state).toBe('recent');
  });
  it('reads a pasted list, bullets and all, and leaves out what is there already', () => {
    expect(newTitles('- Turning\n2. Pressing\n\n  turning \n1v1 defending\n4-3-3 shape\nPassing', [{ title: 'passing' }])).toEqual(['Turning', 'Pressing', '1v1 defending', '4-3-3 shape']);
  });
});

describe("coaches' separate views", () => {
  const view = (technical: ViewAnswers['technical']) => ({ answers: { technical, tactical: 'coming', physical: 'not_seen', psychological: 'coming', social: 'strength' } as ViewAnswers });
  it('says where they differ, and leaves out someone who has not seen enough', () => {
    expect(differenceIn('technical', [view('now'), view('strength')])).toBe('far');
    expect(differenceIn('technical', [view('now'), view('coming')])).toBe('slightly');
    expect(differenceIn('technical', [view('coming'), view('coming')])).toBeNull();
    expect(differenceIn('technical', [view('now'), view('not_seen')])).toBeNull();
    expect(differenceIn('technical', [view('now')])).toBeNull();
  });
  it('answers in words, with no number to add up', () => {
    expect(Object.values(viewAnswerLabel).join(' ')).not.toMatch(/\d/);
    expect(CORNERS).toHaveLength(5);
  });
});

describe('staff checks', () => {
  const scotland = { background_check: 'PVG membership', wellbeing_years: 3, policy_yearly: true, first_aid_needed: false };
  const england = { background_check: 'enhanced DBS check', wellbeing_years: null, policy_yearly: false, first_aid_needed: true };
  const none: StaffChecks = { background_on: null, background_again_on: null, references_on: null, wellbeing_on: null, policy_on: null, first_aid_until: null, licence: null, licence_until: null };
  const full: StaffChecks = { ...none, background_on: '2025-01-10', references_on: '2025-01-10', wellbeing_on: '2025-01-10', policy_on: '2026-08-01' };
  const state = (row: StaffChecks, book: typeof scotland | typeof england, coaches = true) => Object.fromEntries(checkLines({ ...row, coaches }, book, today).map((line) => [line.key, line.state]));
  it("asks for what each nation's rulebook asks, and nothing it has no rule for", () => {
    expect(state(none, scotland)).toEqual({ background: 'missing', references: 'missing', wellbeing: 'missing', policy: 'missing', first_aid: 'not_asked', licence: 'not_asked' });
    expect(state(none, england)).toMatchObject({ policy: 'not_asked', first_aid: 'missing' });
    expect(state(none, england, false)['first_aid']).toBe('not_asked');
    expect(checkLines({ ...none, coaches: true }, england, today)[0]!.label).toBe('Enhanced DBS check');
  });
  it('knows when each runs out, on the right side of the day', () => {
    expect(state(full, scotland)).toMatchObject({ background: 'ok', wellbeing: 'ok', policy: 'ok' });
    expect(state({ ...full, wellbeing_on: '2023-12-29' }, scotland)['wellbeing']).toBe('over');
    expect(state({ ...full, wellbeing_on: '2023-12-30' }, scotland)['wellbeing']).toBe('soon');
    expect(state({ ...full, wellbeing_on: '2015-01-01' }, england)['wellbeing']).toBe('ok');
    expect(state({ ...full, policy_on: '2025-12-29' }, scotland)['policy']).toBe('over');
    expect(state({ ...full, background_again_on: '2027-02-11' }, scotland)['background']).toBe('ok');
    expect(state({ ...full, background_again_on: '2027-02-10' }, scotland)['background']).toBe('soon');
    expect(state({ ...full, first_aid_until: '2026-12-29' }, scotland)['first_aid']).toBe('over');
  });
  it('puts what has run out before what is missing, and says it in one tag', () => {
    const lines = checkLines({ ...full, references_on: null, policy_on: '2025-01-01', licence: 'UEFA C', licence_until: '2027-01-10', coaches: true }, scotland, today);
    expect(checksDue(lines).map((line) => line.key)).toEqual(['policy', 'references', 'licence']);
    expect(lines.at(-1)!.text).toBe('UEFA C. Until 10 January 2027');
    expect(checksSummary(lines)).toEqual({ text: '2 to sort out', tone: 'bad' });
    expect(checksSummary(checkLines({ ...full, coaches: true }, scotland, today)).text).toBe('Up to date');
  });
  it('reminds leaders about everyone, and others only about their own running out', () => {
    const rows = [{ ...none, user_id: 'a', coaches: true }, { ...full, user_id: 'b', coaches: true, wellbeing_on: '2024-01-10' }];
    expect(checksToDo(rows, scotland, today, 'x', true)).toEqual({ staff: 2, mine: 0 });
    expect(checksToDo([rows[1]!], scotland, today, 'b', false)).toEqual({ staff: 0, mine: 1 });
    expect(checksToDo([rows[0]!], scotland, today, 'a', false)).toEqual({ staff: 0, mine: 0 });
  });
  it('says plainly where no rule was found', () => {
    expect(checksNote(england)).toMatch(/haven't found a rule/);
    expect(checksNote(scotland)).toMatch(/after 3 years/);
  });
});

describe('an injury in the same place', () => {
  const past = (body_part: string, resolved_at: string | null, player_id = 'p') => ({ player_id, body_part, injury_type: 'Muscle strain', injury_date: '2026-09-01', resolved_at });
  const now = { player_id: 'p', body_part: 'Hamstring', injury_date: '2026-12-10' };
  it('counts eight weeks from coming back, for the same player and part', () => {
    expect(samePlaceBefore(now, [past('Hamstring', `${addDays('2026-12-10', -REPEAT_DAYS)}T12:00:00Z`)])?.backOn).toBe('2026-10-15');
    expect(samePlaceBefore(now, [past('Hamstring', '2026-10-14T12:00:00Z')])).toBeNull();
    expect(samePlaceBefore(now, [past('Knee', '2026-12-01T12:00:00Z'), past('Hamstring', '2026-12-01T12:00:00Z', 'someone else'), past('Hamstring', null), past('Hamstring', '2026-12-20T12:00:00Z')])).toBeNull();
    expect(samePlaceBefore({ ...now, body_part: 'Other' }, [past('Other', '2026-12-01T12:00:00Z')])).toBeNull();
  });
  it('uses the latest, and asks for a look rather than predicting anything', () => {
    const before = samePlaceBefore(now, [past('Hamstring', '2026-11-01T12:00:00Z'), past('Hamstring', '2026-12-01T12:00:00Z')])!;
    expect(before.backOn).toBe('2026-12-01');
    expect(repeatText(before)).toMatch(/1 December/);
    expect(repeatText(before)).not.toMatch(/risk|likely|predict/i);
  });
});

describe("a player's injuries", () => {
  const injury = (id: string, day: string, resolved: string | null, part = 'Hamstring') => ({ id, player_id: 'p', body_part: part, injury_type: 'Muscle strain', injury_date: day, resolved_at: resolved, rtp_phase: 1, notes: null });
  it('keeps those they have now apart from those they came back from, newest first', () => {
    const { now, before } = injuryHistory([injury('old', '2025-03-01', '2025-03-11T12:00:00Z', 'Ankle'), injury('open', '2026-12-10', null), injury('last', '2026-11-01', '2026-12-01T12:00:00Z')]);
    expect(now.map((entry) => entry.id)).toEqual(['open']);
    expect(now[0]!.repeat).toMatch(/1 December/);
    expect(before.map((entry) => entry.id)).toEqual(['last', 'old']);
    expect(before[1]).toMatchObject({ title: 'Ankle, muscle strain', when: '1 March 2025. Back playing 11 March 2025, after 10 days', step: null, repeat: null });
  });
  it('reaches the head as a stage and a day, in words that name no injury', () => {
    expect([0, 1, 2, 3, 4, 5].map(stageOf)).toEqual(['not_training', 'not_training', 'not_training', 'not_training', 'part_training', 'full_training']);
    const said = Object.values(availabilityLabel).join(' ').toLowerCase();
    for (const word of [...injuryParts, ...injuryTypes, ...concussionSteps.slice(0, 5), ...steps.slice(0, 5)]) expect(said).not.toContain(word.toLowerCase());
    expect(lookAgainText({ player_id: 'p', stage: 'not_training', look_again_on: null })).toMatch(/hasn't set a day/);
    const order = [['a', 'full_training', null], ['b', 'not_training', null], ['c', 'not_training', '2027-01-04']] as const;
    expect(order.map(([player_id, stage, look_again_on]) => ({ player_id, stage, look_again_on })).sort(byAvailability).map((entry) => entry.player_id)).toEqual(['c', 'b', 'a']);
  });
  it('gives that to the head alone, not an administrator or a system administrator', () => {
    expect([['head_of_academy'], ['academy_admin'], []].map((roles) => accessFrom(roles, true, true).headInPerson)).toEqual([true, false, false]);
  });
  it('is only read for a physio', () => {
    expect(accessFrom(['head_of_academy'], true, true).physio).toBe(false);
  });
});

describe('who opens them', () => {
  it('gives the curriculum to coaches and the checks to everyone who works here but a scout', () => {
    expect(areasFor(accessFrom([], true, false))).toEqual(expect.arrayContaining(['curriculum', 'checks']));
    expect(areasFor(accessFrom(['nutritionist'], false, false))).toContain('checks');
    expect(areasFor(accessFrom(['physio'], false, false))).not.toContain('curriculum');
    expect(areasFor(accessFrom([], false, true))).not.toContain('checks');
  });
  it('puts refusals into words', () => {
    expect(problemText({ message: 'view_given' })).toMatch(/can't be changed/);
    expect(problemText({ message: 'duplicate key value violates unique constraint "academy_curriculum_once"' })).toMatch(/already on/);
  });
});

describe('what Before training shows', () => {
  const at = (day: string, topics: string[] = [], startTime = '18:00') => ({ id: `${day} ${startTime}`, teamId: 't', title: 'Training', day, startTime, topics });
  const shown = (...sessions: ReturnType<typeof at>[]) => sessionsToShow(sessions, '2026-12-30').map((session) => session.id);
  it("puts today's sessions first, in order, and leaves out later ones", () => {
    expect(shown(at('2027-01-04'), at('2026-12-30', [], '19:00'), at('2026-12-30', ['a'], '10:00'))).toEqual(['2026-12-30 10:00', '2026-12-30 19:00']);
  });
  it('shows the next one when there is none today', () => {
    expect(shown(at('2027-01-11'), at('2027-01-04'))).toEqual(['2027-01-04 18:00']);
  });
  it('asks about the last one only while nobody has said what it covered', () => {
    expect(shown(at('2026-12-28'), at('2026-12-23'), at('2027-01-04'))).toEqual(['2027-01-04 18:00', '2026-12-28 18:00']);
    expect(shown(at('2026-12-28', ['a']), at('2026-12-23'))).toEqual([]);
  });
});
