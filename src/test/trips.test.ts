import { readFileSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';
import { kindColour } from '../../expo/lib/event-kinds';
import * as phone from '../../expo/lib/trip-list';
import { problemText } from '@/lib/academy/rules';
import { alertFamilies, alertWords, blankPlan, changeTrip, inCalendar, onDay, owedOn, readyToShare, Trip, tripDays, tripGaps, TripPlan } from '@/lib/trips';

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

describe('trips among events', () => {
  const player = (part: object = {}) => ({ trip_id: 't', player_id: 'jude', name: 'Jude', going: null, may_answer: true, reply_by: null, ...part });
  const row = (part: object = {}) => ({ team_id: 'u13', starts_on: '2027-04-02', ends_on: '2027-04-05', status: 'shared', runs: true, own: [player()], ...part });
  it('asks a coach about their own child, though they run the trip', () => {
    expect(owedOn(row(), '2027-01-01').map((one) => one.name)).toEqual(['Jude']);
    expect(owedOn(row({ own: [] }), '2027-01-01')).toEqual([]);
  });
  it('stops asking once answered, over or called off, and never asks a child', () => {
    for (const part of [{ own: [player({ going: false })] }, { own: [player({ may_answer: false })] }, { status: 'cancelled' }, { status: 'draft' }]) expect(owedOn(row(part), '2027-01-01')).toEqual([]);
    expect(owedOn(row(), '2027-04-06')).toEqual([]);
  });
  it('stands on every day it lasts', () => {
    expect(['2027-04-01', '2027-04-02', '2027-04-05', '2027-04-06'].map((day) => onDay(row(), day))).toEqual([false, true, true, false]);
  });
  it('shows a calendar its own trips, a draft only to those planning it, and a called-up child\'s wherever the parent looks', () => {
    expect(inCalendar([row()], ['u13'], ['u13', 'u16'])).toHaveLength(1);
    expect(inCalendar([row()], ['u16'], ['u13', 'u16'])).toHaveLength(0);
    expect(inCalendar([row()], ['u16'], ['u16'])).toHaveLength(1);
    expect(inCalendar([row({ status: 'draft' }), row({ status: 'draft', runs: false }), row({ status: 'cancelled' })], null)).toHaveLength(1);
  });
  it('says the same on the phone, with a list saved before players were in it', () => {
    const line = { id: 't', teamId: 'u13', teamName: 'U13s', name: 'Cup', destination: 'Holland', startsOn: '2027-04-02', endsOn: '2027-04-05', status: 'shared', runs: true, waiting: 2, replyBy: null, own: [{ playerId: 'jude', name: 'Jude', going: null, mayAnswer: true }] };
    expect(phone.owedOn(line, '2027-01-01')).toHaveLength(1);
    expect(phone.owedOn(line, '2027-01-01', ['someone-else'])).toHaveLength(0);
    const { own: _own, ...older } = line;
    expect(phone.owedOn(older as typeof line, '2027-01-01')).toEqual([]);
    expect(phone.teamTrips([line], 'u16', ['u13', 'u16'])).toEqual([]);
    expect(phone.together([{ date: '2027-04-01' }, { date: '2027-04-03' }], [line], '2027-01-01').map((one) => (one.trip ? 'trip' : one.event.date))).toEqual(['2027-04-01', 'trip', '2027-04-03']);
  });
  it('uses the same colours on the phone and the website', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    for (const [kind, hex] of Object.entries(kindColour)) {
      if (kind === 'other') continue;
      const [h, s, l] = new RegExp(`--kind-${kind}: ([\\d.]+) ([\\d.]+)% ([\\d.]+)%`).exec(css)!.slice(1).map(Number) as [number, number, number];
      const part = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
      [0, 8, 4].forEach((n, at) => expect(Math.abs(part(n) - parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16)), kind).toBeLessThan(5));
    }
  });
});
