import { shownName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Player } from '@/types';
import { Clock, Target, Crown, Trophy, MapPin, Calendar, BarChart3, TrendingUp, History, CheckCircle, Goal, Shield, Square } from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { availabilityService } from '@/services/availabilityService';
import { format as formatDate } from 'date-fns';
import { useSeasonContext } from '@/hooks/useSeasonContext';

interface PlayerStatsModalProps {
  player: Player;
  isOpen: boolean;
  onClose: () => void;
}

export const PlayerStatsModal: React.FC<PlayerStatsModalProps> = ({
  player,
  isOpen,
  onClose
}) => {
  const stats = (player.matchStats as any) || {};
  const totalGames = stats.totalGames || 0;
  const totalMinutes = stats.totalMinutes || 0;
  const captainGames = stats.captainGames || 0;
  const potmCount = stats.playerOfTheMatchCount || 0;
  const minutesByPosition = stats.minutesByPosition || {};
  const recentGames = Array.isArray(stats.recentGames) ? stats.recentGames : [];
  const performanceCategoryStats = stats.performanceCategoryStats || {};

  // Availability state
  const [availabilityHistory, setAvailabilityHistory] = useState<any[]>([]);
  const [loadingAvailability, setLoadingAvailability] = useState(false);

  // Filter states
  const [statSeason, setStatSeason] = useState<string>('current');
  const [statClub, setStatClub] = useState<string>('current');
  const [teamSeasonDates, setTeamSeasonDates] = useState<{ start: string; end: string } | null>(null);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [transferTeamNames, setTransferTeamNames] = useState<Record<string, string>>({});

  const today = new Date().toISOString().split('T')[0] as string;
  const { allSeasons } = useSeasonContext(teamSeasonDates?.start ?? null, teamSeasonDates?.end ?? null);

  const topPositions = Object.entries(minutesByPosition)
    .filter(([pos]) => pos !== 'SUB' && pos !== 'TBD')
    .sort(([,a], [,b]) => (b as number) - (a as number))
    .slice(0, 3);

  const allPositions = Object.entries(minutesByPosition)
    .filter(([pos]) => pos !== 'SUB' && pos !== 'TBD')
    .sort(([,a], [,b]) => (b as number) - (a as number));

  const averageMinutes = totalGames > 0 ? Math.round(totalMinutes / totalGames) : 0;

  // Load availability data when modal opens
  useEffect(() => {
    if (isOpen && player.id) {
      setLoadingAvailability(true);
      availabilityService.getPlayerAvailabilityHistory(player.id)
        .then((data) => {
          setAvailabilityHistory(data);
        })
        .catch((error) => {
          logger.error('Error loading availability history:', error);
          setAvailabilityHistory([]);
        })
        .finally(() => {
          setLoadingAvailability(false);
        });
    }
  }, [isOpen, player.id]);

  useEffect(() => {
    if (!isOpen || !player.id) return;
    supabase
      .from('player_transfers')
      .select('from_team_id, to_team_id, transfer_date')
      .eq('player_id', player.id)
      .order('transfer_date', { ascending: true })
      .then(async ({ data }) => {
        const list = data || [];
        setTransfers(list);
        const ids = new Set<string>([player.team_id]);
        list.forEach((t: any) => {
          if (t.from_team_id) ids.add(t.from_team_id);
          if (t.to_team_id) ids.add(t.to_team_id);
        });
        const { data: teams } = await supabase.from('teams').select('id, name').in('id', Array.from(ids));
        const map: Record<string, string> = {};
        teams?.forEach((t: any) => { map[t.id] = t.name; });
        setTransferTeamNames(map);
      });
  }, [isOpen, player.id]);

  useEffect(() => {
    if (!isOpen || !player.team_id) return;
    supabase.from('teams').select('season_start, season_end').eq('id', player.team_id).single()
      .then(({ data }) => {
        if (data?.season_start && data?.season_end) {
          setTeamSeasonDates({ start: data.season_start, end: data.season_end });
        }
      });
  }, [isOpen, player.team_id]);

  type TeamPeriod = { teamId: string; teamName: string; from: string; to: string | null };

  const teamPeriods = useMemo((): TeamPeriod[] => {
    const currentId = player.team_id;
    if (transfers.length === 0) {
      return [{ teamId: currentId, teamName: transferTeamNames[currentId] || 'Current Team', from: '1970-01-01', to: null }];
    }
    const periods: TeamPeriod[] = [];
    const first = transfers[0];
    periods.push({ teamId: first.from_team_id, teamName: transferTeamNames[first.from_team_id] || 'Unknown Team', from: '1970-01-01', to: first.transfer_date });
    for (let i = 0; i < transfers.length - 1; i++) {
      const t = transfers[i], next = transfers[i + 1];
      periods.push({ teamId: t.to_team_id, teamName: transferTeamNames[t.to_team_id] || 'Unknown Team', from: t.transfer_date, to: next.transfer_date });
    }
    const last = transfers[transfers.length - 1];
    periods.push({ teamId: last.to_team_id, teamName: transferTeamNames[last.to_team_id] || 'Unknown Team', from: last.transfer_date, to: null });
    return periods;
  }, [transfers, transferTeamNames, player.team_id]);

  const currentPeriod = teamPeriods[teamPeriods.length - 1];
  const getGamePeriod = (game: any) =>
    teamPeriods.find(p => game.date >= p.from && (p.to === null || game.date < p.to)) ?? null;
  const currentTeamGames = recentGames.filter((game: any) => getGamePeriod(game)?.teamId === currentPeriod?.teamId);
  const gamesByPeriod = [...teamPeriods]
    .reverse()
    .map(period => ({ period, games: recentGames.filter((game: any) => getGamePeriod(game)?.teamId === period.teamId) }))
    .filter(({ games }) => games.length > 0);

  const currentSeasonDates = useMemo(() => {
    const active = allSeasons.find(s => s.type === 'season' && today >= s.start && today <= s.end);
    const lastCompleted = [...allSeasons].reverse().find(s => s.type === 'season' && s.end <= today);
    return active || lastCompleted || null;
  }, [allSeasons, today]);

  const availableSeasons = useMemo(() =>
    allSeasons.filter(s => s.type === 'season' && recentGames.some((g: any) => g.date >= s.start && g.date <= s.end)),
  [allSeasons, recentGames]);

  const selectedSeasonDates = useMemo(() => {
    if (statSeason === 'current') return currentSeasonDates;
    return allSeasons.find(s => s.label === statSeason) ?? null;
  }, [statSeason, allSeasons, currentSeasonDates]);

  const filteredGames = useMemo(() =>
    recentGames.filter((game: any) => {
      const inSeason = !selectedSeasonDates || (game.date >= selectedSeasonDates.start && game.date <= selectedSeasonDates.end);
      const inClub = statClub === 'all' || getGamePeriod(game)?.teamId === currentPeriod?.teamId;
      return inSeason && inClub;
    }),
  [recentGames, selectedSeasonDates, statClub, teamPeriods]);

  const filteredStats = useMemo(() => {
    const n = filteredGames.length;
    const mins = filteredGames.reduce((s: number, g: any) => s + (g.minutes || 0), 0);
    const pos = filteredGames.reduce((acc: Record<string, number>, g: any) => {
      if (g.minutesByPosition) Object.entries(g.minutesByPosition).forEach(([p, m]) => { acc[p] = (acc[p] || 0) + Number(m); });
      return acc;
    }, {} as Record<string, number>);
    const perf = filteredGames.reduce((acc: Record<string, any>, g: any) => {
      if (g.performanceCategory) {
        if (!acc[g.performanceCategory]) acc[g.performanceCategory] = { games: 0, minutes: 0, captainGames: 0, averageMinutes: 0 };
        acc[g.performanceCategory].games++;
        acc[g.performanceCategory].minutes += g.minutes || 0;
        if (g.captain) acc[g.performanceCategory].captainGames++;
      }
      return acc;
    }, {} as Record<string, any>);
    Object.values(perf).forEach((c: any) => { c.averageMinutes = c.games > 0 ? Math.round(c.minutes / c.games) : 0; });
    return {
      totalGames: n,
      totalMinutes: mins,
      captainGames: filteredGames.filter((g: any) => g.captain).length,
      potmCount: filteredGames.filter((g: any) => g.playerOfTheMatch).length,
      minutesByPosition: pos,
      performanceCategoryStats: perf,
      averageMinutes: n > 0 ? Math.round(mins / n) : 0,
    };
  }, [filteredGames]);

  const filteredTopPositions = Object.entries(filteredStats.minutesByPosition)
    .filter(([pos]) => pos !== 'SUB' && pos !== 'TBD')
    .sort(([,a], [,b]) => (b as number) - (a as number))
    .slice(0, 3);

  const filteredAllPositions = Object.entries(filteredStats.minutesByPosition)
    .filter(([pos]) => pos !== 'SUB' && pos !== 'TBD')
    .sort(([,a], [,b]) => (b as number) - (a as number));

  const filteredGamesByPeriod = useMemo(() =>
    [...teamPeriods].reverse()
      .map(period => ({ period, games: filteredGames.filter((game: any) => getGamePeriod(game)?.teamId === period.teamId) }))
      .filter(({ games }) => games.length > 0),
  [teamPeriods, filteredGames]);

  const filteredAvailabilityHistory = useMemo(() => {
    if (!selectedSeasonDates) return availabilityHistory;
    return availabilityHistory.filter((item: any) => {
      const dateStr = item.eventDate ? new Date(item.eventDate).toISOString().split('T')[0] : null;
      if (!dateStr) return true;
      return dateStr >= selectedSeasonDates.start && dateStr <= selectedSeasonDates.end;
    });
  }, [availabilityHistory, selectedSeasonDates]);

  const renderGameRow = (game: any, i: number) => (
    <div key={i} className="p-3 bg-muted/30 rounded-lg">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">vs {game.opponent || 'Unknown'}</span>
          {game.captain && <Crown className="h-3 w-3 text-warning" />}
          {game.playerOfTheMatch && <Trophy className="h-3 w-3 text-warning" />}
        </div>
        <span className="text-xs text-muted-foreground">{new Date(game.date).toLocaleDateString()}</span>
      </div>
      <div className="flex gap-4 text-xs">
        <div><span className="text-muted-foreground">Minutes: </span><span className="font-medium">{game.minutes}</span></div>
        {game.performanceCategory && (
          <div><span className="text-muted-foreground">Performance: </span><span className="font-medium">{game.performanceCategory}</span></div>
        )}
      </div>
      {game.minutesByPosition && Object.keys(game.minutesByPosition).length > 0 && (
        <div className="mt-2 pt-2 border-t">
          <span className="text-xs text-muted-foreground">Positions:</span>
          <div className="flex flex-wrap gap-1 mt-1">
            {Object.entries(game.minutesByPosition).map(([pos, mins]) => (
              <Badge key={pos} variant="outline" className="text-xs">{pos}: {Number(mins)}min</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="bottom" className="h-[90vh] flex flex-col">
        <SheetHeader className="border-b pb-4">
          <SheetTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Player Statistics
          </SheetTitle>
          <p className="text-sm text-muted-foreground">{shownName(player)}</p>
        </SheetHeader>
        
        {/* Season and club filter bar */}
        <div className="px-6 pt-3 pb-2 space-y-2 border-b">
          {allSeasons.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(['current', ...availableSeasons.map(s => s.label)] as string[]).map(s => (
                <button key={s} onClick={() => setStatSeason(s)}
                  className="flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors"
                  style={statSeason === s ? {
                    background: 'rgba(184,159,255,0.15)',
                    border: '1px solid rgba(184,159,255,0.35)',
                    color: '#b89fff',
                  } : {
                    background: 'rgba(255,255,255,0.06)',
                    border: '0.5px solid rgba(255,255,255,0.1)',
                    color: 'rgba(255,255,255,0.6)',
                  }}
                >
                  {s === 'current' ? 'Current' : s}
                </button>
              ))}
            </div>
          )}
          {teamPeriods.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(['current', 'all'] as const).map(c => (
                <button key={c} onClick={() => setStatClub(c)}
                  className="flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors"
                  style={statClub === c ? {
                    background: 'rgba(184,159,255,0.15)',
                    border: '1px solid rgba(184,159,255,0.35)',
                    color: '#b89fff',
                  } : {
                    background: 'rgba(255,255,255,0.06)',
                    border: '0.5px solid rgba(255,255,255,0.1)',
                    color: 'rgba(255,255,255,0.6)',
                  }}
                >
                  {c === 'current' ? 'Current Club' : 'All Clubs'}
                </button>
              ))}
            </div>
          )}
        </div>

        <Tabs defaultValue="summary" className="flex-1 flex flex-col min-h-0">
          <TabsList className="grid grid-cols-5 mt-4 h-12 text-xs w-[calc(100%-2rem)] mx-auto">
            <TabsTrigger value="summary" className="flex flex-col items-center gap-0.5 px-1">
              <Target className="h-3 w-3" />
              <span className="text-xs">Sum</span>
            </TabsTrigger>
            <TabsTrigger value="positions" className="flex flex-col items-center gap-0.5 px-1">
              <MapPin className="h-3 w-3" />
              <span className="text-xs">Pos</span>
            </TabsTrigger>
            <TabsTrigger value="performance" className="flex flex-col items-center gap-0.5 px-1">
              <TrendingUp className="h-3 w-3" />
              <span className="text-xs">Perf Cat</span>
            </TabsTrigger>
            <TabsTrigger value="availability" className="flex flex-col items-center gap-0.5 px-1">
              <CheckCircle className="h-3 w-3" />
              <span className="text-xs">Avail</span>
            </TabsTrigger>
            <TabsTrigger value="history" className="flex flex-col items-center gap-0.5 px-1">
              <History className="h-3 w-3" />
              <span className="text-xs">Hist</span>
            </TabsTrigger>
          </TabsList>
          
          <div className="flex-1 min-h-0 overflow-hidden">
            <TabsContent value="summary" className="h-full data-[state=active]:flex data-[state=active]:flex-col m-0 overflow-hidden">
              <ScrollArea className="flex-1 px-6 h-[60vh]">
                <div className="space-y-6 py-4">
              {/* Quick Stats */}
              <div className="grid grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Target className="h-4 w-4" />
                      Games
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{filteredStats.totalGames}</div>
                    <p className="text-xs text-muted-foreground">Total matches</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      Minutes
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{filteredStats.totalMinutes}</div>
                    <p className="text-xs text-muted-foreground">Avg: {filteredStats.averageMinutes} per game</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Crown className="h-4 w-4" />
                      Captain
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{filteredStats.captainGames}</div>
                    <p className="text-xs text-muted-foreground">Times as captain</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Trophy className="h-4 w-4" />
                      POTM
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{filteredStats.potmCount}</div>
                    <p className="text-xs text-muted-foreground">Player of the Match</p>
                  </CardContent>
                </Card>

                {/* Game Day Stats */}
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Goal className="h-4 w-4" />
                      Goals
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalGoals || 0}</div>
                    <p className="text-xs text-muted-foreground">Total goals scored</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Target className="h-4 w-4" />
                      Assists
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalAssists || 0}</div>
                    <p className="text-xs text-muted-foreground">Total assists</p>
                  </CardContent>
                </Card>

                {/* Saves - typically for goalkeepers */}
                {(stats.totalSaves || 0) > 0 && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Shield className="h-4 w-4" />
                        Saves
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{stats.totalSaves || 0}</div>
                      <p className="text-xs text-muted-foreground">Total saves</p>
                    </CardContent>
                  </Card>
                )}

                {/* Cards */}
                {((stats.yellowCards || 0) > 0 || (stats.redCards || 0) > 0) && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Square className="h-4 w-4 fill-warning text-warning" />
                        Cards
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1">
                          <Square className="h-4 w-4 fill-warning text-warning" />
                          <span className="text-xl font-bold">{stats.yellowCards || 0}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Square className="h-4 w-4 fill-destructive text-destructive" />
                          <span className="text-xl font-bold">{stats.redCards || 0}</span>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">Yellow / Red</p>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Top Positions */}
              {filteredTopPositions.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm flex items-center gap-2">
                      <MapPin className="h-4 w-4" />
                      Top Positions
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {filteredTopPositions.map(([position, minutes], index) => (
                        <div key={position} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">
                              {String(position)}
                            </Badge>
                            <span className="text-sm">{Number(minutes)} min</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            #{index + 1}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

                  {filteredStats.totalGames === 0 && (
                    <Card>
                      <CardContent className="py-8 text-center">
                        <p className="text-muted-foreground">No match statistics available</p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="positions" className="h-full data-[state=active]:flex data-[state=active]:flex-col m-0 overflow-hidden">
              <ScrollArea className="flex-1 px-6 h-[60vh]">
                <div className="space-y-4 py-4">
                  <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    All Positions
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {filteredAllPositions.length > 0 ? (
                    <div className="space-y-3">
                      {filteredAllPositions.map(([position, minutes], index) => (
                        <div key={position} className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs">
                              {String(position)}
                            </Badge>
                            <span className="text-sm font-medium">{String(position)}</span>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-medium">{Number(minutes)} min</div>
                            <div className="text-xs text-muted-foreground">
                              {filteredStats.totalMinutes > 0 ? Math.round((Number(minutes) / filteredStats.totalMinutes) * 100) : 0}% of total
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    ) : (
                      <p className="text-muted-foreground text-center py-8">No position data available</p>
                    )}
                  </CardContent>
                </Card>
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="performance" className="h-full data-[state=active]:flex data-[state=active]:flex-col m-0 overflow-hidden">
              <ScrollArea className="flex-1 px-6 h-[60vh]">
                <div className="space-y-4 py-4">
                  <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2">
                    <BarChart3 className="h-4 w-4" />
                    Performance Categories
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {Object.keys(filteredStats.performanceCategoryStats).length > 0 ? (
                    <div className="space-y-3">
                      {Object.entries(filteredStats.performanceCategoryStats).map(([category, stats]: [string, any]) => (
                        <div key={category} className="p-3 bg-muted/30 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium text-sm">{category}</h4>
                            <Badge variant="outline" className="text-xs">
                              {stats.games} games
                            </Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-4 text-xs">
                            <div>
                              <span className="text-muted-foreground">Total Minutes:</span>
                              <div className="font-medium">{stats.minutes}</div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Avg Minutes:</span>
                              <div className="font-medium">{stats.averageMinutes}</div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">As Captain:</span>
                              <div className="font-medium">{stats.captainGames}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    ) : (
                      <p className="text-muted-foreground text-center py-8">No performance category data available</p>
                    )}
                  </CardContent>
                </Card>
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="availability" className="h-full data-[state=active]:flex data-[state=active]:flex-col m-0 overflow-hidden">
              <ScrollArea className="flex-1 px-6 h-[60vh]">
                <div className="space-y-4 py-4">
                  {loadingAvailability ? (
                    <Card>
                      <CardContent className="py-8 text-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
                        <p className="mt-2 text-sm text-muted-foreground">Loading availability...</p>
                      </CardContent>
                    </Card>
                  ) : filteredAvailabilityHistory.length > 0 ? (
                    <>
                      {/* Summary Stats */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-sm flex items-center gap-2">
                            <CheckCircle className="h-4 w-4" />
                            Availability Summary
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          {(() => {
                            const eventTypeStats = filteredAvailabilityHistory.reduce((acc, item) => {
                              const eventType = item.eventType || 'Unknown';
                              if (!acc[eventType]) {
                                acc[eventType] = { total: 0, available: 0, unavailable: 0, pending: 0 };
                              }
                              acc[eventType].total++;
                              acc[eventType][item.status as 'available' | 'unavailable' | 'pending']++;
                              return acc;
                            }, {} as Record<string, { total: number; available: number; unavailable: number; pending: number }>);

                            return (
                              <div className="space-y-3">
                                {Object.entries(eventTypeStats).map(([eventType, stats]) => {
                                  const typedStats = stats as { total: number; available: number; unavailable: number; pending: number };
                                  return (
                                  <div key={eventType} className="p-3 bg-muted/30 rounded-lg">
                                    <div className="flex items-center justify-between mb-2">
                                      <h4 className="font-medium text-sm">{eventType}</h4>
                                      <Badge variant="outline" className="text-xs">
                                        {typedStats.total} events
                                      </Badge>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-xs">
                                      <div className="text-center">
                                        <div className="text-lg font-bold text-success">
                                          {typedStats.total > 0 ? Math.round((typedStats.available / typedStats.total) * 100) : 0}%
                                        </div>
                                        <div className="text-xs text-muted-foreground">Available</div>
                                      </div>
                                      <div className="text-center">
                                        <div className="text-lg font-bold text-destructive">
                                          {typedStats.total > 0 ? Math.round((typedStats.unavailable / typedStats.total) * 100) : 0}%
                                        </div>
                                        <div className="text-xs text-muted-foreground">Unavailable</div>
                                      </div>
                                      <div className="text-center">
                                        <div className="text-lg font-bold text-warning">
                                          {typedStats.total > 0 ? Math.round((typedStats.pending / typedStats.total) * 100) : 0}%
                                        </div>
                                        <div className="text-xs text-muted-foreground">Pending</div>
                                      </div>
                                    </div>
                                  </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </CardContent>
                      </Card>

                      {/* Recent Availability */}
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-sm flex items-center gap-2">
                            <Calendar className="h-4 w-4" />
                            Recent Events
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {filteredAvailabilityHistory.slice(0, 8).map((item, index) => (
                              <div key={`${item.id}-${index}`} className="flex items-center justify-between p-2 bg-muted/30 rounded-lg">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <Badge variant="outline" className="text-xs">
                                      {item.eventType}
                                    </Badge>
                                    <Badge 
                                      variant={
                                        item.status === 'available' ? 'default' :
                                        item.status === 'unavailable' ? 'destructive' :
                                        'secondary'
                                      }
                                      className={`text-xs ${
                                        item.status === 'available' ? 'bg-success hover:bg-success/90' :
                                        item.status === 'unavailable' ? 'bg-destructive hover:bg-destructive/90' :
                                        'bg-warning hover:bg-warning/90'
                                      }`}
                                    >
                                      {item.status}
                                    </Badge>
                                  </div>
                                  <div className="text-xs font-medium">
                                    {item.eventTitle || 'Untitled Event'}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {formatDate(item.eventDate, 'dd MMM yyyy')}
                                    {item.opponent && ` vs ${item.opponent}`}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    </>
                  ) : (
                    <Card>
                      <CardContent className="py-8 text-center">
                        <p className="text-muted-foreground">No availability history found</p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="history" className="h-full data-[state=active]:flex data-[state=active]:flex-col m-0 overflow-hidden">
              <ScrollArea className="flex-1 px-6 h-[60vh]">
                <div className="space-y-4 py-4">
                  {statClub === 'current' ? (
                    <Card>
                      <CardContent className="pt-4">
                        {filteredGames.length > 0 ? (
                          <div className="space-y-3">{filteredGames.map(renderGameRow)}</div>
                        ) : (
                          <p className="text-muted-foreground text-center py-8">No match history for current team</p>
                        )}
                      </CardContent>
                    </Card>
                  ) : filteredGamesByPeriod.length > 0 ? (
                    filteredGamesByPeriod.map(({ period, games }) => (
                      <Card key={`${period.teamId}-${period.from}`}>
                        <CardHeader className="pb-2">
                          <CardTitle className="text-sm">
                            {period.teamId === currentPeriod?.teamId
                              ? 'Match History'
                              : `Previous Club: ${period.teamName}`}
                          </CardTitle>
                          {period.teamId !== currentPeriod?.teamId && (
                            <p className="text-xs text-muted-foreground">
                              {new Date(period.from).toLocaleDateString()} –{' '}
                              {period.to ? new Date(period.to).toLocaleDateString() : 'Present'}
                            </p>
                          )}
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">{games.map(renderGameRow)}</div>
                        </CardContent>
                      </Card>
                    ))
                  ) : (
                    <Card>
                      <CardContent className="py-8 text-center">
                        <p className="text-muted-foreground">No match history available</p>
                      </CardContent>
                    </Card>
                  )}

                </div>
              </ScrollArea>
            </TabsContent>
          </div>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
};