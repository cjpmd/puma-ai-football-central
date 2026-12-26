import { logger } from '@/lib/logger';
import { supabase } from "@/integrations/supabase/client";
import { JoinError, joinWithCode } from "@/lib/joining";

export interface PlayerWithCodes {
  id: string;
  name: string;
  squad_number: number;
  team_id: string;
  team_name: string;
  linking_code: string;
  parent_linking_code: string;
  parent_linking_code_expires_at: string;
  photo_url: string | null;
}

export const playerCodeService = {
  // Get player by linking code (for player connection) - uses RPC for anonymous access
  async getPlayerByLinkingCode(linkingCode: string): Promise<PlayerWithCodes | null> {
    const { data, error } = await supabase
      .rpc('verify_player_linking_code', { code: linkingCode });
    
    if (error) {
      logger.error('Error verifying player linking code:', error);
      return null;
    }
    
    if (!data || data.length === 0) return null;
    
    const result = data[0];
    if (!result) return null;
    return {
      id: result.player_id,
      name: result.player_name,
      squad_number: result.squad_number,
      team_id: result.team_id,
      team_name: result.team_name,
      linking_code: linkingCode,
      parent_linking_code: '',
      parent_linking_code_expires_at: '',
      photo_url: result.photo_url
    };
  },

  // Get player by parent linking code (for parent connection) - uses RPC for anonymous access
  async getPlayerByParentLinkingCode(parentCode: string): Promise<PlayerWithCodes | null> {
    const { data, error } = await supabase
      .rpc('verify_parent_linking_code', { code: parentCode });
    
    if (error) {
      logger.error('Error verifying parent linking code:', error);
      return null;
    }
    
    if (!data || data.length === 0) return null;
    
    const result = data[0];
    if (!result) return null;
    
    // Check if expired
    if (result.is_expired) {
      return null;
    }
    
    return {
      id: result.player_id,
      name: result.player_name,
      squad_number: result.squad_number,
      team_id: result.team_id,
      team_name: result.team_name,
      linking_code: '',
      parent_linking_code: parentCode,
      parent_linking_code_expires_at: '', // We know it's not expired if we get here
      photo_url: result.photo_url
    };
  },

  // Joins the person to the player the code belongs to, and to that player's team
  async linkWithCode(as: 'player' | 'parent', code: string): Promise<void> {
    try {
      await joinWithCode(supabase, as, code);
    } catch (error) {
      if (!(error instanceof JoinError)) throw error;
      throw new Error(error.problem === 'code_expired' ? 'That code has expired. Ask the coach for a new one.' : 'That code no longer works. Ask the coach for a new one.');
    }
  },

  // Get players with codes for a team (for admin view)
  async getPlayersWithCodesForTeam(teamId: string): Promise<PlayerWithCodes[]> {
    const { data, error } = await supabase
      .from('players')
      .select(`
        id,
        name,
        squad_number,
        team_id,
        photo_url,
        player_codes (linking_code, parent_linking_code, parent_linking_code_expires_at),
        teams!players_team_id_fkey (
          name
        )
      `)
      .eq('team_id', teamId)
      .eq('status', 'active')
      .order('squad_number');
    
    if (error) throw error;
    
    return data?.map(({ player_codes: codes, ...player }) => ({
      ...player,
      linking_code: codes?.linking_code ?? '',
      parent_linking_code: codes?.parent_linking_code ?? '',
      parent_linking_code_expires_at: codes?.parent_linking_code_expires_at ?? '',
      team_name: player.teams?.name || 'Unknown Team'
    })) || [];
  },

  // Renews a player's own code. The record passes codes on to player_codes, where only the team's staff read them.
  async regeneratePlayerLinkingCode(playerId: string): Promise<string> {
    const newCode = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => byte.toString(16).padStart(2, '0')).join('');
    
    const { error } = await supabase
      .from('players')
      .update({
        linking_code: newCode
      })
      .eq('id', playerId);
    
    if (error) throw error;
    
    return newCode;
  },

  // Regenerate parent linking code
  async regenerateParentLinkingCode(playerId: string): Promise<string> {
    const { data: newCode, error } = await supabase.rpc('generate_parent_linking_code');
    
    if (error) throw error;
    
    const { error: updateError } = await supabase
      .from('players')
      .update({
      parent_linking_code: newCode,
      parent_linking_code_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days expiry
    })
      .eq('id', playerId);
    
    if (updateError) throw updateError;
    
    return newCode;
  }
};