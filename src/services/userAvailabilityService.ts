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
      let playerQuery = supabase
        .from('event_availability')
        .select('event_id, status, player_id')
        .in('player_id', playerIds)
        .eq('role', 'player');
      
      if (eventIds && eventIds.length > 0) {
        playerQuery = playerQuery.in('event_id', eventIds);
      }

      const { data: playerAvailability, error: playerError } = await playerQuery;

      if (playerError) {
        logger.error('Error loading player availability:', playerError);
      } else {
        (playerAvailability || []).forEach(item => {
          availability.push({
            eventId: item.event_id,
            status: item.status as 'pending' | 'available' | 'unavailable',
            source: 'player',
            playerId: item.player_id
          });
        });
      }
    }

    // Fetch staff availability (by user_id - not shared)
    let staffQuery = supabase
      .from('event_availability')
      .select('event_id, status')
      .eq('user_id', userId)
      .eq('role', 'staff');
    
    if (eventIds && eventIds.length > 0) {
      staffQuery = staffQuery.in('event_id', eventIds);
    }

    const { data: staffAvailability, error: staffError } = await staffQuery;

    if (staffError) {
      logger.error('Error loading staff availability:', staffError);
    } else {
      (staffAvailability || []).forEach(item => {
        availability.push({
          eventId: item.event_id,
          status: item.status as 'pending' | 'available' | 'unavailable',
          source: 'staff'
        });
      });
    }

    logger.log('Final processed availability statuses:', availability);
    logger.log('=== END USER AVAILABILITY SERVICE DEBUG ===');
    // The first one found for an event colours it, so an answer still owed comes first.
    const order = ['pending', 'unavailable', 'available'];
    return availability.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  }
};
