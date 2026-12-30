
// OFFLINE CAPABLE — cached via localStorage, last updated 2026-06-08
// Screens: Team Manager (teams list). Cache key: offline_teams_<userId>
// Strategy: serve localStorage instantly on mount, refresh in background.

import { AcademyMark, ofKind, TeamKindFilter, type TeamKind } from '@/components/academy/AcademyTeams';
import { useAcademyTeams } from '@/hooks/useAcademyTeams';
import { everyAnswer } from '@/lib/every-row';
import { useState, useEffect, useRef } from 'react';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { readCache, writeCache, staleLabel, staleMins } from '@/lib/offlineCache';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Search, Plus, Settings, Users, Trophy, Calendar } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useClubContext } from '@/contexts/ClubContext';
import { useTeamContext } from '@/contexts/TeamContext';
import { LoadingSpinner } from '@/components/ui/loading-spinner';

interface Team {
  id: string;
  name: string;
  age_group: string;
  logo_url?: string;
  player_count: number;
  upcoming_events: number;
  season_start?: string;
  season_end?: string;
}

export default function TeamManagementMobile() {
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const { user } = useAuth();
  const { filteredTeams: clubTeams } = useClubContext();
  const { currentTeam } = useTeamContext();
  const [kind, setKind] = useState<TeamKind>('all');
  const academyTeams = useAcademyTeams();
  const [teamsData, setTeamsData] = useState<Team[]>([]);
  const [staleSavedAt, setStaleSavedAt] = useState<number | null>(null);
  const teamsCacheKeyRef = useRef<string | null>(null);

  useEffect(() => {
    // Build cache key from the user — teams are per-user
    const cacheKey = user?.id ? `offline_teams_${user.id}` : null;
    teamsCacheKeyRef.current = cacheKey;

    if (cacheKey) {
      const cached = readCache<Team[]>(cacheKey);
      if (import.meta.env.DEV) {
        console.debug(`[offline-cache] ${cacheKey}`, cached?.data?.length ? `HIT (${cached.data.length} teams)` : 'MISS');
      }
      if (cached?.data?.length) {
        setTeamsData(cached.data);
        setStaleSavedAt(cached.savedAt);
        setLoading(false);
      }
    }

    loadTeamsData();
  }, [clubTeams]);

  const loadTeamsData = async () => {
    try {
      if (!clubTeams || clubTeams.length === 0) {
        setTeamsData([]);
        setLoading(false);
        return;
      }
      
      const teamIds = clubTeams.map(t => t.id);
      
      const today = new Date().toISOString().split('T')[0];

      const [{ data, error }, { data: upcomingData }] = await Promise.all([
        supabase
          .from('teams')
          .select(`
            id,
            name,
            age_group,
            logo_url,
            season_start,
            season_end,
            players(id, status)
          `)
          .in('id', teamIds)
          .order('name'),
        everyAnswer((from, to) => supabase
          .from('events')
          .select('team_id')
          .in('team_id', teamIds)
          .gte('date', today)
          .order('id')
          .range(from, to))
      ]);

      if (error) throw error;

      // Count upcoming events per team
      const upcomingCountByTeam: Record<string, number> = {};
      (upcomingData || []).forEach((e: any) => {
        upcomingCountByTeam[e.team_id] = (upcomingCountByTeam[e.team_id] || 0) + 1;
      });

      const transformedTeams: Team[] = (data || []).map((team: any) => ({
        id: team.id,
        name: team.name,
        age_group: team.age_group || 'Unknown',
        logo_url: team.logo_url,
        player_count: (team.players ?? []).filter((player: { status: string | null }) => player.status !== 'left').length,
        upcoming_events: upcomingCountByTeam[team.id] || 0,
        season_start: team.season_start,
        season_end: team.season_end
      }));
      
      setTeamsData(transformedTeams);
      // Write fresh data to offline cache
      if (teamsCacheKeyRef.current) {
        writeCache(teamsCacheKeyRef.current, transformedTeams);
      }
      setStaleSavedAt(null);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to load teams',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredTeams = teamsData.filter(team =>
    team.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    team.age_group.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  return (
    <MobileLayout>
      {staleLabel(staleSavedAt ? staleMins({ data: teamsData, savedAt: staleSavedAt }) : null) && (
        <div className="flex items-center justify-center gap-1.5 py-1 px-3 bg-warning/15 border-b border-warning">
          <span className="text-xs text-warning">
            {staleLabel(staleMins({ data: teamsData, savedAt: staleSavedAt! }))} · Offline mode
          </span>
        </div>
      )}
      <div className="space-y-4">
        {/* Search and Actions */}
        <div className="flex gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search teams..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 h-12"
            />
          </div>
          <Button aria-label="Add" size="sm" className="h-12 px-3">
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <TeamKindFilter teams={filteredTeams} value={kind} onChange={setKind} />

        {/* Teams List */}
        <div className="space-y-3">
          {loading ? (
            <div className="text-center py-8">
              <LoadingSpinner size="md" message="Loading teams..." />
            </div>
          ) : filteredTeams.length === 0 ? (
            <div className="text-center py-8">
              <Trophy className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No teams found</p>
            </div>
          ) : (
            filteredTeams.filter(ofKind(kind, academyTeams)).map((team) => (
              <Card key={team.id} className="touch-manipulation">
                <CardContent className="p-4">
                  <div className="flex items-center space-x-4">
                    <Avatar className="h-12 w-12">
                      {team.logo_url ? (
                        <AvatarImage src={team.logo_url} alt={team.name} />
                      ) : (
                        <AvatarFallback className="text-lg font-medium">
                          {getInitials(team.name)}
                        </AvatarFallback>
                      )}
                    </Avatar>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-2 font-medium text-lg"><span className="truncate">{team.name}</span><AcademyMark teamId={team.id} /></h3>
                        <Button aria-label="Settings" variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <Settings className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex items-center space-x-2 mt-1">
                        <Badge variant="outline" className="text-xs">
                          {team.age_group}
                        </Badge>
                        <div className="flex items-center text-sm text-muted-foreground">
                          <Users className="h-3 w-3 mr-1" />
                          <span>{team.player_count} players</span>
                        </div>
                        <div className="flex items-center text-sm text-muted-foreground">
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>{team.upcoming_events} events</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </MobileLayout>
  );
}
