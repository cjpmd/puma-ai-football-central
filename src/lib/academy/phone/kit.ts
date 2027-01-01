import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database } from '@/integrations/supabase/types';
import { apiError } from '@/lib/api-route';
import { DEFAULT_NAME_DISPLAY, squadNames } from '@/utils/nameUtils';
import { careDb } from '../db/care';
import { curriculumDb } from '../db/curriculum';
import { coreDb, type Academy, type AcademyPlayer } from '../db/core';
import { growingDb } from '../db/growing';
import { joiningDb } from '../db/joining';
import { scoutingDb } from '../db/scouting';
import { squadsDb } from '../db/squads';
import { weeksDb } from '../db/weeks';
import { areasFor, type AcademyAccess, type Area } from '../rules';
import type { Done, Field, Screen } from './screen';

/** Who is asking, from where, and everything they may read or change. All of it runs as them, so the database's own rules hold. */
export interface Phone {
  supabase: SupabaseClient<Database>;
  userId: string;
  /** The day where the phone is. */
  today: string;
  /** The squad chosen on the screen, or empty for every squad. */
  squad: string;
  academy: Academy;
  access: AcademyAccess;
  areas: Area[];
  db: Omit<ReturnType<typeof coreDb>, 'loadPlayers'> & ReturnType<typeof careDb> & ReturnType<typeof growingDb> & ReturnType<typeof scoutingDb> & ReturnType<typeof squadsDb> & ReturnType<typeof curriculumDb> & ReturnType<typeof weeksDb> & ReturnType<typeof joiningDb>;
  /** The players this person works with, by first name. */
  players: () => Promise<Named[]>;
  myName: () => Promise<string>;
}
export type Named = AcademyPlayer & { shown: string };

export async function openPhone(supabase: SupabaseClient<Database>, userId: string, academyId: string, today: string, squad: string): Promise<Phone> {
  const { loadPlayers, ...core } = coreDb(supabase);
  const [academy, profile] = await Promise.all([core.loadAcademy(academyId).catch(noRole), supabase.from('profiles').select('name, roles').eq('id', userId).maybeSingle()]);
  if (profile.error) throw profile.error;
  const access = await core.loadAccess(academyId, userId, (profile.data?.roles ?? []).includes('global_admin'));
  let found: Promise<Named[]> | null = null;
  return {
    supabase, userId, today, squad, academy, access, areas: areasFor(access),
    db: { ...core, ...careDb(supabase), ...growingDb(supabase), ...scoutingDb(supabase), ...squadsDb(supabase), ...curriculumDb(supabase), ...weeksDb(supabase), ...joiningDb(supabase) },
    players: () => (found ??= loadPlayers(academyId).then(named)),
    myName: async () => profile.data?.name?.trim() || 'Staff',
  };
}
/** An academy the database won't show is one the person has no part in. */
function noRole(error: unknown): never {
  throw error instanceof Error && error.message === 'not_allowed' ? apiError(403, "You don't have a role in this academy.") : error;
}
export function named(players: AcademyPlayer[]): Named[] {
  const shown = new Map<string, string>();
  for (const team of new Set(players.map((player) => player.team_id))) {
    const squad = players.filter((player) => player.team_id === team);
    for (const [id, name] of squadNames(squad, DEFAULT_NAME_DISPLAY)) shown.set(id, name);
  }
  return players.map((player) => ({ ...player, shown: shown.get(player.id)! }));
}

/** The players on show, and the choice of squad when there is more than one. `every` allows all of them at once. */
export function inSquad(phone: Phone, players: Named[], every = true): { squad: Named[]; squads: Pick<Screen, 'squads' | 'squad'>; team: string; teamName: string } {
  const teams = [...new Map(players.map((player) => [player.team_id, player.teamName]))].map(([value, label]) => ({ value, label }));
  const team = teams.some((entry) => entry.value === phone.squad) ? phone.squad : every ? '' : (teams[0]?.value ?? '');
  return {
    squad: players.filter((player) => !team || player.team_id === team),
    squads: teams.length > 1 ? { squads: every ? [{ value: '', label: 'Every squad' }, ...teams] : teams, squad: team } : { squads: [], squad: '' },
    team,
    teamName: teams.find((entry) => entry.value === team)?.label ?? '',
  };
}
export const people = (players: Named[], withTeam = true): Field['options'] => players.map((player) => ({ value: player.id, label: withTeam ? `${player.shown}, ${player.teamName}` : player.shown }));
export const nameIn = (players: Named[]) => (id: string): string => players.find((player) => player.id === id)?.shown ?? 'Unknown';
/** The player with this id, among those the person works with. */
export async function onePlayer(phone: Phone, id: string | null): Promise<Named> {
  const player = (await phone.players()).find((entry) => entry.id === id);
  if (!player) throw new Error('not_allowed');
  return player;
}
export const count = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;

// What a form's answers must be. Everything arrives as words.
const trimmed = z.string().trim();
export const said = (max: number) => trimmed.min(1).max(max);
/** Null when left empty. */
export const perhaps = (max: number) => trimmed.max(max).default('').transform((value) => value || null);
export const dayAsked = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const perhapsDay = z.union([z.literal(''), dayAsked]).default('').transform((value) => value || null);
export const perhapsTime = z.union([z.literal(''), z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]).default('').transform((value) => value || null);
export const amount = trimmed.transform((value) => Number(value.replace(',', '.'))).pipe(z.number().positive());
export const perhapsAmount = trimmed.default('').transform((value) => (value ? Number(value.replace(',', '.')) : null)).pipe(z.number().nonnegative().nullable());
export const ticked = z.string().default('').transform((value) => value === 'yes');
export const ids = z.string().default('').transform((value) => value.split(',').filter(Boolean)).pipe(z.array(z.uuid()).max(300));
export const id = z.uuid();
export const perhapsId = z.union([z.literal(''), z.uuid()]).default('').transform((value) => value || null);
export const oneOf = <const T extends readonly [string, ...string[]]>(values: T) => z.enum(values);
export const perhapsOneOf = <const T extends readonly [string, ...string[]]>(values: T) => z.union([z.literal(''), z.enum(values)]).default('').transform((value) => (value || null) as T[number] | null);

export type Outcome = string | (Partial<Done> & { message: string });
export interface Act {
  takes: z.ZodType;
  run: (phone: Phone, answers: unknown) => Promise<Outcome>;
}
/** Something a screen can do. The database decides whether this person may. */
export const act = <T extends z.ZodType>(takes: T, run: (phone: Phone, answers: z.output<T>) => Promise<Outcome>): Act => ({ takes, run: run as Act['run'] });
/** A refusal in words for the person to read. */
export const refuse = (reason: string): Error => new Error(`said: ${reason}`);
