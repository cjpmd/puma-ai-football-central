import { describe, expect, it } from 'vitest';
import { accessFrom, areasFor } from '@/lib/academy/rules';
import { hoursEach, injuryText, noticeWaits, readSquad, reportCsv, startsTicked, stillToHear, weekOf, weeksFrom, weeksOf, whoWent, type SquadReport } from '@/lib/academy/weeks';

const session = (id: string, day: string, topics: string[] = []) => ({ id, teamId: 't', title: 'Training', day, startTime: null, topics });

describe('who came', () => {
  it('ticks everyone except a no, until a register has been saved', () => {
    expect([{ came: null, reply: null }, { came: null, reply: 'going' }, { came: null, reply: 'not_going' }, { came: false, reply: 'going' }, { came: true, reply: 'not_going' }].map((player) => startsTicked(player as never))).toEqual([true, true, false, false, true]);
  });
  it('lets a register beat a reply, and leaves sessions without one alone', () => {
    const said = [{ eventId: 'a', playerId: '1' }, { eventId: 'a', playerId: '2' }, { eventId: 'b', playerId: '1' }];
    const went = whoWent(said, [{ event_id: 'a', player_id: '1', came: false }, { event_id: 'a', player_id: '2', came: true }, { event_id: 'a', player_id: '3', came: true }]);
    expect(went.map((row) => row.eventId + row.playerId).sort()).toEqual(['a2', 'a3', 'b1']);
  });
});

describe('weeks', () => {
  it('starts on a Monday, across a year and a clock change', () => {
    expect(['2027-01-01', '2027-01-03', '2027-01-04', '2027-03-28'].map(weekOf)).toEqual(['2026-12-28', '2026-12-28', '2027-01-04', '2027-03-22']);
    expect(weeksFrom('2027-03-24', 3)).toEqual(['2027-03-22', '2027-03-29', '2027-04-05']);
  });
  it('compares what was planned with what sessions that have happened covered', () => {
    const [week] = weeksOf(['2027-01-04'], [{ teamId: 't', weekOn: '2027-01-04', focus: 'Press', topics: ['x', 'y'] }], [session('1', '2027-01-05', ['x', 'z']), session('2', '2027-01-07', ['y']), session('3', '2027-01-12', ['q'])], '2027-01-06');
    expect(week).toMatchObject({ focus: 'Press', planned: [{ id: 'x', done: true }, { id: 'y', done: false }], extra: ['z'] });
    expect(week!.sessions.map((entry) => entry.id)).toEqual(['1', '2']);
  });
});

describe('bringing in a squad', () => {
  const read = (text: string, here: { name: string; number: number }[] = []) => readSquad(text, here, '2027-01-01');
  it('reads any order of columns, two names and a two-figure year', () => {
    const { rows, problem } = read('DOB,Surname,First name,No,Position\n02/09/14,Sample,Sam,7,GK\n14 March 2014,Example,Alex,,Forward');
    expect(problem).toBeNull();
    expect(rows.map(({ name, born, number, goalkeeper, problems }) => ({ name, born, number, goalkeeper, problems }))).toEqual([
      { name: 'Sam Sample', born: '2014-09-02', number: 7, goalkeeper: true, problems: [] }, { name: 'Alex Example', born: '2014-03-14', number: null, goalkeeper: false, problems: [] },
    ]);
  });
  it('leaves out what is wrong and says why', () => {
    const { rows } = read('Name\tDate of birth\nSam\t2 Sept\nAlex\t\n\t01/01/2014\nJo\t01/01/2014\njo\t01/01/2014\nKit\t01/01/2026');
    expect(rows.map((row) => row.problems[0])).toEqual(['"2 Sept" isn\'t a full date of birth', 'No date of birth', 'No name', undefined, 'In the list twice', 'Check the date of birth']);
  });
  it('points out a name or a number already here, and still offers the player', () => {
    const { rows } = read('Name,Date of birth,Number\nSam Sample,01/01/2014,7\nAlex Example,01/02/2014,8\nJo,01/03/2014,8', [{ name: 'sam sample', number: 7 }]);
    expect(rows.map((row) => [row.number, row.notes.length, row.problems.length])).toEqual([[null, 2, 0], [8, 0, 0], [null, 1, 0]]);
  });
  it('asks for headings', () => {
    expect(read('Sam,01/01/2014').problem).toContain('headings');
    expect(read('Name,Date of birth').problem).toContain('nobody');
  });
});

