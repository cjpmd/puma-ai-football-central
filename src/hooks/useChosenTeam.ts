import { useEffect } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { useTeamContext } from '@/contexts/TeamContext';
import type { Team } from '@/types';

/**
 * The one team a page is about, for pages that can't show several at once. It follows the menu at the side; with
 * "All teams" chosen there it is the last team looked at, and picking another on the page changes it everywhere.
 */
export function useChosenTeam(): { team: Team | null; teams: Team[]; choose: (id: string) => void } {
  const { teams, allTeams } = useAuth();
  const { currentTeam, setCurrentTeam, availableTeams } = useTeamContext();
  const mine = availableTeams.length ? availableTeams : teams.length ? teams : allTeams;
  const team = mine.find((entry) => entry.id === currentTeam?.id) ?? mine[0] ?? null;
  // A link can name the team, such as a team's own page opening its staff.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('team');
    const named = wanted && mine.find((entry) => entry.id === wanted);
    if (named && named.id !== currentTeam?.id) setCurrentTeam(named);
    // Only when the teams arrive: after that the menu decides.
  }, [mine.length]);
  return { team, teams: mine, choose: (id) => { const next = mine.find((entry) => entry.id === id); if (next) setCurrentTeam(next); } };
}
