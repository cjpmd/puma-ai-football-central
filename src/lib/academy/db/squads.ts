import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/integrations/supabase/types';
import { everyRow } from '@/lib/every-row';
import { loadAcademyQualifications } from '@/lib/qualifications';
import { sendEventAlert } from '@/lib/event-alerts';
import type { StaffPerson, TeamPerson } from '@/lib/academy/staff';
import { titleFor, type Commitment, type FixtureKind } from '@/lib/academy/squads';

export interface TeamRow {
  id: string;
  name: string;
  ageGroup: string;
  gameFormat: string;
  players: number;
  staff: { userId: string; name: string; role: string }[];
  next: { id: string; title: string; opponent: string | null; type: string; date: string; startTime: string | null; home: boolean | null } | null;
  /** Theirs to change. */
  runs: boolean;
  /** And its coaches theirs to choose, which a coach's aren't. */
  manages: boolean;
  joinCode: string | null;
}
export interface FixtureEntry {
  id: string;
  teamId: string;
  teamName: string;
  type: string;
  title: string;
  opponent: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  meetTime: string | null;
  place: string | null;
  home: boolean | null;
  notes: string | null;
  runs: boolean;
  /** Players' replies, for whoever runs the squad and only for days to come. */
  going: number | null;
  waiting: number | null;
}
export interface FixtureInput {
  teamId: string;
  kind: FixtureKind;
  opponent: string | null;
  title?: string | null;
  date: string;
  startTime: string | null;
  meetTime: string | null;
  place: string | null;
  home: boolean | null;
  notes?: string | null;
}
/** A club team outside the academy that it sends players up to, such as a first team. */
export interface PathwayTeam { teamId: string; teamName: string; ageGroup: string; /** 16 for under 16s and older. */ youngest: number; coaches: string[] }
export interface CallUpChoice {
  playerId: string;
  name: string;
  nameDisplay: string | null;
  squadNumber: number;
  goalkeeper: boolean;
  teamId: string;
  teamName: string;
  availability: string | null;
  /** The head has made them available to this squad, or the person runs both: nobody needs to be asked. */
  atOnce: boolean;
  approvalMissing: boolean;
  commitments: Commitment[];
}
export interface CallUpHere {
  id: string;
  playerId: string;
  name: string;
  nameDisplay: string | null;
  squadNumber: number;
  goalkeeper: boolean;
  teamName: string;
  status: string;
  askedBy: string;
  note: string | null;
  answeredBy: string | null;
  answerNote: string | null;
  /** What keeps them safe on the day, for the staff who have them. */
  medical: string | null;
}
export interface CallUpRow {
  id: string;
  playerId: string;
  name: string;
  nameDisplay: string | null;
  from: string;
  to: string;
  eventId: string | null;
  tripId: string | null;
  title: string;
  opponent: string | null;
  type: string;
  date: string;
  startTime: string | null;
  status: string;
  askedBy: string;
  note: string | null;
  answeredBy: string | null;
  answerNote: string | null;
  mayAnswer: boolean;
  mayEnd: boolean;
  commitments: Commitment[];
}
export interface OtherSquad { playerId: string; teamId: string; teamName: string; until: string | null }
export type MoveKind = 'move' | 'stay' | 'leave' | 'choose';
export interface YearMovePlayer { id: string; name: string; nameDisplay: string | null; number: number; from: string; to: string | null; what: MoveKind; changed: boolean; age: number | null }
export interface YearMove {
  suggested: string;
  /** Whether the day comes from the association's rules rather than the squads' own season. */
  fromRules: boolean;
  open: { id: string; day: string; status: 'draft' | 'set'; by: string | null; players: YearMovePlayer[] } | null;
  last: { id: string; day: string; by: string | null; moved: number; left: number; undoUntil: string } | null;
}
export type Occasion = { eventId: string } | { tripId: string };

