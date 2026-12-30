import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { useNavigate } from '@/lib/router-compat';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ClubForm } from '@/components/clubs/ClubForm';
import { ClubDetailsModal } from '@/components/clubs/ClubDetailsModal';
import { ClubPlayerManagement } from '@/components/clubs/ClubPlayerManagement';
import { ClubCalendarEvents } from '@/components/clubs/ClubCalendarEvents';
import { ClubAnalytics } from '@/components/clubs/ClubAnalytics';
import { EmptyNote, PageHeader } from '@/components/layout/PageHeader';
import { Crest } from '@/components/layout/TeamPicker';
import { ClubTeamsOverview } from '@/components/clubs/ClubTeamsOverview';
import { ClubStaffManagement } from '@/components/clubs/ClubStaffManagement';
import { ClubTeamLinking } from '@/components/clubs/ClubTeamLinking';
import { LinkedClubCard } from '@/components/clubs/LinkedClubCard';
import { YearGroupManagement } from '@/components/clubs/YearGroupManagement';
import { ClubAcademySection } from '@/components/clubs/ClubAcademySection';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { supabase as supabaseClient } from '@/integrations/supabase/client';
const supabase = supabaseClient as any;
import { Club } from '@/types/index';
import { Plus, Settings } from 'lucide-react';

