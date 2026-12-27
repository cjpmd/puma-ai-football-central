import { everyRow, everyRowFor } from '@/lib/every-row';
import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';

export interface UserAvailabilityStatus {
  eventId: string;
  status: 'pending' | 'available' | 'unavailable';
  source: 'player' | 'staff';
  playerId?: string | null;
}

export const userAvailabilityService = {
  async getUserAvailabilityForEvents(userId: string, eventIds?: string[]): Promise<UserAvailabilityStatus[]> {
    logger.log('=== USER AVAILABILITY SERVICE DEBUG ===');
    logger.log('Loading availability for user:', userId);
    logger.log('Event IDs filter:', eventIds);
    
    // A parent can have several children
    const { data: links, error: linksError } = await supabase
      .from('user_players')
      .select('player_id')
      .eq('user_id', userId);
    if (linksError) logger.error('Error loading linked players:', linksError);
    const playerIds = (links ?? []).map((link) => link.player_id);

    const availability: UserAvailabilityStatus[] = [];

    // Fetch player availability (by player_id - shared across linked users)
    if (playerIds.length > 0) {
      const read = (some: string[] | null) => (from: number, to: number) => {
        const query = supabase.from('event_availability').select('event_id, status, player_id').in('player_id', playerIds).eq('role', 'player');
        return (some ? query.in('event_id', some) : query).order('id').range(from, to);
      };
      const playerAvailability = await (eventIds?.length ? everyRowFor(eventIds, (some, from, to) => read(some)(from, to)) : everyRow(read(null)))
        .catch((playerError) => { logger.error('Error loading player availability:', playerError); return []; });
      for (const item of playerAvailability) {
        availability.push({ eventId: item.event_id, status: item.status as UserAvailabilityStatus['status'], source: 'player', playerId: item.player_id });
      }
    }

    // Fetch staff availability (by user_id - not shared)
    const readStaff = (some: string[] | null) => (from: number, to: number) => {
      const query = supabase.from('event_availability').select('event_id, status').eq('user_id', userId).eq('role', 'staff');
      return (some ? query.in('event_id', some) : query).order('id').range(from, to);
    };
    const staffAvailability = await (eventIds?.length ? everyRowFor(eventIds, (some, from, to) => readStaff(some)(from, to)) : everyRow(readStaff(null)))
      .catch((staffError) => { logger.error('Error loading staff availability:', staffError); return []; });
    for (const item of staffAvailability) {
      availability.push({ eventId: item.event_id, status: item.status as UserAvailabilityStatus['status'], source: 'staff' });
    }

    logger.log('Final processed availability statuses:', availability);
    logger.log('=== END USER AVAILABILITY SERVICE DEBUG ===');
    // The first one found for an event colours it, so an answer still owed comes first.
    const order = ['pending', 'unavailable', 'available'];
    return availability.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  }
};
