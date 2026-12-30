import { AcademyMark, ofKind, TeamKindFilter, type TeamKind } from '@/components/academy/AcademyTeams';
import { useAcademyTeams } from '@/hooks/useAcademyTeams';
import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TeamForm } from '@/components/teams/TeamForm';
import { TeamSettingsModal } from '@/components/teams/TeamSettingsModal';
import { StaffManagementModal } from '@/components/teams/StaffManagementModal';
import { CodeManagementModal } from '@/components/codes/CodeManagementModal';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { useSmartView } from '@/contexts/SmartViewContext';
import { useClubContext } from '@/contexts/ClubContext';
import { useToast } from '@/hooks/use-toast';
import { startTeam } from '@/lib/joining';
import { supabase } from '@/integrations/supabase/client';
import { Team, Club, SubscriptionType, GameFormat } from '@/types/index';
import { Plus, QrCode, Search, Settings, UserPlus } from 'lucide-react';
import { EmptyNote, PageHeader } from '@/components/layout/PageHeader';
import { Crest } from '@/components/layout/TeamPicker';
import { EnhancedKitAvatar } from '@/components/shared/EnhancedKitAvatar';
import { LoadingSpinner } from '@/components/ui/loading-spinner';

interface ExtendedTeam extends Team {
  clubName?: string | undefined;
  playerCount?: number;
}

const seasonOf = (team: Team) => {
  const from = team.seasonStart?.slice(0, 4), to = team.seasonEnd?.slice(2, 4);
  return from && to ? `${from}/${to} season` : null;
};

