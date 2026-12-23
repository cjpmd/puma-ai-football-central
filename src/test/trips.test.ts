import { describe, expect, it, vi } from 'vitest';
import { problemText } from '@/lib/academy/rules';
import { alertFamilies, alertWords, blankPlan, changeTrip, readyToShare, Trip, tripDays, tripGaps, TripPlan } from '@/lib/trips';

const person = (n: number, part: object = {}) => ({ playerId: `p${n}`, name: `Player ${n}`, squadNumber: n, room: null, going: null, repliedBy: null, repliedAt: null, passportOk: null, details: null, ...part });
const trip = (part: object = {}): Trip =>
  Trip.parse({
    id: 't', teamId: 'team', teamName: 'U14', name: 'Easter', destination: 'Rotterdam', startsOn: '2027-03-31', endsOn: '2027-04-02', abroad: true, replyBy: null,
    stayName: 'Hostel', stayAddress: null, stayPhone: '1', officerName: 'Morag', officerPhone: '2', homeContactName: 'Iain', homeContactPhone: '3', kitList: null, info: null,
    status: 'shared', runs: true, cares: true, own: [], counts: [],
    items: ['2027-03-31', '2027-04-01', '2027-04-02'].map((day) => ({ id: day, day, startsAt: '09:00:00', endsAt: null, kind: 'travel', title: 'Bus', place: null, detail: null })),
    staff: [{ id: 'a', name: 'A', job: null, firstAider: true, phone: null }, { id: 'b', name: 'B', job: null, firstAider: false, phone: null }],
    people: [person(1, { going: true, room: '12', passportOk: true }), person(2, { going: false })],
    ...part,
  });
type Db = Parameters<typeof changeTrip>[0];

describe('trips away', () => {
  it('has nothing left to do when everything is in place', () => {
    expect(tripGaps(trip())).toEqual([]);
    expect(readyToShare(trip())).toBe(true);
  });
  it('names what is missing', () => {
    const gaps = tripGaps(trip({ officerPhone: null, homeContactName: null, staff: [], items: [], people: [person(1), person(2, { going: true, passportOk: false }), person(3, { going: true, room: '4' })] })).join('\n');
    for (const words of ['wellbeing officer', 'someone at home', 'at least two members of staff', '3 days have nothing planned', '1 going without a room', '1 family has not replied', '2 going with no passport date']) expect(gaps).toContain(words);
  });
  it('cannot be shared without players or someone to call', () => {
    expect(readyToShare(trip({ people: [] }))).toBe(false);
    expect(readyToShare(trip({ officerPhone: null }))).toBe(false);
  });
  it('asks a day trip for no room', () => {
    expect(tripGaps(trip({ endsOn: '2027-03-31', stayName: null, people: [person(1, { going: true, passportOk: true })] }))).toEqual([]);
  });
  it('lists the days across the clock change and the end of a month', () => {
    expect(tripDays({ startsOn: '2027-03-27', endsOn: '2027-04-01', items: [] }).map((entry) => entry.day)).toEqual(['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01']);
  });
  it('takes a plan with the optional parts empty, and refuses one without a name', () => {
    expect(TripPlan.safeParse({ ...blankPlan('2027-04-01'), name: 'Easter', destination: 'Ayr' }).success).toBe(true);
    expect(TripPlan.safeParse(blankPlan('2027-04-01')).success).toBe(false);
  });
  it('says so when the rules quietly dropped a change', async () => {
    const select = vi.fn().mockResolvedValue({ data: [], error: null });
    const update = () => ({ eq: () => ({ select }) });
    await expect(changeTrip({ from: () => ({ update }) } as unknown as Db, 't', { kind: 'status', status: 'shared' })).rejects.toThrow('not_allowed');
  });
  it('never claims an alert that reached nobody', async () => {
    const reply = (answer: unknown) => ({ functions: { invoke: vi.fn().mockResolvedValue(answer) } }) as unknown as Db;
    expect(await alertFamilies(reply({ data: { sent: 4 }, error: null }), 't', 'changed')).toBe(4);
    expect(await alertFamilies(reply({ data: null, error: new Error('down') }), 't', 'changed')).toBeNull();
    expect(alertWords(0)).toContain('another way');
    expect(alertWords(null)).toContain("didn't go");
  });
  it('puts each refusal into words', () => {
    for (const code of ['items_outside_dates', 'team_trips_people_first', 'team_trips_length', 'already_shared', 'contact_needed', 'nobody_going', 'trip_over']) expect(problemText({ message: code })).not.toContain('Check your connection');
  });
});
