import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface TeamPrivacySettings {
  showScoresToParents: boolean;
  showScoresToPlayers: boolean;
  showPlayerStatsToParents: boolean;
  showPlayerStatsToPlayers: boolean;
  hideEditButtonFromParents: boolean;
  hideTeamSelectionFromParents: boolean;
  hideMatchReportFromParents: boolean;
  hideDeleteButtonFromParents: boolean;
  hideGameDayFromParents: boolean;
  hideGameDayFromPlayers: boolean;
  hideSetupFromParents: boolean;
  hideSetupFromPlayers: boolean;
  hideFormationFromParents: boolean;
  hideFormationFromPlayers: boolean;
}

const UNSET: TeamPrivacySettings = {
  showScoresToParents: true,
  showScoresToPlayers: true,
  showPlayerStatsToParents: true,
  showPlayerStatsToPlayers: true,
  hideEditButtonFromParents: false,
  hideTeamSelectionFromParents: false,
  hideMatchReportFromParents: false,
  hideDeleteButtonFromParents: false,
  hideGameDayFromParents: true,
  hideGameDayFromPlayers: true,
  hideSetupFromParents: true,
  hideSetupFromPlayers: true,
  hideFormationFromParents: true,
  hideFormationFromPlayers: true
};

export const teamPrivacyKey = (teamId: string) => ['team-privacy', teamId];

/** What a team shows its families. Asked once for each team, however many of its events are on the page. */
export const useTeamPrivacy = (teamId: string) => {
  const asked = useQuery({
    queryKey: teamPrivacyKey(teamId),
    enabled: !!teamId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<TeamPrivacySettings> => {
      const { data, error } = await supabase.from('team_privacy_settings').select('*').eq('team_id', teamId).maybeSingle();
      if (error) throw error;
      if (!data) return UNSET;
      return {
        showScoresToParents: data.show_scores_to_parents ?? true,
        showScoresToPlayers: data.show_scores_to_players ?? true,
        showPlayerStatsToParents: data.show_player_stats_to_parents ?? true,
        showPlayerStatsToPlayers: data.show_player_stats_to_players ?? true,
        hideEditButtonFromParents: data.hide_edit_button_from_parents ?? false,
        hideTeamSelectionFromParents: data.hide_team_selection_from_parents ?? false,
        hideMatchReportFromParents: data.hide_match_report_from_parents ?? false,
        hideDeleteButtonFromParents: data.hide_delete_button_from_parents ?? false,
        hideGameDayFromParents: data.hide_gameday_from_parents ?? true,
        hideGameDayFromPlayers: data.hide_gameday_from_players ?? true,
        hideSetupFromParents: data.hide_setup_from_parents ?? true,
        hideSetupFromPlayers: data.hide_setup_from_players ?? true,
        hideFormationFromParents: data.hide_formation_from_parents ?? true,
        hideFormationFromPlayers: data.hide_formation_from_players ?? true
      };
    },
  });
  return { settings: asked.data ?? UNSET, loading: asked.isLoading };
};
