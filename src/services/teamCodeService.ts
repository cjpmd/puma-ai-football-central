import { supabase } from "@/integrations/supabase/client";

export interface TeamCodeUsage {
  id: string;
  team_id: string;
  code_used: string;
  user_id: string | null;
  role_joined: string;
  joined_at: string | null;
  created_at: string | null;
  ip_address: string | null;
  user_agent: string | null;
}

export interface TeamWithCode {
  id: string;
  name: string;
  team_join_code: string;
  team_join_code_expires_at: string;
  logo_url: string | null;
  club_name: string | null;
}

export const teamCodeService = {
  // Generate new team join code
  async generateTeamJoinCode(teamId: string): Promise<string> {
    const { data, error } = await supabase.rpc('generate_team_join_code', {
      team_name: 'temp' // We'll get the actual team name in the function
    });
    
    if (error) throw error;
    
    // Update the team with the new code
    const { error: updateError } = await supabase
      .from('teams')
      .update({
        team_join_code: data,
        team_join_code_expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
      })
      .eq('id', teamId);
    
    if (updateError) throw updateError;
    
    return data;
  },

  // Get code usage for a team
  async getCodeUsageForTeam(teamId: string): Promise<TeamCodeUsage[]> {
    const { data, error } = await supabase
      .from('team_code_usage')
      .select('*')
      .eq('team_id', teamId)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data || [];
  },

  // Get teams with their codes (for admin view)
  async getTeamsWithCodes(): Promise<TeamWithCode[]> {
    const { data, error } = await supabase
      .from('teams')
      .select(`
        id,
        name,
        team_join_code,
        team_join_code_expires_at,
        logo_url,
        club_id,
        clubs!teams_club_id_fkey (
          name
        )
      `)
      .not('team_join_code', 'is', null)
      .order('name');
    
    if (error) throw error;
    
    return data?.map(team => ({
      ...team,
      // TeamWithCode declares this as `string`, but the column is nullable; the value is
      // passed through unchanged (as before) so existing consumers keep their behaviour.
      team_join_code_expires_at: team.team_join_code_expires_at as string,
      club_name: team.clubs?.name || null
    })) || [];
  },

  // Regenerate team join code
  async regenerateTeamJoinCode(teamId: string): Promise<string> {
    const { data: team } = await supabase
      .from('teams')
      .select('name')
      .eq('id', teamId)
      .single();
    
    if (!team) throw new Error('Team not found');
    
    const { data: newCode, error } = await supabase.rpc('generate_team_join_code', {
      team_name: team.name
    });
    
    if (error) throw error;
    
    const { error: updateError } = await supabase
      .from('teams')
      .update({
        team_join_code: newCode,
        team_join_code_expires_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
      })
      .eq('id', teamId);
    
    if (updateError) throw updateError;
    
    return newCode;
  }
};