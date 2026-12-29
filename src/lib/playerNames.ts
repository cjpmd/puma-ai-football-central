import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import type { NameDisplayOption } from '@/types/team';
import { DEFAULT_NAME_DISPLAY, formatPlayerName, nameDisplayOf, squadNames } from '@/utils/nameUtils';

/**
 * The three ways the website shows a player's name.
 *
 * `shownName(player)` is for nearly everything: the first name, with one more initial when two in a squad share it.
 * `pickedName(player)` is for picking a team, its line-up and Game Day: the form the player's own team chose in its
 * settings, which starts as first names too. `wholeName(player)` is for a player's own profile and their family's pages.
 *
 * AuthContext tells this module about the signed-in person's teams as they load. `player.name` itself is kept for
 * forms that change it, searching, sorting and saving.
 */

interface Entry {
  full: string;
  teamId: string;
  shown: string;
  picked: string;
}

const options = new Map<string, NameDisplayOption>();
const squads = new Map<string, { id: string; name: string }[]>();
const players = new Map<string, Entry>();
let viewedTeamId: string | null = null;

const arrange = (teamId: string) => {
  const squad = squads.get(teamId);
  if (!squad) return;
  const names = squadNames(squad, DEFAULT_NAME_DISPLAY);
  const picked = squadNames(squad, options.get(teamId) ?? DEFAULT_NAME_DISPLAY);
  for (const { id, name } of squad) players.set(id, { full: name.trim(), teamId, shown: names.get(id)!, picked: picked.get(id)! });
};

/** One team's choice, when it is loaded or changed in its settings. */
export const setTeamNameDisplay = (teamId: string, stored: unknown) => {
  options.set(teamId, nameDisplayOf(stored));
  arrange(teamId);
};

/** The team on screen: its choice covers names that come without a team of their own. */
export const setViewedTeam = (teamId: string | null) => {
  viewedTeamId = teamId;
};

/** Takes in the squads of these teams, so that players who would read the same are told apart. */
export const setSquads = (rows: readonly { id: string; name: string; team_id: string; status?: string | null }[]) => {
  const byTeam = new Map<string, { id: string; name: string }[]>();
  for (const row of rows) {
    if (row.status === 'left' || row.status === 'inactive') continue;
    byTeam.set(row.team_id, [...(byTeam.get(row.team_id) ?? []), { id: row.id, name: row.name }]);
  }
  for (const [teamId, squad] of byTeam) {
    squads.set(teamId, squad);
    arrange(teamId);
  }
};

const PAGE = 1000;

/** Reads the squads of the signed-in person's teams. Without them names still follow the setting; only twins look alike. */
export const loadSquads = async (teamIds: string[]): Promise<void> => {
  if (teamIds.length === 0) return;
  const rows: Parameters<typeof setSquads>[0][number][] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('players')
      .select('id, name, team_id, status')
      .in('team_id', teamIds)
      .order('team_id')
      .order('id')
      .range(from, from + PAGE - 1);
    if (error) {
      logger.error('Squad names could not be loaded:', error);
      return;
    }
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  setSquads(rows);
};

export interface NamedPlayer {
  id?: string | null | undefined;
  name?: string | null | undefined;
  team_id?: string | null | undefined;
  teamId?: string | null | undefined;
  team?: { id?: string | null | undefined } | null | undefined;
}

/** A player's name as people should see it; `fallback` when there is no player or no name. */
export const shownName = (player: NamedPlayer | null | undefined, fallback = 'Unknown'): string => {
  const full = player?.name?.trim();
  if (!full) return fallback;
  const known = player?.id ? players.get(player.id) : undefined;
  // A name changed since the squads were loaded is formatted afresh.
  return known && known.full === full ? known.shown : formatPlayerName(full);
};

/** The first name and surname, for the player's own profile and for their family. */
export const wholeName = (player: NamedPlayer | null | undefined, fallback = 'Unknown'): string => {
  const full = player?.name?.trim();
  return full ? formatPlayerName(full, 'fullName') : fallback;
};

/** A player's name where a team is picked, in the line-up and on Game Day: the form their team chose. */
export const pickedName = (player: NamedPlayer | null | undefined, fallback = 'Unknown'): string => {
  const full = player?.name?.trim();
  if (!full) return fallback;
  const known = player?.id ? players.get(player.id) : undefined;
  if (known && known.full === full) return known.picked;
  const teamId = player?.team_id ?? player?.teamId ?? player?.team?.id ?? known?.teamId ?? viewedTeamId;
  return formatPlayerName(full, (teamId && options.get(teamId)) || DEFAULT_NAME_DISPLAY);
};