export const ClubManagement = () => {
  const { clubs, refreshUserData, teams, user } = useAuth();
  const navigate = useNavigate();
  const [linkedClubs, setLinkedClubs] = useState<Club[]>([]);
  const [isClubDialogOpen, setIsClubDialogOpen] = useState(false);
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [detailsClub, setDetailsClub] = useState<Club | null>(null);
  const [selectedClubForView, setSelectedClubForView] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'overview' | 'year-groups' | 'teams' | 'players' | 'calendar' | 'analytics' | 'staff' | 'academy'>('overview');
  const { toast } = useToast();


  useEffect(() => {
    loadLinkedClubs();
  }, [teams]);

  useEffect(() => {
    const allClubs = [...clubs, ...linkedClubs];
    if (allClubs.length === 1 && !selectedClubForView) {
      setSelectedClubForView(allClubs[0]!.id);
    }
  }, [clubs, linkedClubs, selectedClubForView]);

  const loadLinkedClubs = async () => {
    try {
      if (!teams || teams.length === 0) { setLinkedClubs([]); return; }
      const teamIds = teams.map(t => t.id);
      const { data: relations, error } = await supabase
        .from('club_teams')
        .select(`club_id, clubs!club_teams_club_id_fkey(id,name,reference_number,subscription_type,serial_number,logo_url,created_at,updated_at)`)
        .in('team_id', teamIds);
      if (error) { logger.error('Error loading linked clubs:', error); return; }
      const ownedIds = clubs.map(c => c.id);
      const linked = (relations || [])
        .filter((r: any) => r.clubs && !ownedIds.includes(r.clubs.id))
        .map((r: any) => ({
          id: r.clubs.id, name: r.clubs.name,
          referenceNumber: r.clubs.reference_number || undefined,
          subscriptionType: r.clubs.subscription_type as Club['subscriptionType'],
          serialNumber: r.clubs.serial_number, logoUrl: r.clubs.logo_url,
          createdAt: r.clubs.created_at, updatedAt: r.clubs.updated_at,
          userRole: 'team_member', isReadOnly: true, teams: [],
        }))
        .filter((c: any, i: number, arr: any[]) => arr.findIndex((x: any) => x.id === c.id) === i);
      setLinkedClubs(linked as Club[]);
    } catch (e) { logger.error('loadLinkedClubs error:', e); }
  };

  const handleCreateClub = async (clubData: Partial<Club>) => {
    try {
      const { error } = await supabase.from('clubs').insert([{
        name: clubData.name,
        reference_number: clubData.referenceNumber,
        subscription_type: clubData.subscriptionType || 'free',
        user_group_tier: clubData.userGroupTier || 'grassroots_junior',
        logo_url: clubData.logoUrl,
        nation: clubData.nation ?? null,
      }]);
      if (error) throw error;
      await refreshUserData();
      setIsClubDialogOpen(false);
      toast({ title: 'Club created', description: `${clubData.name} has been created successfully.` });
    } catch (e: any) {
      toast({ title: 'Error creating club', description: e.message, variant: 'destructive' });
    }
  };

  const handleUpdateClub = async (clubData: Partial<Club>) => {
    if (!selectedClub?.id) return;
    try {
      const { error } = await supabase.from('clubs').update({
        name: clubData.name, reference_number: clubData.referenceNumber,
        subscription_type: clubData.subscriptionType,
        user_group_tier: clubData.userGroupTier,
        logo_url: clubData.logoUrl,
        ...(clubData.nation ? { nation: clubData.nation } : {}),
      }).eq('id', selectedClub.id);
      if (error) throw error;
      await refreshUserData();
      setIsClubDialogOpen(false);
      toast({ title: 'Club updated', description: `${clubData.name} has been updated successfully.` });
    } catch (e: any) {
      toast({ title: 'Error updating club', description: e.message, variant: 'destructive' });
    }
  };


  const openEditClubDialog = (club: Club) => { setSelectedClub(club); setIsClubDialogOpen(true); };

  const ClubCard = ({ club, isLinked = false }: { club: Club; isLinked?: boolean }) => {
    const [teamCount, setTeamCount] = useState(0);
    useEffect(() => {
      supabase.from('club_teams').select('*', { count: 'exact', head: true }).eq('club_id', club.id)
        .then(({ count }: any) => setTeamCount(count || 0));
    }, [club.id]);
    return (
      <article className="rounded-lg bg-card p-4">
        <div className="flex items-center gap-3">
          <Crest name={club.name} src={club.logoUrl} size={48} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[17px] font-semibold leading-[22px]">{club.name}</h3>
            <p className="truncate text-[13px] leading-[18px] text-muted-foreground">{[`${teamCount} ${teamCount === 1 ? 'team' : 'teams'}`, club.referenceNumber, isLinked ? 'Linked' : null].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div className="mt-3 flex gap-1.5 border-t border-border pt-3 [&>*]:flex-1">
          <Button variant="outline" size="sm" onClick={() => { setSelectedClubForView(club.id); setActiveTab('overview'); }}>Open</Button>
          {!isLinked ? <Button variant="ghost" size="sm" onClick={() => openEditClubDialog(club)}><Settings />Settings</Button> : null}
        </div>
      </article>
    );
  };

  const allClubs = [...clubs, ...linkedClubs];
  const selectedClubData = allClubs.find(c => c.id === selectedClubForView);

  return (
    <SafeDashboardLayout>
      <div className="space-y-6">
        <PageHeader
          title={selectedClubData ? selectedClubData.name : 'Clubs'}
          asWritten={!!selectedClubData}
          lead={selectedClubData ? <Crest name={selectedClubData.name} src={selectedClubData.logoUrl} size={56} /> : undefined}
          detail={selectedClubData ? (selectedClubData.isReadOnly ? 'View only' : allClubs.length > 1 ? <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => setSelectedClubForView('')}>All clubs</button> : null) : `${allClubs.length} ${allClubs.length === 1 ? 'club' : 'clubs'}`}
          actions={
            <>
              {selectedClubData && !selectedClubData.isReadOnly ? <Button variant="outline" onClick={() => openEditClubDialog(selectedClubData)}><Settings />Club settings</Button> : null}
              <Button variant={selectedClubData ? 'secondary' : 'default'} onClick={() => { setSelectedClub(null); setIsClubDialogOpen(true); }}><Plus />Add club</Button>
            </>
          }
        />
        <Dialog open={isClubDialogOpen} onOpenChange={setIsClubDialogOpen}>
              <DialogContent className="sm:max-w-[600px]">
                <DialogHeader>
                  <DialogTitle>{selectedClub ? 'Edit club' : 'Add a club'}</DialogTitle>
                  <DialogDescription>
                    {selectedClub ? 'Update your club details and settings.' : 'Its teams, year groups and staff are then managed together.'}
                  </DialogDescription>
                </DialogHeader>
                <ClubForm club={selectedClub}
                  onSubmit={selectedClub ? handleUpdateClub : handleCreateClub}
                  onCancel={() => setIsClubDialogOpen(false)} />
              </DialogContent>
            </Dialog>

        {/* ── Club list / detail view ── */}
        {allClubs.length === 0 ? (
          <EmptyNote title="No clubs yet" action={<Button onClick={() => setIsClubDialogOpen(true)}><Plus />Add club</Button>}>A club holds its teams, year groups, staff and facilities.</EmptyNote>
        ) : (
          <div className="space-y-6">
            {allClubs.length > 1 && !selectedClubForView && (
              <div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {clubs.map(c => <ClubCard key={c.id} club={c} />)}
                  {linkedClubs.map(c => <LinkedClubCard key={c.id} club={c} />)}
                </div>
              </div>
            )}

            {selectedClubData && (
              <div className="space-y-6">
                <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)}>
                  <TabsList className="h-auto flex-wrap justify-start">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="year-groups">Year groups</TabsTrigger>
                    <TabsTrigger value="teams">Teams</TabsTrigger>
                    <TabsTrigger value="players">Players</TabsTrigger>
                    <TabsTrigger value="calendar">Calendar</TabsTrigger>
                    <TabsTrigger value="analytics">Analytics</TabsTrigger>
                    <TabsTrigger value="staff">Staff</TabsTrigger>
                    <TabsTrigger value="academy">Academy</TabsTrigger>
                  </TabsList>
                  <TabsContent value="overview" className="space-y-6">
                    <ClubTeamsOverview clubId={selectedClubData.id} clubName={selectedClubData.name} />
                  </TabsContent>
                  <TabsContent value="year-groups" className="space-y-6">
                    <YearGroupManagement clubId={selectedClubData.id} />
                  </TabsContent>
                  <TabsContent value="teams" className="space-y-6">
                    <ClubTeamLinking clubId={selectedClubData.id} clubName={selectedClubData.name} onTeamLinked={() => refreshUserData()} />
                  </TabsContent>
                  <TabsContent value="players" className="space-y-6">
                    <ClubPlayerManagement clubId={selectedClubData.id} clubName={selectedClubData.name} />
                  </TabsContent>
                  <TabsContent value="calendar" className="space-y-6">
                    <ClubCalendarEvents clubId={selectedClubData.id} clubName={selectedClubData.name} />
                  </TabsContent>
                  <TabsContent value="analytics" className="space-y-6">
                    <ClubAnalytics clubId={selectedClubData.id} clubName={selectedClubData.name} />
                  </TabsContent>
                  <TabsContent value="staff" className="space-y-6">
                    <ClubStaffManagement clubId={selectedClubData.id} clubName={selectedClubData.name} />
                  </TabsContent>
                  <TabsContent value="academy" className="space-y-6">
                    <ClubAcademySection
                      clubId={selectedClubData.id}
                      clubName={selectedClubData.name}
                      userGroupTier={selectedClubData.userGroupTier}
                    />
                  </TabsContent>
                </Tabs>
              </div>
            )}

            {!selectedClubForView && allClubs.length === 1 && (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {clubs.map(c => <ClubCard key={c.id} club={c} />)}
                {linkedClubs.map(c => <LinkedClubCard key={c.id} club={c} />)}
              </div>
            )}
          </div>
        )}

        <ClubDetailsModal club={detailsClub} isOpen={isDetailsModalOpen} onClose={() => setIsDetailsModalOpen(false)} />
      </div>
    </SafeDashboardLayout>
  );
};

export default ClubManagement;
