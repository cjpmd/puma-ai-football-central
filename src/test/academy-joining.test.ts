import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { joiningDb, remindedText } from '@/lib/academy/db/joining';
import { contactsOf, healthText, joiningSummary, leftOf, mostUrgent, onlyToCheck, telLink, treatmentText, type Joiner, type JoiningRow } from '@/lib/academy/joining';
import { accessFrom, areasFor } from '@/lib/academy/rules';
import { doMedia, showMedia } from '@/lib/media-phone.server';

const answers = { born: '2014-02-01', wrong: null, oneName: null, oneWho: null, onePhone: null, twoName: null, twoWho: null, twoPhone: null, conditions: null, treatment: null, dietary: null, treatmentOk: null, myName: 'Mum Sample', myPhone: '07700 900123',
  permissions: [{ kind: 'photos', state: 'waiting', mine: null }], kit: [{ name: 'Shirt', sizes: ['S', 'M'], size: null }, { name: 'Boots', sizes: [], size: '4' }], documents: [{ id: '00000000-0000-4000-8000-000000000090', title: 'Code of conduct', body: 'Read it', link: 'https://x.test/a.pdf', agreed: false }] };
const player = '00000000-0000-4000-8000-000000000050';
const joiner = (over: Partial<Joiner> = {}): Joiner => ({ player, name: 'Sam Sample', teamId: 't', team: 'U13s', academy: 'Academy', self: false, mayAnswer: true,
  parts: [{ part: 'details', state: 'todo' }, { part: 'contacts', state: 'todo' }, { part: 'health', state: 'check' }, { part: 'permission', state: 'done' }, { part: 'kit', state: 'todo' }, { part: 'documents', state: 'todo' }], answers: answers as Joiner['answers'], ...over });
const row = (name: string, missing: JoiningRow['missing'], over: Partial<JoiningRow> = {}): JoiningRow => ({ player: name, name, teamId: 't', team: 'U13s', linked: true, missing, toCheck: [], wrong: null, remindedAt: null, mayOpen: true, ...over });
const client = (data: unknown) => { const rpc = vi.fn(async (_name: string, _args?: unknown) => ({ data, error: null })); return { rpc, supabase: { rpc } as never }; };

describe('what is left', () => {
  it('asks nobody who cannot answer', () => {
    expect(leftOf(joiner())).toEqual(['details', 'contacts', 'health', 'kit', 'documents']);
    expect(leftOf(joiner({ mayAnswer: false }))).toEqual([]);
  });
  it('offers "nothing has changed" only when nothing was missed', () => {
    expect(onlyToCheck(joiner())).toBe(false);
    expect(onlyToCheck({ parts: [{ part: 'health', state: 'check' }, { part: 'kit', state: 'done' }] })).toBe(true);
    expect(onlyToCheck({ parts: [{ part: 'kit', state: 'done' }] })).toBe(false);
  });
});

describe("the staff's list", () => {
  it('puts a player with nobody to call first', () => {
    expect(mostUrgent([row('Done', []), row('Kit', ['kit', 'health', 'documents']), row('None', ['contacts'])]).map((entry) => entry.name)).toEqual(['None', 'Kit', 'Done']);
  });
  it('reminds only families who are on Origin and have something to do', () => {
    expect(joiningSummary([row('a', []), row('b', ['contacts']), row('c', ['contacts'], { linked: false }), row('d', [], { toCheck: ['kit'] })])).toEqual({ finished: 1, people: 4, noContact: 2, unlinked: 1, canRemind: 2 });
  });
  it('never reads silence about health as "nothing"', () => {
    expect(healthText({ conditions: null, healthAt: null })).toContain('ask them');
    expect(healthText({ conditions: null, healthAt: '2027-01-01' })).toContain('nothing to tell');
    expect(treatmentText({ treatmentOk: null })).toContain('not answered');
  });
  it('lists people who can be rung', () => {
    expect(contactsOf({ oneName: 'Mum', oneWho: null, onePhone: '07700 900123', twoName: 'Gran', twoWho: null, twoPhone: null })).toEqual([{ name: 'Mum', who: null, phone: '07700 900123' }]);
    expect(telLink('+44 (0)7700 900-123')).toBe('tel:+4407700900123');
  });
  it('is open to those who run or look after a squad, and not to scouts or analysts', () => {
    for (const roles of [['academy_admin'], ['academy_coach'], ['physio'], ['academy_welfare_officer']]) expect(areasFor(accessFrom(roles, false, false))).toContain('joining');
    for (const roles of [['scout'], ['analyst'], ['nutritionist']]) expect(areasFor(accessFrom(roles, false, false))).not.toContain('joining');
  });
});

