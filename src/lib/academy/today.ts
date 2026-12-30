import type { Academy, AcademyPlayer, ConcernRow, PlayDown, Prospect, Review, TrialMatch } from './db/core';
import type { AftercareCall, CheckinRow, Pathway } from './db/care';
import type { Action, Futures } from './db/growing';
import type { Visit } from './db/scouting';
import { matchLimit, tellFamilyBy, tellHostBy, visitState } from './scouting';
import { addDays, reviewState, type AcademyAccess, type Area } from './rules';

export interface ToDo {
  count: number;
  text: string;
  area: Area;
  urgent: boolean;
}
interface Found {
  academy: Academy;
  access: AcademyAccess;
  userId: string;
  today: string;
  players: AcademyPlayer[];
  reviews: Review[];
  playDowns: PlayDown[];
  prospects: { prospects: Prospect[]; matches: TrialMatch[] } | null;
  visits: Visit[];
  concerns: { concerns: ConcernRow[] } | null;
  checkins: CheckinRow[];
  /** Injured players whose pain has gone up. */
  sore: number;
  leavers: { calls: AftercareCall[] } | null;
  season: Pathway[];
  actions: Action[];
  futures: Futures[];
  /** Call-ups another squad is waiting to hear about. */
  callUps: number;
  /** Staff with a check missing or running out, for whoever leads, and the person's own running out. */
  checks: { staff: number; mine: number };
}

/** What needs this person today, most pressing first. The website's overview and the phone's academy home both show it. */
export function thingsToDo({ academy, access, userId, today, players, reviews, playDowns, prospects, visits, concerns, checkins, sore, leavers, season, actions, futures, callUps, checks }: Found): ToDo[] {
  const now = new Date();
  const followed = prospects?.prospects ?? [];
  const due = new Map(reviews.filter((review) => !review.coach_signed_at).map((review) => [review.player_id, review.due_on]));
  const say = (count: number, one: string, more: string, area: Area, urgent: boolean): ToDo | null => (count ? { count, text: count === 1 ? one : more, area, urgent } : null);
  return [
    say(checkins.filter((row) => row.talk_to && !row.seen_at).length, 'player would like a word with you', 'players would like a word with you', 'wellbeing', true),
    say(sore, 'injured player says pain is up', 'injured players say pain is up', 'injuries', true),
    say(callUps, 'call-up to answer', 'call-ups to answer', 'callups', true),
    say(checks.mine, 'check of yours to renew', 'checks of yours to renew', 'checks', false),
    say(checks.staff, 'member of staff with a check to sort out', 'staff with checks to sort out', 'checks', false),
    say(season.filter((row) => !row.told_on && row.tell_by && row.tell_by <= addDays(today, 14)).length, 'family to tell about next season', 'families to tell about next season', 'season', false),
    say((leavers?.calls ?? []).filter((call) => !call.done_on && call.due_on <= today).length, 'catch-up due with a player who left', 'catch-ups due with players who left', access.leads ? 'season' : 'wellbeing', false),
    say(actions.filter((row) => row.owner_id === userId && row.due_on <= addDays(today, 7)).length, 'action of yours due this week', 'actions of yours due this week', 'meeting', false),
    say(futures.filter((row) => row.review_on <= today).length, 'player on Futures to look at again', 'players on Futures to look at again', 'late', false),
    say((concerns?.concerns ?? []).filter((row) => !row.recorded_at).length, 'concern to deal with', 'concerns to deal with', 'wellbeing', true),
    say(players.filter((player) => reviewState(due.get(player.id), today) === 'overdue').length, 'player review overdue', 'player reviews overdue', 'players', true),
    say(playDowns.filter((row) => row.expires_on && row.expires_on >= today && row.expires_on <= addDays(today, 42)).length, 'play-down approval ending', 'play-down approvals ending', 'growth', false),
    say(
      followed.filter((row) => row.stage === 'trial' && matchLimit(academy, academy.book, row.age_group) !== null && (prospects?.matches ?? []).filter((match) => match.prospect_id === row.id && match.kind === 'match').length >= academy.trial_match_limit - 1).length,
      'trialist close to the match limit', 'trialists close to the match limit', 'recruitment', false,
    ),
    // A host needs telling two days before the notice runs out at the latest.
    say(visits.filter((row) => visitState(row, now, academy.book).act && new Date(row.starts_at) > now && (row.kind !== 'academy_match' || tellHostBy(row, academy.book).getTime() - now.getTime() < 2 * 86_400_000)).length, 'scouting visit the host has to be asked about', 'scouting visits the hosts have to be asked about', 'recruitment', true),
    say(followed.filter((row) => row.stage === 'trial' && row.trial_ends_on && row.trial_ends_on <= addDays(today, 7)).length, 'trial to decide this week', 'trials to decide this week', 'recruitment', true),
    say(followed.filter((row) => (tellFamilyBy(row) ?? '9999') <= addDays(today, 7)).length, 'family to tell about the record you keep', 'families to tell about the records you keep', 'recruitment', false),
    say(followed.filter((row) => row.stage === 'not_now' && row.look_again_on && row.look_again_on <= today).length, 'player to look at again', 'players to look at again', 'recruitment', false),
  ].filter((item) => item !== null);
}
