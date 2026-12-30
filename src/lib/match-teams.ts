import { supabase } from '@/integrations/supabase/client';
import { everyRowFor } from '@/lib/every-row';
import { logger } from '@/lib/logger';

/**
 * What each event's teams are called, such as Reds and Blues, for anyone who sees the event. Read these here and never from
 * `event_selections`, which families may not open while a line-up is kept to the staff. Without an answer the page still opens,
 * and says "Team 1".
 */
export async function matchTeamNames(eventIds: readonly string[]) {
  return everyRowFor(eventIds, (some, from, to) => supabase.rpc('match_team_names', { p_events: some }).order('event_id').order('team_number').range(from, to)).catch((error) => {
    logger.error('The names of the teams could not be read:', error);
    return [];
  });
}