const must = <T>(answer: { data: T; error: { message: string } | null }): NonNullable<T> => {
  if (answer.error) throw answer.error;
  return answer.data as NonNullable<T>;
};
const done = (answer: { error: { message: string } | null }): void => {
  if (answer.error) throw answer.error;
};
/** The generated types never say that a column can be empty. */
const maybe = <T>(value: T): T | null => (value as T | null) ?? null;
const on = (occasion: Occasion) => ('eventId' in occasion ? { p_event: occasion.eventId } : { p_trip: occasion.tripId });

/** Teams, fixtures and players across squads, asked as whoever the client is signed in as. */
export function squadsDb(supabase: SupabaseClient<Database>) {
  return {
    async loadTeams(academyId: string): Promise<TeamRow[]> {
      return must(await supabase.rpc('academy_teams', { p_academy: academyId })).map((row) => ({
        id: row.team_id, name: row.team_name, ageGroup: row.age_group, gameFormat: row.game_format, players: row.players, staff: row.staff as unknown as TeamRow['staff'], next: maybe(row.next_event) as unknown as TeamRow['next'],
        runs: row.runs, manages: row.manages, joinCode: maybe(row.join_code),
      }));
    },
    /** Who works with each of these teams. Only the teams the person may ask about come back. */
    async loadTeamPeople(teamIds: string[]): Promise<TeamPerson[]> {
      if (teamIds.length === 0) return [];
      const rows = await everyRow((from, to) => supabase.rpc('team_people', { p_teams: teamIds }).range(from, to));
      return rows.map((row) => ({ teamId: row.team_id, id: row.person, name: row.person_name, roles: maybe(row.roles) ?? [] }));
    },
    async loadStaffList(academyId: string): Promise<StaffPerson[]> {
      const rows = await everyRow((from, to) => supabase.rpc('academy_staff_list', { p_academy: academyId }).range(from, to));
      return rows.map((row) => ({
        id: row.user_id, name: row.person_name, photo: maybe(row.photo_url), email: maybe(row.email), phone: maybe(row.phone),
        roles: row.roles as unknown as StaffPerson['roles'], jobs: row.jobs as unknown as StaffPerson['jobs'],
      }));
    },
    loadQualifications: (academyId: string) => loadAcademyQualifications(supabase, academyId),
    async createTeam(academyId: string, name: string, ageGroup: string, gameFormat: string): Promise<string> {
      return must(await supabase.rpc('create_academy_team', { p_academy: academyId, p_name: name, p_age_group: ageGroup, p_game_format: gameFormat }));
    },
    async changeTeam(teamId: string, patch: { name: string; age_group: string; game_format: string }): Promise<void> {
      if (must(await supabase.from('teams').update(patch).eq('id', teamId).select('id')).length === 0) throw new Error('not_allowed');
    },
    async setTeamStaff(teamId: string, userId: string, role: string): Promise<void> {
      done(await supabase.rpc('set_team_staff_member', { p_team_id: teamId, p_user_id: userId, p_role: role }));
    },
    async removeTeamStaff(teamId: string, userId: string): Promise<void> {
      done(await supabase.rpc('remove_team_staff_member', { p_team_id: teamId, p_user_id: userId }));
    },

    async loadCalendar(academyId: string, from: string, to: string): Promise<FixtureEntry[]> {
      const rows: FixtureEntry[] = [];
      // One request returns at most a thousand rows, and twenty squads' seasons are more than that.
      for (let start = 0; ; start += 1000) {
        const page = must(await supabase.rpc('academy_fixtures', { p_academy: academyId, p_from: from, p_to: to }).range(start, start + 999));
        rows.push(...page.map((row) => ({
          id: row.id, teamId: row.team_id, teamName: row.team_name, type: row.event_type, title: row.title, opponent: maybe(row.opponent), date: row.day, startTime: maybe(row.start_time), endTime: maybe(row.end_time), meetTime: maybe(row.meet_time),
          place: maybe(row.place), home: maybe(row.home), notes: maybe(row.notes), runs: row.runs, going: maybe(row.going), waiting: maybe(row.waiting),
        })));
        if (page.length < 1000) return rows;
      }
    },
    /** All of them or none. A single one is told to the families; a season's list isn't, because fifty alerts help nobody. */
    async addFixtures(academyId: string, fixtures: FixtureInput[]): Promise<{ added: number; known: number }> {
      const saved = must(await supabase.rpc('add_academy_fixtures', {
        p_academy: academyId,
        p_rows: fixtures.map((row) => ({ teamId: row.teamId, type: row.kind, opponent: row.opponent, title: titleFor(row.kind, row.opponent, row.title ?? null), date: row.date, startTime: row.startTime, meetTime: row.meetTime, place: row.place, home: row.home, notes: row.notes ?? null })) as unknown as Json,
      })) as unknown as { added: string[]; known: number; asked: string[] };
      const [id] = saved.added;
      const [only] = fixtures;
      if (id && only && fixtures.length === 1) await sendEventAlert(supabase, { id, title: titleFor(only.kind, only.opponent, only.title ?? null), opponent: only.opponent, date: only.date, startTime: only.startTime, place: only.place, count: 1 }, saved.asked);
      return { added: saved.added.length, known: saved.known };
    },
    async changeFixture(id: string, row: Omit<FixtureInput, 'teamId'>): Promise<void> {
      const changed = must(await supabase.from('events').update({
        event_type: row.kind, opponent: row.opponent, title: titleFor(row.kind, row.opponent, row.title ?? null), date: row.date, start_time: row.startTime, meeting_time: row.meetTime, location: row.place, is_home: row.home, description: row.notes ?? null, updated_at: new Date().toISOString(),
      }).eq('id', id).select('id'));
      if (changed.length === 0) throw new Error('not_allowed');
      done(await supabase.from('event_teams').update({ start_time: row.startTime, meeting_time: row.meetTime }).eq('event_id', id).eq('team_number', 1));
    },
    async removeFixture(id: string): Promise<void> {
      if (must(await supabase.from('events').delete().eq('id', id).select('id')).length === 0) throw new Error('not_allowed');
    },

    async loadCallUpChoices(occasion: Occasion): Promise<CallUpChoice[]> {
      return must(await supabase.rpc('call_up_choices', on(occasion))).map((row) => ({
        playerId: row.player_id, name: row.player_name, nameDisplay: maybe(row.name_display), squadNumber: row.squad_number, goalkeeper: row.goalkeeper, teamId: row.team_id, teamName: row.team_name, availability: maybe(row.availability),
        atOnce: row.also_available || row.yours, approvalMissing: row.approval_missing, commitments: row.commitments as unknown as Commitment[],
      }));
    },
    async loadCallUpsFor(occasion: Occasion): Promise<CallUpHere[]> {
      return must(await supabase.rpc('call_ups_for', on(occasion))).map((row) => ({
        id: row.id, playerId: row.player_id, name: row.player_name, nameDisplay: maybe(row.name_display), squadNumber: row.squad_number, goalkeeper: row.goalkeeper, teamName: row.team_name, status: row.status, askedBy: row.asked_by_name, note: maybe(row.note),
        answeredBy: maybe(row.answered_by_name), answerNote: maybe(row.answer_note), medical: maybe(row.medical),
      }));
    },
    async loadCallUps(academyId: string): Promise<CallUpRow[]> {
      return must(await supabase.rpc('academy_call_ups', { p_academy: academyId })).map((row) => ({
        id: row.id, playerId: row.player_id, name: row.player_name, nameDisplay: maybe(row.name_display), from: row.from_team, to: row.to_team, eventId: maybe(row.event_id), tripId: maybe(row.trip_id), title: row.title, opponent: maybe(row.opponent), type: row.kind,
        date: row.day, startTime: maybe(row.start_time), status: row.status, askedBy: row.asked_by_name, note: maybe(row.note), answeredBy: maybe(row.answered_by_name), answerNote: maybe(row.answer_note), mayAnswer: row.may_answer, mayEnd: row.may_end,
        commitments: row.commitments as unknown as Commitment[],
      }));
    },
    /** Says whether it was agreed at once or is waiting for the player's main coach. */
    async callUp(playerId: string, occasion: Occasion, note: string): Promise<'asked' | 'agreed'> {
      const [saved] = must(await supabase.rpc('call_up', { p_player: playerId, ...on(occasion), ...(note.trim() ? { p_note: note.trim() } : {}) }));
      return saved!.status as 'asked' | 'agreed';
    },
    async answerCallUp(id: string, agree: boolean, note: string): Promise<void> {
      done(await supabase.rpc('answer_call_up', { p_id: id, p_agree: agree, ...(note.trim() ? { p_note: note.trim() } : {}) }));
    },
    async endCallUp(id: string): Promise<void> {
      done(await supabase.rpc('end_call_up', { p_id: id }));
    },
    async loadOtherSquads(academyId: string): Promise<OtherSquad[]> {
      return must(await supabase.rpc('academy_other_squads', { p_academy: academyId })).map((row) => ({ playerId: row.player_id, teamId: row.team_id, teamName: row.team_name, until: maybe(row.until) }));
    },
    async loadPathwayTeams(academyId: string): Promise<PathwayTeam[]> {
      return must(await supabase.rpc('academy_pathway_list', { p_academy: academyId })).map((row) => ({ teamId: row.team_id, teamName: row.team_name, ageGroup: row.age_group, youngest: row.youngest, coaches: row.coaches }));
    },
    /** For whoever leads the academy. Closing it also ends what was only asked for; what was agreed stands. */
    async setPathwayTeam(academyId: string, teamId: string, open: boolean, youngest = 16): Promise<void> {
      done(await supabase.rpc('set_pathway_team', { p_academy: academyId, p_team: teamId, p_on: open, p_youngest: youngest }));
    },
    async loadMyPathwayTeams(): Promise<{ teamId: string; academyName: string }[]> {
      return must(await supabase.rpc('my_pathway_teams')).map((row) => ({ teamId: row.team_id, academyName: row.academy_name }));
    },
    async setOtherSquad(playerId: string, teamId: string, included: boolean, until: string | null): Promise<void> {
      done(await supabase.rpc('set_other_squad', { p_player: playerId, p_team: teamId, p_on: included, ...(until ? { p_until: until } : {}) }));
    },

    async loadYearMove(academyId: string): Promise<YearMove> {
      const found = must(await supabase.rpc('read_year_move', { p_academy: academyId })) as unknown as YearMove | null;
      if (!found) throw new Error('not_allowed');
      return found;
    },
    async startYearMove(academyId: string): Promise<void> {
      done(await supabase.rpc('start_year_move', { p_academy: academyId }));
    },
    async changeYearMoveDay(moveId: string, day: string): Promise<void> {
      done(await supabase.rpc('change_year_move', { p_move: moveId, p_day: day }));
    },
    async decideYearMove(moveId: string, playerIds: string[], what: 'move' | 'stay' | 'leave', teamId: string | null): Promise<void> {
      done(await supabase.rpc('decide_year_move', { p_move: moveId, p_players: playerIds, p_what: what, ...(teamId ? { p_team: teamId } : {}) }));
    },
    async confirmYearMove(moveId: string): Promise<'set' | 'done'> {
      return must(await supabase.rpc('confirm_year_move', { p_move: moveId })) as 'set' | 'done';
    },
    async cancelYearMove(moveId: string): Promise<void> {
      done(await supabase.rpc('cancel_year_move', { p_move: moveId }));
    },
    async undoYearMove(moveId: string): Promise<void> {
      done(await supabase.rpc('undo_year_move', { p_move: moveId }));
    },
  };
}
