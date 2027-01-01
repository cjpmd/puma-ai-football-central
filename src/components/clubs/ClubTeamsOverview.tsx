
import { AcademyMark, ofKind, TeamKindFilter, type TeamKind } from '@/components/academy/AcademyTeams';
import { peopleWith, roleWords, type TeamPerson } from '@/lib/academy/staff';
import { loadTeamPeople } from '@/services/academySquadsService';
import { useAcademyTeams } from '@/hooks/useAcademyTeams';
import { everyRow } from '@/lib/every-row';
import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Users, Calendar, Trophy, ChevronRight } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

interface TeamSummary {
  id: string;
  name: string;
  ageGroup: string;
  gameFormat: string;
  playerCount: number;
  staff: TeamPerson[];
  upcomingEventsCount: number;
  recentEventTitle?: string | undefined;
  recentEventDate?: string | undefined;
}

interface ClubTeamsOverviewProps {
  clubId: string;
  clubName: string;
  onViewTeamDetails?: (teamId: string) => void;
}

export const ClubTeamsOverview: React.FC<ClubTeamsOverviewProps> = ({
  clubId,
  clubName,
  onViewTeamDetails
}) => {
  const [kind, setKind] = useState<TeamKind>('all');
  const academyTeams = useAcademyTeams();
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalStats, setTotalStats] = useState({
    totalPlayers: 0,
    totalStaff: 0,
    totalEvents: 0,
    playersByAgeGroup: {} as Record<string, number>
  });
  const { toast } = useToast();

  useEffect(() => {
    if (clubId) {
      loadClubTeamsOverview();
    }
  }, [clubId]);

  const loadClubTeamsOverview = async () => {
    try {
      setLoading(true);
      logger.log('Loading club teams overview for club:', clubId);

      // Get all teams linked to this club via club_id (source of truth)
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('*')
        .eq('club_id', clubId);

      if (teamsError) {
        logger.error('Error fetching club teams:', teamsError);
        throw teamsError;
      }

      if (!teamsData || teamsData.length === 0) {
        setTeams([]);
        return;
      }

      const teamIds = teamsData.map(t => t.id);

      // How many players and staff each team has, and what is coming up
      const [playersData, staffData, eventsData] = await Promise.all([
        everyRow((from, to) => supabase.from('players').select('team_id').in('team_id', teamIds).eq('status', 'active').order('id').range(from, to)),
        // The team's own staff and, for an academy squad, the academy staff who work with it.
        loadTeamPeople(teamIds),
        everyRow((from, to) => supabase.from('events').select('team_id, title, date').in('team_id', teamIds).gte('date', new Date().toISOString().slice(0, 10)).order('date').order('id').range(from, to)),
      ]);

      // Calculate stats for each team
      const teamSummaries: TeamSummary[] = teamsData.map(team => {
        const playerCount = playersData?.filter(p => p.team_id === team.id).length || 0;
        const teamEvents = eventsData?.filter(e => e.team_id === team.id) || [];
        const upcomingEventsCount = teamEvents.length;
        const recentEvent = teamEvents[0];

        return {
          id: team.id,
          name: team.name,
          ageGroup: team.age_group || 'Unknown',
          gameFormat: team.game_format || 'Unknown',
          playerCount,
          staff: peopleWith(staffData, team.id),
          upcomingEventsCount,
          recentEventTitle: recentEvent?.title,
          recentEventDate: recentEvent?.date
        };
      });

      // Calculate total stats
      const totalPlayers = teamSummaries.reduce((sum, team) => sum + team.playerCount, 0);
      // Somebody who works with three teams is still one person.
      const totalStaff = new Set(staffData.map((person) => person.id)).size;
      const totalEvents = teamSummaries.reduce((sum, team) => sum + team.upcomingEventsCount, 0);
      
      const playersByAgeGroup = teamSummaries.reduce((acc, team) => {
        acc[team.ageGroup] = (acc[team.ageGroup] || 0) + team.playerCount;
        return acc;
      }, {} as Record<string, number>);

      setTeams(teamSummaries);
      setTotalStats({
        totalPlayers,
        totalStaff,
        totalEvents,
        playersByAgeGroup
      });

    } catch (error: any) {
      logger.error('Error loading club teams overview:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to load club teams overview',
        variant: 'destructive',
      });
      setTeams([]);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-GB', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p>Loading club overview...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Players</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStats.totalPlayers}</div>
            <div className="text-xs text-muted-foreground mt-1">
              Across {teams.length} team{teams.length !== 1 ? 's' : ''}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Staff</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStats.totalStaff}</div>
            <div className="text-xs text-muted-foreground mt-1">
              People working with these teams
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Upcoming Events</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalStats.totalEvents}</div>
            <div className="text-xs text-muted-foreground mt-1">
              All teams combined
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Age Groups</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Object.keys(totalStats.playersByAgeGroup).length}</div>
            <div className="text-xs text-muted-foreground mt-1">
              Different age groups
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Players by Age Group */}
      {Object.keys(totalStats.playersByAgeGroup).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Players by Age Group</CardTitle>
            <CardDescription>Distribution of players across different age groups</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-2">
              {Object.entries(totalStats.playersByAgeGroup).map(([ageGroup, count]) => (
                <div key={ageGroup} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                  <span className="font-medium">{ageGroup}</span>
                  <Badge variant="secondary">{count} player{count !== 1 ? 's' : ''}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Teams List */}
      <Card>
        <CardHeader>
          <CardTitle>Teams Overview</CardTitle>
          <CardDescription>Summary of all teams linked to {clubName}</CardDescription>
        </CardHeader>
        <CardContent>
          {teams.length === 0 ? (
            <div className="text-center py-8">
              <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-semibold mb-2">No Teams Linked</h3>
              <p className="text-muted-foreground">
                No teams are currently linked to this club.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <TeamKindFilter teams={teams} value={kind} onChange={setKind} />
              {teams.filter(ofKind(kind, academyTeams)).map((team) => (
                <Card key={team.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h4 className="font-semibold text-lg">{team.name}</h4>
                          <AcademyMark teamId={team.id} />
                          <Badge variant="outline">{team.ageGroup}</Badge>
                          <Badge variant="outline">{team.gameFormat}</Badge>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            <span>{team.playerCount} players</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            <span>{team.staff.length} staff</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            <span>{team.upcomingEventsCount} upcoming</span>
                          </div>
                          {team.recentEventTitle && team.recentEventDate && (
                            <div className="flex items-center gap-2">
                              <Trophy className="h-4 w-4 text-muted-foreground" />
                              <span className="truncate">
                                {team.recentEventTitle} - {formatDate(team.recentEventDate)}
                              </span>
                            </div>
                          )}
                        </div>
                        {team.staff.length > 0 && (
                          <ul aria-label={`${team.name} staff`} className="mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-3 text-sm">
                            {team.staff.map((person) => (
                              <li key={person.id} className="max-w-full sm:max-w-xs">
                                <span className="block font-medium">{person.name}</span>
                                <span className="block text-xs text-muted-foreground">{roleWords(person.roles)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      
                      {onViewTeamDetails && (
                        <Button aria-label="Next"
                          variant="ghost"
                          size="sm"
                          onClick={() => onViewTeamDetails(team.id)}
                          className="ml-4"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
