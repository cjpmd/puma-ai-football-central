import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';

export const positionDebuggingService = {
  /**
   * Clean and regenerate data for a specific event
   */
  async debugAndFixSpecificEvent(eventId: string, eventTitle: string): Promise<void> {
    logger.log(`🔧 === DEBUGGING EVENT: ${eventTitle} ===`);
    
    try {
      // 1. Show current event_selections for this event
      const { data: selections } = await supabase
        .from('event_selections')
        .select('*')
        .eq('event_id', eventId);
        
      logger.log('📋 Event Selections:');
      selections?.forEach((sel, idx) => {
        logger.log(`Selection ${idx + 1}: Team ${sel.team_number}, Period ${sel.period_number}`);
        logger.log('Player Positions:', sel.player_positions);
      });
      
      // 2. Show current event_player_stats for this event
      const { data: stats } = await supabase
        .from('event_player_stats')
        .select(`
          player_id,
          position,
          minutes_played,
          is_substitute,
          team_number,
          period_number,
          players!inner(name)
        `)
        .eq('event_id', eventId);
        
      logger.log('\n📊 Generated Player Stats:');
      stats?.forEach(stat => {
        logger.log(`${stat.players.name}: ${stat.position}, ${stat.minutes_played}m, Team ${stat.team_number}, Period ${stat.period_number}, Sub: ${stat.is_substitute}`);
      });
      
      // 3. Clear and regenerate just this event
      logger.log('\n🔄 Clearing and regenerating this event...');
      
      // Delete existing stats for this event
      const { error: deleteError } = await supabase
        .from('event_player_stats')
        .delete()
        .eq('event_id', eventId);
        
      if (deleteError) throw deleteError;
      
      // Regenerate using database function
      const { error: regenError } = await supabase.rpc('regenerate_all_event_player_stats');
      if (regenError) throw regenError;
      
      logger.log('✅ Event regenerated successfully');
      
    } catch (error) {
      logger.error('❌ Error debugging event:', error);
    }
  },

  /**
   * Fix minutes aggregation issues
   */
  async fixMinutesAggregation(): Promise<void> {
    logger.log('🔧 === FIXING MINUTES AGGREGATION ISSUES ===');
    
    try {
      // Update the database function to properly aggregate minutes per game
      await supabase.rpc('regenerate_all_event_player_stats');
      await supabase.rpc('update_all_completed_events_stats');
      
      logger.log('✅ Minutes aggregation fixed');
    } catch (error) {
      logger.error('❌ Error fixing minutes aggregation:', error);
    }
  }
};