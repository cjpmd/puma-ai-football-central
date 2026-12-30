
import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';

export type PerformanceTrend = 'improving' | 'maintaining' | 'needs-work';

export const calculatePerformanceTrend = async (playerId: string): Promise<PerformanceTrend> => {
  try {
    // Get recent event player stats to calculate trend
    const { data: recentStats, error } = await supabase
      .from('event_player_stats')
      .select(`
        event_id,
        minutes_played,
        position,
        is_captain,
        performance_category_id,
        events!inner(
          date,
          player_of_match_id,
          end_time
        )
      `)
      .eq('player_id', playerId)
      .not('events.date', 'is', null)
      .order('events(date)', { ascending: false })
      .order('events(end_time)', { ascending: false })
      .limit(10);

    if (error) {
      logger.error('Error fetching recent stats:', error);
      return 'maintaining';
    }

    if (!recentStats || recentStats.length < 3) {
      return 'maintaining';
    }

    // Calculate performance indicators
    const recentGames = recentStats.slice(0, 5);
    const previousGames = recentStats.slice(5, 10);

    // Calculate average minutes per game
    const recentMinutesAvg = recentGames.reduce((sum, stat) => sum + (stat.minutes_played || 0), 0) / recentGames.length;
    const previousMinutesAvg = previousGames.length > 0 
      ? previousGames.reduce((sum, stat) => sum + (stat.minutes_played || 0), 0) / previousGames.length 
      : recentMinutesAvg;

    // Count captain appointments
    const recentCaptainGames = recentGames.filter(stat => stat.is_captain).length;
    const previousCaptainGames = previousGames.filter(stat => stat.is_captain).length;

    // Count POTM awards
    const recentPOTM = recentGames.filter(stat => stat.events?.player_of_match_id === playerId).length;
    const previousPOTM = previousGames.filter(stat => stat.events?.player_of_match_id === playerId).length;

    // Simple scoring system
    let trendScore = 0;

    // Minutes trend (30% weight)
    if (recentMinutesAvg > previousMinutesAvg * 1.1) trendScore += 30;
    else if (recentMinutesAvg < previousMinutesAvg * 0.8) trendScore -= 30;

    // Captain appointments (35% weight)
    if (recentCaptainGames > previousCaptainGames) trendScore += 35;
    else if (recentCaptainGames < previousCaptainGames) trendScore -= 15;

    // POTM awards (35% weight)
    if (recentPOTM > previousPOTM) trendScore += 35;
    else if (recentPOTM < previousPOTM) trendScore -= 20;

    // Determine trend based on score
    if (trendScore >= 25) return 'improving';
    if (trendScore <= -25) return 'needs-work';
    return 'maintaining';

  } catch (error) {
    logger.error('Error calculating performance trend:', error);
    return 'maintaining';
  }
};

export const getPlayerMatchHistory = async (playerId: string) => {
  try {
    logger.log('=== FETCHING MATCH HISTORY FROM AUTHORITATIVE SOURCE ===');
    logger.log('Player ID:', playerId);

    // Only this player's own part in each line-up, from matches that are over: the rest may be kept to the staff.
    const [selectionsResult, matchEventsResult] = await Promise.all([
      supabase.rpc('player_match_history', { p_player: playerId }),
      
      supabase
        .from('match_events')
        .select('event_id, event_type, minute, period_number')
        .eq('player_id', playerId)
    ]);

    const { data: eventSelections, error: selectionsError } = selectionsResult;
    const { data: matchEvents, error: matchEventsError } = matchEventsResult;

    if (selectionsError) {
      logger.error('Error fetching event selections:', selectionsError);
      return [];
    }

    if (matchEventsError) {
      logger.error('Error fetching match events:', matchEventsError);
    }

    if (!eventSelections || eventSelections.length === 0) {
      logger.log('No event selections found');
      return [];
    }

    logger.log(`Found ${eventSelections.length} event selections to process`);
    logger.log(`Found ${matchEvents?.length || 0} match events for player`);

    // Group match events by event_id for quick lookup
    const matchEventsByEventId = new Map<string, { goals: number; assists: number; saves: number; yellowCards: number; redCards: number }>();
    for (const event of matchEvents || []) {
      const stats = matchEventsByEventId.get(event.event_id) || { goals: 0, assists: 0, saves: 0, yellowCards: 0, redCards: 0 };
      if (event.event_type === 'goal') stats.goals++;
      else if (event.event_type === 'assist') stats.assists++;
      else if (event.event_type === 'save') stats.saves++;
      else if (event.event_type === 'yellow_card') stats.yellowCards++;
      else if (event.event_type === 'red_card') stats.redCards++;
      matchEventsByEventId.set(event.event_id, stats);
    }

    // Group selections by event_id to aggregate positions
    const eventMap = new Map<string, any>();
    
    for (const part of eventSelections) {
      const position = part.position ?? '';
      const existing = eventMap.get(part.event_id);
      if (existing) {
        existing.minutesByPosition[position] = (existing.minutesByPosition[position] || 0) + part.minutes;
        existing.totalMinutes += part.minutes;
        if (part.captain) existing.captain = true;
      } else {
        eventMap.set(part.event_id, {
          id: part.event_id,
          date: part.day,
          opponent: part.opponent || 'Training',
          eventType: part.event_type,
          performanceCategory: part.category_name ?? undefined,
          totalMinutes: part.minutes,
          minutesByPosition: { [position]: part.minutes },
          captain: part.captain,
          playerOfTheMatch: part.player_of_match,
          wasSubstitute: part.substitute,
          matchStats: matchEventsByEventId.get(part.event_id) || { goals: 0, assists: 0, saves: 0, yellowCards: 0, redCards: 0 },
        });
      }
    }

    // Convert map to array and sort
    const playerEvents = Array.from(eventMap.values());
    playerEvents.sort((a, b) => {
      const dateA = new Date(a.date || '1900-01-01');
      const dateB = new Date(b.date || '1900-01-01');
      return dateB.getTime() - dateA.getTime();
    });

    logger.log(`✅ Found ${playerEvents.length} unique events for player`);
    
    return playerEvents.slice(0, 20); // Limit to recent 20 events

  } catch (error) {
    logger.error('Error fetching player match history:', error);
    return [];
  }
};