describe('notices', () => {
  it('waits until it is read, or agreed to', () => {
    expect([{ readAt: null, agree: false, agreedAt: null }, { readAt: 'x', agree: false, agreedAt: null }, { readAt: 'x', agree: true, agreedAt: null }, { readAt: 'x', agree: true, agreedAt: 'x' }].map(noticeWaits)).toEqual([true, false, true, false]);
  });
  it('keeps families nobody can reach apart from those who have not looked', () => {
    const row = (key: string, linked: boolean, read: boolean, agreed = false) => ({ key, name: key, squad: null, linked, read, agreed });
    const rows = [row('a', true, true), row('b', true, false), row('c', false, false)];
    expect(stillToHear(rows, false)).toMatchObject({ waiting: [{ key: 'b' }], unlinked: [{ key: 'c' }] });
    expect(stillToHear(rows, true).waiting).toHaveLength(2);
  });
});

describe('the report', () => {
  const squad: SquadReport = { id: '1', name: 'U13', age: 13, players: 16, sessions: 8, registers: 8, came: 96, listed: 128, training_minutes: 720, two_staff: 6, matches: 4, topics: 12, covered: 9, reviewed: 16, reviewed_with_parent: 15 };
  const report = { from: '2027-01-01', to: '2027-01-28', squads: [squad], injuries: null };
  it('gives hours a week and a share', () => {
    expect(hoursEach(squad, report.from, report.to)).toBe('3.0 h');
    expect(hoursEach({ ...squad, registers: 0, training_minutes: 0 }, report.from, report.to)).toBe('None yet');
    expect(reportCsv(report)).toContain('"75%"');
  });
  it('says nothing that could point to somebody', () => {
    expect(injuryText(report)).toContain('no number is shown');
  });
});

describe('who opens them', () => {
  it('gives a coach training and notices, leaders the report, and a system administrator neither notices nor the report', () => {
    expect(areasFor(accessFrom([], true, false))).toEqual(expect.arrayContaining(['training', 'notices']));
    expect(areasFor(accessFrom([], true, false))).not.toContain('report');
    expect(areasFor(accessFrom(['academy_admin'], false, false))).toEqual(expect.arrayContaining(['notices', 'report']));
    expect(areasFor(accessFrom([], false, true))).not.toEqual(expect.arrayContaining(['report']));
    expect(areasFor(accessFrom(['physio'], false, false))).not.toContain('notices');
  });
});

describe('on the phone', () => {
  const ids = { event: '00000000-0000-4000-8000-000000000001', sam: '00000000-0000-4000-8000-000000000002', alex: '00000000-0000-4000-8000-000000000003', team: '00000000-0000-4000-8000-000000000004' };
  const register = {
    event: ids.event, team: 'U13s', title: 'Training', day: '2027-01-05', startTime: '18:00', minutes: 90, takenBy: 'A Coach', takenAt: null, staff: [],
    players: [{ id: ids.sam, name: 'Sam Sample', number: 1, squad: ids.team, came: true, why: null, reply: null }, { id: ids.alex, name: 'Alex Example', number: 2, squad: ids.team, came: false, why: 'school', reply: null }],
  };
  const saved: unknown[][] = [];
  const phone = {
    today: '2027-01-06', squad: '', academy: { id: 'a' }, access: { leads: false },
    db: {
      loadCurriculum: async () => [], loadCoachedSquads: async () => [{ id: ids.team, name: 'U13s', age: 'U13' }], loadTraining: async () => [{ ...session(ids.event, '2027-01-05'), teamId: ids.team }], loadWeeks: async () => [],
      loadRegisters: async () => [{ eventId: ids.event, minutes: 90, came: 1, listed: 2 }], loadRegister: async () => register, saveRegister: async (...args: unknown[]) => void saved.push(args),
    },
  } as never;
  it('puts this week first, with first names and a way to give reasons', async () => {
    const { weekScreens } = await import('@/lib/academy/phone/weeks');
    const shown = await weekScreens.training!(phone, null);
    expect(shown.sections[0]!.title).toBe('This week');
    const buttons = shown.sections[0]!.rows[1]!.buttons;
    expect(buttons.map((button) => button.label)).toEqual(['Change the register', 'Reasons']);
    expect(buttons[0]!.form!.fields[0]).toMatchObject({ value: ids.sam, options: [{ label: 'Sam' }, { label: 'Alex' }] });
  });
  it('keeps a reason for somebody still away, and drops it for somebody who came', async () => {
    const { weekActs } = await import('@/lib/academy/phone/weeks');
    const save = async (came: string) => weekActs.save_register.run(phone, weekActs.save_register.takes.parse({ event: ids.event, came, minutes: '75' }));
    await save(ids.sam);
    await save(`${ids.sam},${ids.alex}`);
    expect(saved).toEqual([[ids.event, 75, [ids.sam], { [ids.alex]: 'school' }, []], [ids.event, 75, [ids.sam, ids.alex], {}, []]]);
  });
});
