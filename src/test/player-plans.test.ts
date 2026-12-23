import { describe, expect, it } from 'vitest';

import { findDrills, subjectsOf } from '@/components/training/drill-library/useDrillLibrary';
import type { DrillWithRelations } from '@/components/training/drill-library/types';
import { deletePlan, inOrder, loadPlayerPlans, planEnd, putPlanAway, sessionOrder, standing, type PlanSession, type PlayerPlan } from '@/lib/player-plans';

const session = (id: string, x: Partial<PlanSession> = {}): PlanSession => ({
  id, title: id, description: null, plannedDate: null, weekday: null, minutes: 20, location: 'home', drills: [], doneOn: null, ...x,
});
const plan = (sessions: PlanSession[]): PlayerPlan => ({
  id: 'p', playerId: 'a', title: 'Plan', objective: null, setBy: 'coach', coachId: null, startDate: '2026-12-01', endDate: '2026-12-28', weeklySessions: 2, focusAreas: [], sessions,
});
const drill = (name: string, tag: string) => ({ id: name, name, description: null, tags: [{ id: tag, name: tag, color: '#fff' }], drill_media: [] }) as unknown as DrillWithRelations;

/** A database client that answers every query the same way. */
const client = (answer: unknown): any => {
  const chain: any = new Proxy(() => chain, {
    get: (_t, key) => (key === 'then' ? (done: (value: unknown) => void) => done(answer) : () => chain),
    apply: () => chain,
  });
  return { from: () => chain };
};

describe('player plans', () => {
  it('puts dated sessions first, then weekdays from Monday to Sunday', () => {
    const list = [session('sun', { weekday: 0 }), session('mon', { weekday: 1 }), session('late', { plannedDate: '2026-12-20' }), session('early', { plannedDate: '2026-12-02' })];
    expect(list.sort(sessionOrder).map((s) => s.id)).toEqual(['early', 'late', 'mon', 'sun']);
  });

  it('offers the first session that is not done', () => {
    const { next, later, done } = inOrder([session('a', { doneOn: '2026-12-02' }), session('b'), session('c')]);
    expect([next?.id, later.map((s) => s.id), done.map((s) => s.id)]).toEqual(['b', ['c'], ['a']]);
  });

  it('counts progress only from sessions that were done', () => {
    const now = standing([plan([session('a', { doneOn: '2026-12-02' }), session('b', { doneOn: '2026-12-05' }), session('c')])]);
    expect(now).toMatchObject({ done: 2, total: 3, percent: 67, lastDone: '2026-12-05' });
    expect(now.next?.id).toBe('c');
    expect(standing([])).toEqual({ done: 0, total: 0, percent: 0, next: null, lastDone: null });
  });

  it('ends a plan on the last day of its last week, across a new year', () => {
    expect(planEnd('2026-12-23', 4)).toBe('2027-01-19');
  });

  it('counts a session as done only for the player whose plan it is', async () => {
    const row = {
      id: 'p', player_id: 'a', title: 'Plan', objective_text: ' ', plan_type: 'coach', coach_id: null, start_date: '2026-12-01', end_date: '2026-12-28', weekly_sessions: 2, focus_areas: null,
      individual_training_sessions: [
        { id: 's', title: 'S', description: null, planned_date: '2026-12-02', day_of_week: 3, target_duration_minutes: 20, location: null, session_order: 1, individual_session_drills: [], individual_session_completions: [{ player_id: 'b', completed: true, completed_date: '2026-12-02' }] },
      ],
    };
    const [loaded] = await loadPlayerPlans(client({ data: [row], error: null }), ['a']);
    expect(loaded?.objective).toBeNull();
    expect(loaded?.sessions[0]?.doneOn).toBeNull();
  });

  it('says so when the database changed nothing, instead of reporting success', async () => {
    expect(await deletePlan(client({ data: [], error: null }), 'p')).toBe(false);
    expect(await putPlanAway(client({ data: [], error: null }), 'p')).toBe(false);
    expect(await deletePlan(client({ data: [{ id: 'p' }], error: null }), 'p')).toBe(true);
  });
});

describe('finding drills', () => {
  const drills = [drill('Wall passes', 'Passing'), drill('Rondo', 'Passing'), drill('Turn and shoot', 'Finishing')];
  it('needs every word, in the name or the subject', () => {
    expect(findDrills(drills, 'passing wall', null).map((d) => d.name)).toEqual(['Wall passes']);
    expect(findDrills(drills, '', 'Finishing').map((d) => d.name)).toEqual(['Turn and shoot']);
  });
  it('lists each subject once', () => {
    expect(subjectsOf(drills).map((t) => t.name)).toEqual(['Finishing', 'Passing']);
  });
});
