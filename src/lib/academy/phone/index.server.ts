import { z } from 'zod/v4';
import { apiError } from '@/lib/api-route';
import { writeDraft } from '../draft.server';
import { areaGroups, areaLabel, problemText, type Area } from '../rules';
import { bodyActs, bodyScreens } from './body';
import { clubActs, clubScreens } from './club';
import { curriculumActs, curriculumScreens } from './curriculum';
import { developmentActs, developmentScreens } from './development';
import { act, id, type Act, type Phone } from './kit';
import { scoutingActs, scoutingScreens } from './scouting';
import { squadActs, squadScreens } from './squads';
import { joiningActs, joiningScreens } from './joining';
import { weekActs, weekScreens } from './weeks';
import type { Done, Screen, ScreenName } from './screen';

const screens = { ...developmentScreens, ...bodyScreens, ...clubScreens, ...scoutingScreens, ...squadScreens, ...curriculumScreens, ...weekScreens, ...joiningScreens };
export const acts: Record<string, Act> = {
  ...developmentActs, ...bodyActs, ...clubActs, ...scoutingActs, ...squadActs, ...curriculumActs, ...weekActs, ...joiningActs,
  draft_review: act(z.object({ id }), async ({ supabase }, input) => ({ message: 'Read every word before you sign', fill: await writeDraft(supabase, input.id) })),
};
/** The area whose permission opens each screen that isn't an area itself. */
const inside: Partial<Record<ScreenName, Area[]>> = {
  player: ['players', 'meeting'], passport: ['players'], review: ['players'], injury: ['injuries'], prospect: ['recruitment'], leaver: ['season', 'wellbeing'], coach: ['coaches'], agelist: ['curriculum'], notice: ['notices'], joiner: ['joining'],
  team: ['teams'], fixture: ['fixtures'], callup: ['callups'],
  visits: ['recruitment'], early: ['recruitment'], needs: ['recruitment'], scouts: ['recruitment'], balance: ['recruitment'],
};

export const menu = (phone: Phone) =>
  areaGroups.map((group) => ({ label: group.label, areas: group.areas.filter((area) => area !== 'overview' && phone.areas.includes(area)).map((area) => ({ area, label: areaLabel[area] })) })).filter((group) => group.areas.length);

/** What went wrong, for the person to read. Only the database's known refusals are put into words; the rest are logged and answered plainly. */
export function inWords(error: unknown): unknown {
  // An ApiRouteError already carries its own words.
  if (error && typeof error === 'object' && 'status' in error) return error;
  const words = problemText(error);
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  if (words.startsWith("That wasn't saved")) return error;
  return apiError(code === '42501' || words === problemText(new Error('not_allowed')) ? 403 : 400, words);
}

export async function showScreen(phone: Phone, asked: string, thing: string | null): Promise<Screen> {
  const name = asked as ScreenName;
  const draw = Object.hasOwn(screens, name) ? screens[name] : undefined;
  const needs = inside[name] ?? [name as Area];
  if (!draw || !needs.some((area) => phone.areas.includes(area))) throw apiError(403, "You don't have access to this part of the academy.");
  if (thing && !z.uuid().safeParse(thing).success) throw apiError(404, 'Not found');
  try {
    return await draw(phone, thing);
  } catch (error) {
    throw inWords(error);
  }
}
export async function doAct(phone: Phone, name: string, answers: Record<string, string>): Promise<Done> {
  const found = Object.hasOwn(acts, name) ? acts[name] : undefined;
  if (!found) throw apiError(404, "This version of the app can't do that. Update it and try again.");
  const parsed = found.takes.safeParse(answers);
  if (!parsed.success) throw apiError(400, 'Something is missing or too long. Check the form.');
  try {
    const outcome = await found.run(phone, parsed.data);
    return { show: null, fill: null, go: null, table: null, ...(typeof outcome === 'string' ? { message: outcome } : outcome) };
  } catch (error) {
    throw inWords(error);
  }
}
