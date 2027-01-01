import { z } from 'zod/v4';
import { permissionWords } from '@/lib/media';
import { shownName } from '@/lib/playerNames';
import { DEFAULT_NAME_DISPLAY, squadNames } from '@/utils/nameUtils';
import { remindedText } from '../db/joining';
import { contactsOf, finished, healthText, joiningSummary, listText, mostUrgent, telLink, treatmentText, type JoiningRow } from '../joining';
import { dayText } from '../rules';
import { act, id, ids, type Act, type Phone } from './kit';
import { go, press, row, screen, section, tag, visit, words, type Screen, type ScreenName } from './screen';

/** Who has finished the joining form, and one player's answers for staff who look after them. */
type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;

/** First names, told apart within each squad. */
function namesOf(rows: JoiningRow[]): Map<string, string> {
  return new Map([...new Set(rows.map((entry) => entry.teamId))].flatMap((team) => [...squadNames(rows.filter((entry) => entry.teamId === team).map((entry) => ({ id: entry.player, name: entry.name })), DEFAULT_NAME_DISPLAY)]));
}
async function joining(phone: Phone): Promise<Screen> {
  const { academy, db } = phone;
  if (!academy.joining_enabled) return screen('Joining', [section(null, [], { empty: 'The joining form is off. The head of academy can switch it on in Settings once the data protection assessment covers it.' })]);
  const all = await db.loadJoining(academy.id);
  const teams = [...new Map(all.map((entry) => [entry.teamId, entry.team]))].map(([value, label]) => ({ value, label }));
  const team = teams.some((entry) => entry.value === phone.squad) ? phone.squad : '';
  const rows = mostUrgent(all.filter((entry) => !team || entry.teamId === team));
  const names = namesOf(all);
  const sum = joiningSummary(rows);
  const line = (entry: JoiningRow) => row(entry.player, names.get(entry.player) ?? shownName({ id: entry.player, name: entry.name }), {
    lines: [
      !team && entry.team, !entry.linked && 'No parent on Origin yet. Send them their code from Squad.', entry.missing.length > 0 && `Missing: ${listText(entry.missing)}`, entry.toCheck.length > 0 && `To check for this season: ${listText(entry.toCheck)}`,
      entry.remindedAt && !finished(entry) && `Reminded on ${dayText(entry.remindedAt)}`, entry.wrong && `The family say: ${entry.wrong}`,
    ],
    tags: [entry.missing.includes('contacts') ? tag('Nobody to call', 'bad') : finished(entry) && tag('Finished', 'good')],
    buttons: [entry.mayOpen && go('Open', 'joiner', entry.player), entry.wrong && press("I've put this right", 'joining_put_right', { id: entry.player })],
  });
  const waiting = [...new Set(rows.filter((entry) => entry.linked && !finished(entry)).map((entry) => entry.teamId))];
  return screen('Joining', [
    section('Still to finish', rows.filter((entry) => !finished(entry) || entry.wrong).map(line), { empty: rows.length ? 'Everyone has finished.' : 'No players to show.' }),
    rows.some((entry) => finished(entry) && !entry.wrong) && section('Finished', rows.filter((entry) => finished(entry) && !entry.wrong).map(line)),
  ], {
    detail: words(`${sum.finished} of ${sum.people} players finished`, sum.noContact > 0 && `${sum.noContact} with nobody to call`),
    squads: teams.length > 1 ? { squads: [{ value: '', label: 'Every squad' }, ...teams], squad: team } : { squads: [], squad: '' },
    buttons: [waiting.length > 0 && press('Remind families', 'joining_remind', { teams: waiting.join(',') }, { tone: 'main', confirm: "Send an alert to everyone who hasn't finished?" })],
  });
}
async function joiner(phone: Phone, thing: string | null): Promise<Screen> {
  const found = (await phone.db.loadJoining(phone.academy.id)).find((entry) => entry.player === thing);
  if (!found?.mayOpen) throw new Error('not_allowed');
  const card = await phone.db.loadJoiningCard(found.player);
  const people = contactsOf(card);
  return screen(shownName({ id: found.player, name: found.name }), [
    section('Who to call', people.map((person, at) => row(`c${at}`, person.name, { lines: [words(person.who, person.phone)], buttons: [visit('Call', telLink(person.phone))] })), { empty: 'Nobody yet. Ask the family.' }),
    section('Health and food', [row('health', healthText(card), { lines: [card.treatment && `What to do: ${card.treatment}`, card.dietary && `Food: ${card.dietary}`, treatmentText(card), card.healthAt && `Checked by the family on ${dayText(card.healthAt, true)}`] })]),
    section('Permission', card.permissions.map(({ kind, state }) => row(kind, permissionWords[kind].title, { tags: [state === 'yes' ? tag('Yes', 'good') : state === 'no' ? tag('No', 'bad') : tag('Not answered', 'warn')] }))),
    card.adults.length > 0 && section('Parents and carers on Origin', card.adults.map((person, at) => row(`a${at}`, person.name, { lines: [person.email] }))),
  ], { detail: found.team });
}
export const joiningScreens: Screens = { joining, joiner };
export const joiningActs: Record<string, Act> = {
  joining_remind: act(z.object({ teams: ids }), async ({ db }, input) => remindedText(await db.remindJoining(input.teams))),
  joining_put_right: act(z.object({ id }), async ({ db }, input) => { await db.putRight(input.id); return 'Cleared'; }),
};
