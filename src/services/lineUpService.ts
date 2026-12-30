import { supabase } from '@/integrations/supabase/client';
import { type Answer, loadAnswers } from '@/lib/event-availability';
import { logger } from '@/lib/logger';
import { type LineupLook, lookFor } from '@/lib/line-up-look';
import { pickedFor, readTeams, rowsFor, type SavedPeriod, type TeamPick } from '@/lib/line-up';
import { squadFor } from '@/lib/squad';
import type { DatabaseEvent } from '@/types/event';
import { type FormationConfig, getFormationsByFormat, startingFormation } from '@/utils/formationUtils';

export interface LineUp {
  gameFormat: string;
  minutes: number;
  formations: FormationConfig[];
  categories: { id: string; name: string }[];
  look: LineupLook;
  teams: TeamPick[];
  /** The rows there were, as "team|period", so that only those are cleared when they are taken out. */
  saved: string[];
}

export interface SquadMember {
  id: string;
  name: string;
  team_id: string | null;
  squadNumber: number;
  goalkeeper: boolean;
  answer: Answer;
  /** "green", "amber" or "red", as the staff set it. */
  fitness: string | null;
  /** The main squad of someone called up from another one. */
  fromTeam: string | null;
}

/** The teams picked for a match, and what they are picked with. */
export async function loadLineUp(event: DatabaseEvent, teamId: string): Promise<LineUp> {
  const [team, rows, squads, categories] = await Promise.all([
    supabase.from('teams').select('name, game_format, game_duration, kit_designs').eq('id', teamId).maybeSingle(),
    supabase
      .from('event_selections')
      .select('team_number, period_number, formation, duration_minutes, captain_id, performance_category_id, player_positions, substitute_players, staff_selection')
      .eq('event_id', event.id)
      .eq('team_id', teamId)
      .order('team_number')
      .order('period_number'),
    supabase.from('team_squads').select('player_id, team_number').eq('event_id', event.id).eq('team_id', teamId),
    supabase.from('performance_categories').select('id, name').eq('team_id', teamId).order('name'),
  ]);
  for (const read of [team, rows, squads, categories]) if (read.error) throw read.error;
  const gameFormat = event.game_format ?? team.data?.game_format ?? '11-a-side';
  const minutes = event.game_duration ?? team.data?.game_duration ?? 50;
  const formations = getFormationsByFormat(gameFormat as Parameters<typeof getFormationsByFormat>[0]);
  const saved = (rows.data ?? []) as SavedPeriod[];
  return {
    gameFormat,
    minutes,
    formations,
    categories: categories.data ?? [],
    look: lookFor(team.data, gameFormat, event.kit_selection ?? null),
    teams: readTeams({ rows: saved, squads: squads.data ?? [], eventTeams: event.teams, formations, startWith: startingFormation(gameFormat), minutes }),
    saved: saved.map((row) => `${row.team_number ?? 1}|${row.period_number}`),
  };
}

/** Everyone who can be picked: those asked to the match, or the whole squad when nobody was singled out, and anyone picked already. */
export async function loadPickable(teamId: string, eventId: string, picked: readonly string[]): Promise<SquadMember[]> {
  const [squad, invitations] = await Promise.all([
    squadFor(supabase, teamId, eventId),
    supabase.from('event_invitations').select('player_id').eq('event_id', eventId).eq('invitee_type', 'player').not('player_id', 'is', null),
  ]);
  if (invitations.error) throw invitations.error;
  const asked = invitations.data.flatMap((row) => row.player_id ?? []);
  const already = new Set(picked);
  const ids = [...new Set([...(asked.length > 0 ? [...asked, ...squad.from.keys()] : squad.pickable), ...picked])];
  if (ids.length === 0) return [];
  const players = await supabase.from('players').select('id, name, team_id, squad_number, type, status, availability').in('id', ids).order('squad_number').order('id');
  if (players.error) throw players.error;
  const answers = await loadAnswers(eventId, ids).catch((error: unknown) => {
    logger.warn('Replies could not be loaded:', error);
    return new Map<string, Answer>();
  });
  return players.data
    .filter((player) => player.status === 'active' || already.has(player.id))
    .map((player) => ({
      id: player.id,
      name: player.name,
      team_id: player.team_id,
      squadNumber: player.squad_number,
      goalkeeper: player.type === 'goalkeeper',
      answer: answers.get(player.id) ?? 'pending',
      fitness: player.availability,
      fromTeam: squad.from.get(player.id) ?? null,
    }));
}

/** Saves every team and period, then clears the ones taken out. Saving again after a failure is safe. */
export async function saveLineUp(input: { event: DatabaseEvent; teamId: string; userId: string; lineUp: LineUp; teams: TeamPick[]; answers: ReadonlyMap<string, Answer> }): Promise<void> {
  const { event, teamId, userId, lineUp, teams, answers } = input;
  const rows = teams.flatMap((team) => rowsFor(team, event.id, teamId, lineUp.formations));
  const written = await supabase.from('event_selections').upsert(rows, { onConflict: 'event_id,team_id,team_number,period_number', ignoreDuplicates: false }).select('id');
  if (written.error) throw written.error;
  if (written.data.length === 0) throw new Error("Only the team's staff can pick the team");

  const kept = new Set(rows.map((row) => `${row.team_number}|${row.period_number}`));
  for (const gone of lineUp.saved.filter((key) => !kept.has(key))) {
    const [number, period] = gone.split('|').map(Number) as [number, number];
    const cleared = await supabase.from('event_selections').delete().eq('event_id', event.id).eq('team_id', teamId).eq('team_number', number).eq('period_number', period);
    if (cleared.error) throw cleared.error;
  }

  // The match report and player of the match read who was in each team from here.
  const before = await supabase.from('team_squads').select('id, player_id, team_number').eq('event_id', event.id).eq('team_id', teamId);
  if (before.error) throw before.error;
  const now = new Set(teams.flatMap((team) => pickedFor(team).map((player) => `${team.number}|${player}`)));
  const had = new Set(before.data.map((row) => `${row.team_number ?? 1}|${row.player_id}`));
  const joining = teams.flatMap((team) =>
    pickedFor(team)
      .filter((player) => !had.has(`${team.number}|${player}`))
      .map((player) => ({ team_id: teamId, event_id: event.id, player_id: player, team_number: team.number, squad_role: 'player', availability_status: answers.get(player) ?? 'pending', added_by: userId })),
  );
  const leaving = before.data.filter((row) => !now.has(`${row.team_number ?? 1}|${row.player_id}`)).map((row) => row.id);
  if (joining.length > 0) {
    const added = await supabase.from('team_squads').insert(joining);
    if (added.error) throw added.error;
  }
  if (leaving.length > 0) {
    const removed = await supabase.from('team_squads').delete().in('id', leaving);
    if (removed.error) throw removed.error;
  }
  const noted = await supabase.from('events').update({ teams: teams.map((team) => String(team.number)) }).eq('id', event.id);
  if (noted.error) throw noted.error;
}