const TeamManagement = () => {
  const { clubs, refreshUserData, user } = useAuth();
  const { filteredTeams: teams } = useClubContext();
  const { isGlobalAdmin, isClubAdmin } = useAuthorization();
  const { currentView } = useSmartView();
  const [kind, setKind] = useState<TeamKind>('all');
  const academyTeams = useAcademyTeams();
  const [allTeams, setAllTeams] = useState<ExtendedTeam[]>([]);
  const [filteredTeams, setFilteredTeams] = useState<ExtendedTeam[]>([]);
  const [allClubs, setAllClubs] = useState<Club[]>([]);
  const [linkedTeams, setLinkedTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClub, setSelectedClub] = useState<string>('all');
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<string>('all');
  const [isTeamDialogOpen, setIsTeamDialogOpen] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isCodeManagementModalOpen, setIsCodeManagementModalOpen] = useState(false);
  const [codeManagementTeamId, setCodeManagementTeamId] = useState<string>('');
  const { toast } = useToast();

  const isAdminUser = isGlobalAdmin || isClubAdmin();

  useEffect(() => {
    loadData();
  }, [teams, clubs, currentView]);

  useEffect(() => {
    filterTeams();
  }, [allTeams, searchTerm, selectedClub, selectedAgeGroup]);

  const loadData = async () => {
    try {
      setLoading(true);
      logger.log('Loading data for view:', currentView);
      await Promise.all([
        loadAllClubs(),
        loadTeamsForCurrentRole(),
        loadLinkedTeams()
      ]);
    } finally {
      setLoading(false);
    }
  };

  const loadTeamsForCurrentRole = async () => {
    // Global/club admins always see all teams regardless of current view state
    if (isGlobalAdmin) return loadAllTeams();
    if (isClubAdmin()) return loadClubTeams();

    switch (currentView) {
      case 'global_admin':
        return loadAllTeams();
      case 'club_admin':
        return loadClubTeams();
      case 'team_manager':
      case 'coach':
        return loadUserTeams();
      case 'parent':
        return loadParentTeams();
      default:
        return loadUserTeams();
    }
  };

  const loadClubTeams = async () => {
    if (!clubs || clubs.length === 0) {
      logger.log('No clubs available for loading teams');
      return;
    }
    
    try {
      const clubIds = clubs.map(club => club.id);
      logger.log('Loading teams for club IDs:', clubIds);
      
      const { data, error } = await supabase
        .from('teams')
        .select(`
          *,
          clubs!teams_club_id_fkey (name),
          players (id, status)
        `)
        .in('club_id', clubIds)
        .order('name');

      if (error) throw error;

      logger.log('Loaded teams data:', data);

      const convertedTeams: ExtendedTeam[] = (data || []).map(team => ({
        id: team.id,
        name: team.name,
        ageGroup: team.age_group,
        seasonStart: team.season_start,
        seasonEnd: team.season_end,
        clubId: team.club_id as string,
        yearGroupId: team.year_group_id as string,
        gameFormat: team.game_format as GameFormat,
        subscriptionType: (team.subscription_type as SubscriptionType) || 'free',
        performanceCategories: team.performance_categories || [],
        kitIcons: typeof team.kit_icons === 'object' && team.kit_icons !== null ? 
          team.kit_icons as { home: string; away: string; training: string; goalkeeper: string; } : 
          { home: '', away: '', training: '', goalkeeper: '' },
        logoUrl: team.logo_url,
        kitDesigns: team.kit_designs ? team.kit_designs as any : undefined,
        managerName: team.manager_name as string,
        managerEmail: team.manager_email as string,
        managerPhone: team.manager_phone as string,
        gameDuration: team.game_duration || 90,
        createdAt: team.created_at as string,
        updatedAt: team.updated_at as string,
        clubName: team.clubs?.name,
        playerCount: (team.players ?? []).filter((player) => player.status !== 'left').length,
        isReadOnly: false // Club admins can edit all teams in their clubs
      }));

      logger.log('Converted teams:', convertedTeams.length, 'teams');
      setAllTeams(convertedTeams);
    } catch (error) {
      logger.error('Error loading club teams:', error);
    }
  };

  const loadParentTeams = async () => {
    const convertedTeams: ExtendedTeam[] = teams.map(team => ({
      ...team,
      clubName: getClubName(team.clubId),
      isReadOnly: true // Parents can only view teams
    }));
    
    logger.log('Parent teams loaded:', convertedTeams.length);
    setAllTeams(convertedTeams);
  };

  const loadAllClubs = async () => {
    try {
      // Scope to the user's clubs — avoid loading the entire clubs table
      const { data: userClubLinks } = await supabase
        .from('user_clubs')
        .select('club_id')
        .eq('user_id', user?.id || '');

      const clubIds = (userClubLinks || []).map(uc => uc.club_id);
      if (clubIds.length === 0) { setAllClubs([]); return; }

      const { data, error } = await supabase
        .from('clubs')
        .select('*')
        .in('id', clubIds);
      if (error) throw error;

      const convertedClubs: Club[] = (data || []).map(club => ({
        id: club.id,
        name: club.name,
        referenceNumber: club.reference_number as string,
        serialNumber: club.serial_number as string,
        subscriptionType: (club.subscription_type as SubscriptionType) || 'free',
        logoUrl: club.logo_url,
        createdAt: club.created_at as string,
        updatedAt: club.updated_at as string
      }));

      setAllClubs(convertedClubs);
    } catch (error) {
      logger.error('Error loading clubs:', error);
    }
  };

  const loadAllTeams = async () => {
    if (!isAdminUser) return;

    try {
      const { data, error } = await supabase
        .from('teams')
        .select(`
          *,
          clubs!teams_club_id_fkey (name),
          players (id, status)
        `)
        .order('name');

      if (error) throw error;

      const convertedTeams: ExtendedTeam[] = (data || []).map(team => ({
        id: team.id,
        name: team.name,
        ageGroup: team.age_group,
        seasonStart: team.season_start,
        seasonEnd: team.season_end,
        clubId: team.club_id as string,
        yearGroupId: team.year_group_id as string,
        gameFormat: team.game_format as GameFormat,
        subscriptionType: (team.subscription_type as SubscriptionType) || 'free',
        performanceCategories: team.performance_categories || [],
        kitIcons: typeof team.kit_icons === 'object' && team.kit_icons !== null ? 
          team.kit_icons as { home: string; away: string; training: string; goalkeeper: string; } : 
          { home: '', away: '', training: '', goalkeeper: '' },
        logoUrl: team.logo_url,
        kitDesigns: team.kit_designs ? team.kit_designs as any : undefined,
        managerName: team.manager_name as string,
        managerEmail: team.manager_email as string,
        managerPhone: team.manager_phone as string,
        gameDuration: team.game_duration || 90,
        createdAt: team.created_at as string,
        updatedAt: team.updated_at as string,
        clubName: team.clubs?.name,
        playerCount: (team.players ?? []).filter((player) => player.status !== 'left').length,
        isReadOnly: isGlobalAdmin ? false : !isUserTeamAdmin(team.id)
      }));

      setAllTeams(convertedTeams);
    } catch (error) {
      logger.error('Error loading all teams:', error);
    }
  };

  const loadUserTeams = async () => {
    const convertedTeams: ExtendedTeam[] = teams.map(team => ({
      ...team,
      clubName: getClubName(team.clubId),
      isReadOnly: false // Team managers can edit their teams
    }));

    logger.log('User teams loaded:', convertedTeams.length);
    setAllTeams(convertedTeams);
  };

  const loadLinkedTeams = async () => {
    if (!clubs || clubs.length === 0) return;

    try {
      const clubIds = clubs.map(club => club.id);
      const userTeamIds = teams?.map(t => t.id) || [];
      
      const { data: inTheClub, error } = await supabase
        .from('teams')
        .select('*')
        .in('club_id', clubIds);
      const data = inTheClub?.filter((team) => !userTeamIds.includes(team.id));

      if (error) throw error;
      
      const convertedTeams: Team[] = (data || []).map(team => ({
        id: team.id,
        name: team.name,
        ageGroup: team.age_group,
        seasonStart: team.season_start,
        seasonEnd: team.season_end,
        clubId: team.club_id as string,
        yearGroupId: team.year_group_id as string,
        gameFormat: team.game_format as GameFormat,
        subscriptionType: (team.subscription_type as SubscriptionType) || 'free',
        performanceCategories: team.performance_categories || [],
        kitIcons: typeof team.kit_icons === 'object' && team.kit_icons !== null ? 
          team.kit_icons as { home: string; away: string; training: string; goalkeeper: string; } : 
          { home: '', away: '', training: '', goalkeeper: '' },
        logoUrl: team.logo_url,
        kitDesigns: team.kit_designs ? team.kit_designs as any : undefined,
        managerName: team.manager_name as string,
        managerEmail: team.manager_email as string,
        managerPhone: team.manager_phone as string,
        gameDuration: team.game_duration || 90,
        createdAt: team.created_at as string,
        updatedAt: team.updated_at as string,
        isReadOnly: true
      }));

      setLinkedTeams(convertedTeams);
    } catch (error) {
      logger.error('Error loading linked teams:', error);
    }
  };

  const isUserTeamAdmin = (teamId: string) => {
    // Check if user is admin/manager of this specific team
    const userTeam = teams.find(t => t.id === teamId);
    if (!userTeam) return false;
    
    // For now, since we don't have userRole on Team interface, check if team exists in user's teams
    // This means user has some role on the team
    return true; // If user has the team, they can manage it
  };

  const shouldShowFilters = () => {
    return currentView === 'global_admin' || currentView === 'club_admin';
  };

  const filterTeams = () => {
    let filtered = [...allTeams];

    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      filtered = filtered.filter(team =>
        team.name.toLowerCase().includes(search) ||
        team.ageGroup.toLowerCase().includes(search) ||
        team.clubName?.toLowerCase().includes(search)
      );
    }

    if (selectedClub !== 'all') {
      if (selectedClub === 'independent') {
        filtered = filtered.filter(team => !team.clubId);
      } else {
        filtered = filtered.filter(team => team.clubId === selectedClub);
      }
    }

    if (selectedAgeGroup !== 'all') {
      filtered = filtered.filter(team => team.ageGroup === selectedAgeGroup);
    }

    setFilteredTeams(filtered);
  };

  /** Undefined for a club this person doesn't belong to: a team's manager may never have been added to its club. */
  const getClubName = (clubId?: string): string | undefined => {
    if (!clubId) return undefined;
    const club = allClubs.find(c => c.id === clubId) || clubs?.find(c => c.id === clubId);
    return club?.name;
  };

  const getUniqueAgeGroups = () => {
    return Array.from(new Set(allTeams.map(team => team.ageGroup))).sort();
  };

  const handleCreateTeam = async (teamData: Partial<Team>) => {
    try {
      // The team and its manager are made in one step; the rest of the form is then saved by that manager.
      const { teamId } = await startTeam(supabase, {
        name: teamData.name as string,
        ageGroup: teamData.ageGroup as string,
        format: teamData.gameFormat as GameFormat,
      });
      const { error } = await supabase.from('teams').update({
        ...(teamData.seasonStart ? { season_start: teamData.seasonStart } : {}),
        ...(teamData.seasonEnd ? { season_end: teamData.seasonEnd } : {}),
        club_id: teamData.clubId || null,
        subscription_type: teamData.subscriptionType || 'free',
        performance_categories: teamData.performanceCategories || [],
        kit_icons: teamData.kitIcons || { home: '', away: '', training: '', goalkeeper: '' },
        logo_url: teamData.logoUrl ?? null,
        manager_name: teamData.managerName ?? null,
        manager_email: teamData.managerEmail ?? null,
        manager_phone: teamData.managerPhone ?? null,
      }).eq('id', teamId);

      if (error) {
        logger.error('Team created, but its other details were not saved:', error);
        toast({ title: 'Some details were not saved', description: 'Add them again in the team settings.', variant: 'destructive' });
      }

      await refreshUserData();
      loadData();
      setIsTeamDialogOpen(false);
      
      toast({
        title: 'Team created',
        description: `${teamData.name} has been created successfully.`,
      });
    } catch (error: any) {
      logger.error('Error creating team:', error);
      toast({
        title: 'Error creating team',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const TeamCard = ({ team, isLinked = false }: { team: ExtendedTeam; isLinked?: boolean }) => (
    <article className="flex flex-col rounded-lg bg-card p-4">
      <div className="flex items-center gap-3">
        <Crest name={team.name} src={team.logoUrl} size={44} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-semibold leading-[22px]">{team.name}</h3>
          <p className="truncate text-[13px] leading-[18px] text-muted-foreground">
            {[team.ageGroup, team.gameFormat, team.playerCount !== undefined ? `${team.playerCount} players` : null].filter(Boolean).join(' · ')}
          </p>
        </div>
        {team.kitDesigns?.home ? <EnhancedKitAvatar design={team.kitDesigns.home} size="md" /> : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <span>{[team.clubName, seasonOf(team)].filter(Boolean).join(' · ')}</span>
        <AcademyMark teamId={team.id} />
        {isLinked ? <Badge variant="outline">Linked</Badge> : null}
        {team.isReadOnly ? <Badge variant="secondary">View only</Badge> : null}
      </div>
      <div className="mt-auto flex gap-1.5 border-t border-border pt-3 [&>*]:flex-1" style={{ marginTop: 12 }}>
        <Button variant="outline" size="sm" onClick={() => { setSelectedTeam(team); setIsSettingsModalOpen(true); }}><Settings />Settings</Button>
        <Button variant="ghost" size="sm" onClick={() => { setSelectedTeam(team); setIsStaffModalOpen(true); }}><UserPlus />Staff</Button>
        {!team.isReadOnly ? <Button variant="ghost" size="sm" onClick={() => { setCodeManagementTeamId(team.id); setIsCodeManagementModalOpen(true); }}><QrCode />Codes</Button> : null}
      </div>
    </article>
  );

  if (loading) {
    return (
      <SafeDashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
            <p>Loading teams...</p>
          </div>
        </div>
      </SafeDashboardLayout>
    );
  }

  return (
    <SafeDashboardLayout>
      <div className="space-y-6">
        <PageHeader
          title="Teams"
          detail={`${filteredTeams.length} ${filteredTeams.length === 1 ? 'team' : 'teams'}`}
          actions={<Button onClick={() => { setSelectedTeam(null); setIsTeamDialogOpen(true); }}><Plus />Add team</Button>}
        />
        <Dialog open={isTeamDialogOpen} onOpenChange={setIsTeamDialogOpen}>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Add a team</DialogTitle>
                <DialogDescription>
                  You become its manager, and can invite the rest of the staff.
                </DialogDescription>
              </DialogHeader>
              <TeamForm 
                team={null} 
                clubs={allClubs || []}
                onSubmit={handleCreateTeam} 
                onCancel={() => setIsTeamDialogOpen(false)}
              />
            </DialogContent>
          </Dialog>

        <div className="flex flex-wrap items-center gap-3">
          {shouldShowFilters() && allTeams.length > 3 ? (
            <>
              <div className="relative w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input aria-label="Find a team" placeholder="Name, age group or club" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
              </div>
              {allClubs.length > 1 || currentView === 'global_admin' ? (
                <Select value={selectedClub} onValueChange={setSelectedClub}>
                  <SelectTrigger className="w-52" aria-label="Club"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All clubs</SelectItem>
                    <SelectItem value="independent">No club</SelectItem>
                    {allClubs.map((club) => <SelectItem key={club.id} value={club.id}>{club.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : null}
              <Select value={selectedAgeGroup} onValueChange={setSelectedAgeGroup}>
                <SelectTrigger className="w-44" aria-label="Age group"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Every age</SelectItem>
                  {getUniqueAgeGroups().map((ageGroup) => <SelectItem key={ageGroup} value={ageGroup}>{ageGroup}</SelectItem>)}
                </SelectContent>
              </Select>
            </>
          ) : null}
          <TeamKindFilter teams={filteredTeams} value={kind} onChange={setKind} />
        </div>

        {filteredTeams.length === 0 ? (
          allTeams.length ? (
            <EmptyNote title="No team matches" action={<Button variant="outline" onClick={() => { setSearchTerm(''); setSelectedClub('all'); setSelectedAgeGroup('all'); }}>Show every team</Button>} />
          ) : (
            <EmptyNote title="No teams yet" action={<Button onClick={() => setIsTeamDialogOpen(true)}><Plus />Add team</Button>}>Start with one: its squad, schedule and training all belong to it.</EmptyNote>
          )
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredTeams.filter(ofKind(kind, academyTeams)).map((team) => (
              <TeamCard key={team.id} team={team} />
            ))}
            {!isAdminUser && linkedTeams.map((team) => (
              <TeamCard key={`linked-${team.id}`} team={{...team, clubName: getClubName(team.clubId)}} isLinked />
            ))}
          </div>
        )}

        {/* Modals */}
        {selectedTeam && (
          <>
            <TeamSettingsModal
              team={selectedTeam}
              isOpen={isSettingsModalOpen}
              onClose={() => {
                setIsSettingsModalOpen(false);
                setSelectedTeam(null);
              }}
              onUpdate={async () => {
                await refreshUserData();
                loadData();
              }}
            />
            <StaffManagementModal
              team={selectedTeam}
              isOpen={isStaffModalOpen}
              onClose={() => {
                setIsStaffModalOpen(false);
                setSelectedTeam(null);
              }}
              onUpdate={async () => {
                loadData();
              }}
            />
          </>
        )}

        <CodeManagementModal
          teamId={codeManagementTeamId}
          isOpen={isCodeManagementModalOpen}
          onClose={() => setIsCodeManagementModalOpen(false)}
        />
      </div>
    </SafeDashboardLayout>
  );
};

export default TeamManagement;