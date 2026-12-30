import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';

import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { loadInvitedEventIds } from '@/lib/event-replies';
import { everyRowFor } from '@/lib/every-row';
import { logger } from '@/lib/logger';
import { matchTeamNames } from '@/lib/match-teams';
import { forecastInReach } from '@/lib/phone-rules';
import { WeatherService } from '@/services/weatherService';
import type { DatabaseEvent } from '@/types/event';
import { getUserContextsForEvents } from '@/utils/teamTimingUtils';

export interface ReplyCount { going: number; not: number; waiting: number }

/** What an event card says beyond the event itself: its teams' names and times, and whether this person was asked. */
export function useEventDetails(events: DatabaseEvent[]) {
  const { user } = useAuth();
  const ids = events.map((event) => event.id);
  const key = [...ids].sort().join();
  const read = useQuery({
    // The time an event was last changed is part of the key: a new kick-off must not wait for the old answer to go stale.
    queryKey: ['event-details', user?.id, key, events.map((event) => event.updated_at).join()],
    enabled: !!user?.id && ids.length > 0,
    queryFn: async () => {
      const [names, times, asked] = await Promise.all([
        matchTeamNames(ids).catch((error) => { logger.error('Team names were not read:', error); return []; }),
        getUserContextsForEvents(events, user!.id),
        loadInvitedEventIds(ids).catch((error) => { logger.error('Invitations were not read:', error); return new Set<string>(); }),
      ]);
      const teamNames: Record<string, Record<string, string>> = {};
      for (const row of names) if (row.category_name) (teamNames[row.event_id] ??= {})[String(row.team_number)] = row.category_name;
      return { teamNames, times, asked };
    },
  });
  return read.data ?? { teamNames: {}, times: {}, asked: new Set<string>() };
}

/** How the squad has answered, for the staff of these events' teams. One answer for each player, the newest. */
export function useReplyCounts(eventIds: string[]): Record<string, ReplyCount> {
  const { user } = useAuth();
  const read = useQuery({
    queryKey: ['event-reply-counts', user?.id, [...eventIds].sort().join()],
    enabled: !!user?.id && eventIds.length > 0,
    queryFn: async () => {
      const rows = await everyRowFor(eventIds, (some, from, to) => supabase.from('event_availability').select('id, event_id, player_id, status').eq('role', 'player').in('event_id', some).order('updated_at').order('id').range(from, to));
      const last = new Map<string, { event: string; status: string }>();
      for (const row of rows) last.set(`${row.event_id} ${row.player_id ?? row.id}`, { event: row.event_id, status: row.status });
      const counts: Record<string, ReplyCount> = {};
      for (const { event, status } of last.values()) {
        const count = (counts[event] ??= { going: 0, not: 0, waiting: 0 });
        if (status === 'available') count.going++; else if (status === 'unavailable') count.not++; else count.waiting++;
      }
      return counts;
    },
  });
  return read.data ?? {};
}

/** The forecast for one event with a place on the map, once it is near enough to have one. */
export function useForecast(event: DatabaseEvent | null) {
  const placed = !!event?.latitude && !!event.longitude;
  const read = useQuery({
    queryKey: ['event-forecast', event?.id, event?.date, event?.start_time],
    enabled: placed && forecastInReach(event!.date.slice(0, 10), format(new Date(), 'yyyy-MM-dd')),
    staleTime: 30 * 60_000,
    queryFn: async () => (await WeatherService.getWeatherForecast(event!.latitude!, event!.longitude!, event!.date, event!.start_time)) ?? null,
  });
  return read.data ?? null;
}