describe('reminders', () => {
  const sending = (data: unknown, error: unknown = null) => { const rpc = vi.fn(async () => ({ data: null, error: null })); return { rpc, db: joiningDb({ rpc, functions: { invoke: async () => ({ data, error }) } } as never) }; };
  it('notes one only when it reached somebody', async () => {
    const sent = sending({ sent: 2 });
    expect(await sent.db.remindJoining(['a', 'b'])).toBe(4);
    expect(sent.rpc).toHaveBeenCalledTimes(2);
    const none = sending({ sent: 0 });
    expect(await none.db.remindJoining(['a'])).toBe(0);
    const failed = sending(null, new Error('x'));
    expect(await failed.db.remindJoining(['a'])).toBeNull();
    expect(none.rpc.mock.calls.length + failed.rpc.mock.calls.length).toBe(0);
    expect(remindedText(null)).toContain("didn't go");
  });
  it('says nothing about a child or their health in the alert', () => {
    const code = readFileSync(path.resolve(__dirname, '../../supabase/functions/send-push-notification/index.ts'), 'utf8');
    expect(code).toContain("body = 'There are a few things to finish or check for your player.'");
  });
});

describe('the form on the phone', () => {
  const asking = (data: unknown) => { const made = client(data); return { ...made, asking: { supabase: made.supabase, userId: 'u', today: '2027-01-01' } }; };
  it('starts from what is known and offers only what it can do', async () => {
    const shown = await showMedia(asking([joiner()]).asking, 'joining', null);
    const rows = shown.sections.flatMap((entry) => entry.rows);
    const contacts = rows.find((entry) => entry.key === 'contacts')!.buttons[0]!.form!;
    expect(contacts.fields.find((field) => field.key === 'onePhone')!.value).toBe('07700 900123');
    expect(rows.find((entry) => entry.key === 'kit')!.buttons[0]!.form!.fields.map((field) => field.key)).toEqual(['k:Shirt', 'k:Boots']);
    const actions = rows.flatMap((entry) => entry.buttons).map((button) => button.form?.action ?? button.act?.action).filter((action) => !!action);
    for (const action of actions) await expect(doMedia(asking(null).asking, action!, {})).rejects.toThrow(/missing or too long/);
  });
  it('keeps an allergy even if "nothing" is ticked too', async () => {
    const made = asking(null);
    await doMedia(made.asking, 'joining_health', { player, conditions: 'Nut allergy', nothing: 'yes', urgent: 'no' });
    expect(made.rpc).toHaveBeenCalledWith('save_joining', { p_player: player, p_part: 'health', p_answers: expect.objectContaining({ conditions: 'Nut allergy', nothing: false, treatmentOk: false }) });
  });
  it('sends kit sizes by the name of the kit, and nothing else', async () => {
    const made = asking(null);
    await doMedia(made.asking, 'joining_kit', { player, 'k:Shirt': 'M', other: 'x' });
    expect(made.rpc).toHaveBeenCalledWith('save_joining', { p_player: player, p_part: 'kit', p_answers: { Shirt: 'M' } });
  });
  it('tells a player under 18 that a parent does it', async () => {
    const shown = await showMedia(asking([joiner({ self: true, mayAnswer: false, answers: null })]).asking, 'joining', player);
    expect(shown.sections[0]!.empty).toContain('Your parent or carer');
  });
});
