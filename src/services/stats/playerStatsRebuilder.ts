
import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';

// Define types for the JSON data structures
interface PlayerPosition {
  playerId?: string;
  player_id?: string;
  position?: string;
  minutes?: number;
  isSubstitute?: boolean;
  substitution_time?: number;
}

interface MatchStats {
  minutesByPosition?: Record<string, number>;
  recentGames?: Array<{
    opponent: string;
    minutesByPosition: Record<string, number>;
  }>;
}

export const playerStatsRebuilder = {
  /**
   * Complete rebuild using ONLY the database function (safest approach)
   */
  async rebuildAllPlayerStats(): Promise<void> {
    logger.log('🔄 STARTING SAFE DATABASE FUNCTION REBUILD');
    
    try {
      // Use ONLY the database function - it handles deletion safely
      logger.log('Step 1: Running database function regeneration...');
      const { error: regenerateError } = await supabase.rpc('regenerate_all_event_player_stats');
      
      if (regenerateError) {
        logger.error('Database function error:', regenerateError);
        throw regenerateError;
      }
      
      logger.log('✅ Database function regeneration completed successfully');

      // Step 2: Update all player match stats using database function
      logger.log('Step 2: Updating all player match statistics...');
      const { error: updateError } = await supabase.rpc('update_all_completed_events_stats');
      
      if (updateError) {
        logger.error('Error updating match stats:', updateError);
        throw updateError;
      }
      
      logger.log('✅ Successfully updated all player match statistics');

      logger.log('🎉 SAFE DATABASE REBUILD COMPLETED SUCCESSFULLY');
      
    } catch (error) {
      logger.error('❌ Error in safe rebuild:', error);
      throw error;
    }
  },

  /**
   * Rebuild match stats for a specific player using database function
   */
  async rebuildPlayerMatchStats(playerId: string, playerName: string): Promise<void> {
    logger.log(`📊 Rebuilding match stats for ${playerName} using database function...`);
    
    try {
      // Use the database function to update player stats
      const { error: updateError } = await supabase.rpc('update_player_match_stats', {
        player_uuid: playerId
      });

      if (updateError) {
        logger.error(`Error updating ${playerName} stats:`, updateError);
        throw updateError;
      }

      logger.log(`✅ Updated ${playerName} stats using database function`);
      
    } catch (error) {
      logger.error(`Error rebuilding stats for ${playerName}:`, error);
      throw error;
    }
  }
};
