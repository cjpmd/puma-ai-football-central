import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { StaffInvites } from '@/components/invitations/StaffInvites';
import { useAuth } from '@/contexts/AuthContext';
import { Edit, UserPlus, X } from 'lucide-react';
import { EmptyNote, PageHeader } from '@/components/layout/PageHeader';
import { Crest } from '@/components/layout/TeamPicker';
import { TeamSelect } from '@/components/layout/TeamSelect';
import { useChosenTeam } from '@/hooks/useChosenTeam';
import { Link } from '@/lib/router-compat';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Team, Club, UserRole } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClubStaffManagement } from '@/components/clubs/ClubStaffManagement';

interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole | string;
  userId?: string;
}

const StaffManagement = () => {
  const { teams, clubs, refreshUserData } = useAuth();
  // The team chosen in the menu, so nothing has to be picked again here.
  const { team: chosen, teams: mine, choose } = useChosenTeam();
  const selectedTeam = chosen?.id ?? '';
  const [selectedClub, setSelectedClub] = useState<string>('');
  const [isAddStaffDialogOpen, setIsAddStaffDialogOpen] = useState(false);
  const [isEditStaffDialogOpen, setIsEditStaffDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'teams' | 'clubs'>('teams');
  const [teamStaff, setTeamStaff] = useState<StaffMember[]>([]);
  const [clubStaff, setClubStaff] = useState<StaffMember[]>([]);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: '' as UserRole | string
  });

  // Team roles that can be assigned
  const teamRoles: { value: string; label: string }[] = [
    { value: 'manager', label: 'Manager' },
    { value: 'assistant_manager', label: 'Assistant Manager' },
    { value: 'coach', label: 'Coach' },
    { value: 'helper', label: 'Helper' }
  ];

  // Club roles that can be assigned
  const clubRoles: UserRole[] = [
    'club_admin', 
    'club_chair', 
    'club_secretary'
  ];

  // Auto-select single team/club
  useEffect(() => {
    if (clubs.length > 0 && !selectedClub) {
      setSelectedClub(clubs[0]!.id);
    }
  }, [clubs, selectedClub]);

  useEffect(() => {
    if (selectedTeam) {
      fetchTeamStaff(selectedTeam);
    }
  }, [selectedTeam]);

  useEffect(() => {
    if (selectedClub) {
      fetchClubStaff(selectedClub);
    }
  }, [selectedClub]);

  const fetchTeamStaff = async (teamId: string) => {
    try {
      logger.log('Fetching team staff for team:', teamId);
      
      // Use the consolidated staff function to avoid duplicates
      const { data: consolidatedStaff, error: staffError } = await supabase
        .rpc('get_consolidated_team_staff', { p_team_id: teamId });

      if (staffError) {
        logger.error('Error fetching consolidated staff:', staffError);
        throw staffError;
      }
      
      logger.log('Consolidated staff data:', consolidatedStaff);

      // Deduplicate by user_id or email (prefer team_staff entries over user_teams)
      const staffMap = new Map<string, StaffMember>();
      
      (consolidatedStaff || []).forEach((staff: any) => {
        const key = staff.email || staff.user_id || staff.id;
        
        // If we already have this person, prefer team_staff records over user_teams
        if (staffMap.has(key)) {
          const existing = staffMap.get(key)!;
          // Prefer team_staff source or better role priority
          if (staff.source_type === 'team_staff' || 
              getRolePriority(staff.role) < getRolePriority(existing.role)) {
            staffMap.set(key, {
              id: staff.id,
              name: staff.name || 'Unknown',
              email: staff.email || 'No email',
              phone: '', // Phone not in consolidated function
              role: staff.role,
              userId: staff.user_id
            });
          }
        } else {
          staffMap.set(key, {
            id: staff.id,
            name: staff.name || 'Unknown', 
            email: staff.email || 'No email',
            phone: '', // Phone not in consolidated function
            role: staff.role,
            userId: staff.user_id
          });
        }
      });

      setTeamStaff(Array.from(staffMap.values()));
    } catch (error: any) {
      logger.error('Error in fetchTeamStaff:', error);
      toast.error('Failed to fetch team staff', {
        description: error.message
      });
      setTeamStaff([]);
    }
  };

  // Helper function to determine role priority for deduplication
  const getRolePriority = (role: string): number => {
    const priorities: { [key: string]: number } = {
      'manager': 1,
      'team_manager': 2, 
      'assistant_manager': 3,
      'team_assistant_manager': 4,
      'coach': 5,
      'team_coach': 6,
      'staff': 7,
      'helper': 8,
      'team_helper': 9
    };
    return priorities[role] || 10;
  };

  const fetchClubStaff = async (clubId: string) => {
    try {
      logger.log('Fetching club staff for club:', clubId);

      // Single join query replaces the previous two-step sequential fetch
      // (user_clubs → collect IDs → profiles).  fk_user_clubs_user_id links
      // user_clubs.user_id → profiles.id so Supabase resolves the join in one
      // round-trip instead of two.
      console.time('[perf] StaffManagement.fetchClubStaff');
      const { data: clubStaffData, error: clubStaffError } = await supabase
        .from('user_clubs')
        .select('user_id, role, profiles!fk_user_clubs_user_id(id, name, email, phone)')
        .eq('club_id', clubId);
      console.timeEnd('[perf] StaffManagement.fetchClubStaff');

      if (clubStaffError) {
        logger.error('Error fetching club staff:', clubStaffError);
        throw clubStaffError;
      }

      logger.log('Club staff data:', clubStaffData);

      const staffMembers: StaffMember[] = (clubStaffData || [])
        .map(row => {
          const profile = row.profiles as any;
          if (!profile) return null;
          return {
            id: row.user_id,
            name: profile.name || 'Unknown',
            email: profile.email || 'No email',
            phone: profile.phone || '',
            role: row.role as UserRole
          };
        })
        .filter(Boolean) as StaffMember[];

      setClubStaff(staffMembers);
    } catch (error: any) {
      logger.error('Error in fetchClubStaff:', error);
      toast.error('Failed to fetch club staff', {
        description: error.message
      });
      setClubStaff([]);
    }
  };

  const handleAddTeamStaff = async () => {
    if (!formData.name || !formData.email || !formData.role || !selectedTeam) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      logger.log('Adding team staff:', formData);
      
      const { error: addError } = await supabase
        .from('team_staff')
        .insert({
          team_id: selectedTeam,
          name: formData.name,
          email: formData.email,
          phone: formData.phone || null,
          role: formData.role
        });

      if (addError) {
        logger.error('Add staff error:', addError);
        throw addError;
      }

      toast.success('Staff member added successfully');
      fetchTeamStaff(selectedTeam);
      setIsAddStaffDialogOpen(false);
      setFormData({ name: '', email: '', phone: '', role: '' });
    } catch (error: any) {
      logger.error('Error in handleAddTeamStaff:', error);
      toast.error('Failed to add staff member', {
        description: error.message
      });
    }
  };

  const handleEditTeamStaff = async () => {
    if (!editingStaff || !formData.name || !formData.email || !formData.role || !selectedTeam) {
      toast.error('Please fill in all required fields');
      return;
    }

    try {
      logger.log('Updating team staff:', editingStaff.id, formData);
      
      // Check if this staff member has a user_id (came from user_teams)
      if (editingStaff.userId) {
        // This is a user_teams record - update the role in user_teams using the unique id
        const { error: updateError } = await supabase
          .from('user_teams')
          .update({
            role: formData.role
          })
          .eq('id', editingStaff.id);

        if (updateError) {
          logger.error('Update user_teams error:', updateError);
          throw updateError;
        }
      } else {
        // This is a team_staff record - update team_staff table
        const { error: updateError } = await supabase
          .from('team_staff')
          .update({
            name: formData.name,
            email: formData.email,
            phone: formData.phone || null,
            role: formData.role,
            updated_at: new Date().toISOString()
          })
          .eq('id', editingStaff.id);

        if (updateError) {
          logger.error('Update staff error:', updateError);
          throw updateError;
        }
      }

      toast.success('Staff member updated successfully');
      fetchTeamStaff(selectedTeam);
      setIsEditStaffDialogOpen(false);
      setEditingStaff(null);
      setFormData({ name: '', email: '', phone: '', role: '' });
    } catch (error: any) {
      logger.error('Error in handleEditTeamStaff:', error);
      toast.error('Failed to update staff member', {
        description: error.message
      });
    }
  };

  const handleAddClubStaff = async () => {
    if (!formData.email || !formData.role || !selectedClub) {
      toast.error('Please fill in all fields');
      return;
    }

    try {
      logger.log('Adding club staff:', formData);
      
      const { data: userData, error: userError } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', formData.email)
        .single();

      if (userError) {
        logger.error('User lookup error:', userError);
        toast.error('User not found', {
          description: 'This email address is not registered in the system.'
        });
        return;
      }

      logger.log('Found user:', userData);

      const { error: addError } = await supabase
        .from('user_clubs')
        .insert({
          user_id: userData.id,
          club_id: selectedClub,
          role: formData.role
        });

      if (addError) {
        logger.error('Add staff error:', addError);
        if (addError.code === '23505') {
          toast.error('This user already has this role in the club');
        } else {
          throw addError;
        }
      } else {
        toast.success('Staff member added successfully');
        fetchClubStaff(selectedClub);
        setIsAddStaffDialogOpen(false);
        setFormData({ name: '', email: '', phone: '', role: '' });
      }
    } catch (error: any) {
      logger.error('Error in handleAddClubStaff:', error);
      toast.error('Failed to add staff member', {
        description: error.message
      });
    }
  };

  const handleRemoveTeamStaff = async (staffId: string) => {
    try {
      logger.log('Removing team staff:', staffId);
      
      // A person is listed from one of two tables. Deleting nothing is not an error to the database, so ask what went.
      const listed = await supabase.from('team_staff').delete().eq('id', staffId).select('id');
      if (listed.error) throw listed.error;
      if (listed.data.length === 0) {
        const placed = await supabase.from('user_teams').delete().eq('id', staffId).select('id');
        if (placed.error) throw placed.error;
        if (placed.data.length === 0) throw new Error("They couldn't be removed. Only a manager can change the team's staff.");
      }

      toast.success('Staff member removed successfully');
      fetchTeamStaff(selectedTeam);
    } catch (error: any) {
      logger.error('Error in handleRemoveTeamStaff:', error);
      toast.error('Failed to remove staff member', {
        description: error.message
      });
    }
  };

  const handleRemoveClubStaff = async (userId: string, role: UserRole) => {
    try {
      logger.log('Removing club staff:', { userId, role, selectedClub });
      
      const { error } = await supabase
        .from('user_clubs')
        .delete()
        .eq('user_id', userId)
        .eq('club_id', selectedClub)
        .eq('role', role);

      if (error) {
        logger.error('Remove staff error:', error);
        throw error;
      }

      toast.success('Staff member removed successfully');
      fetchClubStaff(selectedClub);
    } catch (error: any) {
      logger.error('Error in handleRemoveClubStaff:', error);
      toast.error('Failed to remove staff member', {
        description: error.message
      });
    }
  };

  const openEditDialog = (staff: StaffMember) => {
    setEditingStaff(staff);
    setFormData({
      name: staff.name,
      email: staff.email,
      phone: staff.phone || '',
      role: staff.role
    });
    setIsEditStaffDialogOpen(true);
  };

  const getTeamName = (teamId: string): string => {
    const team = teams.find(t => t.id === teamId);
    return team ? team.name : 'Unknown Team';
  };

  const getClubName = (clubId: string): string => {
    const club = clubs.find(c => c.id === clubId);
    return club ? club.name : 'Unknown Club';
  };

  const formatRoleName = (role: string): string => {
    const words = role.replace(/^team_/, '').replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  };

  const addToTeam = () => {
    setFormData({ name: '', email: '', phone: '', role: '' });
    setIsAddStaffDialogOpen(true);
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader
          title="Staff"
          detail={activeTab === 'teams' ? chosen?.name : getClubName(selectedClub)}
          actions={activeTab === 'teams' ? (
            <>
              <TeamSelect team={chosen} teams={mine} onChoose={choose} />
              {selectedTeam ? <Button onClick={addToTeam}><UserPlus />Add staff</Button> : null}
            </>
          ) : clubs.length > 1 ? (
            <Select value={selectedClub} onValueChange={setSelectedClub}>
              <SelectTrigger className="w-60" aria-label="Club"><SelectValue placeholder="Choose a club" /></SelectTrigger>
              <SelectContent>{clubs.map((club) => <SelectItem key={club.id} value={club.id}>{club.name}</SelectItem>)}</SelectContent>
            </Select>
          ) : null}
        />

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'teams' | 'clubs')}>
          {clubs.length > 0 ? (
            <TabsList>
              <TabsTrigger value="teams">Team staff</TabsTrigger>
              <TabsTrigger value="clubs">Club staff</TabsTrigger>
            </TabsList>
          ) : null}

          <TabsContent value="teams" className="mt-5 space-y-5">
            {!selectedTeam ? (
              <EmptyNote title="No team yet" action={<Button asChild><Link to="/teams">Add a team</Link></Button>}>Staff belong to a team, so start with one.</EmptyNote>
            ) : (
              <>
                {teamStaff.length > 0 ? (
                  <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {teamStaff.map((staff) => (
                      <li key={staff.id} className="flex items-center gap-3 rounded-lg bg-card p-3">
                        <Crest name={staff.name} size={44} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[17px] font-semibold leading-[22px]">{staff.name}</p>
                          <p className="text-[13px] leading-[18px] text-primary">{formatRoleName(staff.role)}</p>
                          <p className="truncate text-[13px] leading-[18px] text-muted-foreground">{[staff.email, staff.phone].filter(Boolean).join(' · ')}</p>
                        </div>
                        <Button size="sm" variant="ghost" className="w-9 px-0" aria-label={`Edit ${staff.name}`} onClick={() => openEditDialog(staff)}><Edit /></Button>
                        <Button size="sm" variant="ghost" className="w-9 px-0 text-destructive" aria-label={`Remove ${staff.name}`} onClick={() => { if (confirm(`Remove ${staff.name} from the team's staff?`)) void handleRemoveTeamStaff(staff.id); }}><X /></Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyNote title="No staff yet" action={<Button onClick={addToTeam}><UserPlus />Add staff</Button>}>Add the coaches and helpers who look after this team.</EmptyNote>
                )}
                <StaffInvites key={selectedTeam} teamId={selectedTeam} teamName={getTeamName(selectedTeam)} />
              </>
            )}
          </TabsContent>

          <TabsContent value="clubs" className="mt-5">
            {selectedClub ? <ClubStaffManagement clubId={selectedClub} clubName={getClubName(selectedClub)} /> : null}
          </TabsContent>
        </Tabs>

        {/* Add Staff Dialog */}
        <Dialog open={isAddStaffDialogOpen} onOpenChange={setIsAddStaffDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Add staff to {activeTab === 'teams' ? getTeamName(selectedTeam) : getClubName(selectedClub)}
              </DialogTitle>
              <DialogDescription>
                Add a new staff member to the {activeTab === 'teams' ? 'team' : 'club'}.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {activeTab === 'teams' && (
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    placeholder="Full name"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="user@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                />
              </div>

              {activeTab === 'teams' && (
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone (Optional)</Label>
                  <Input
                    id="phone"
                    placeholder="Phone number"
                    value={formData.phone}
                    onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="role">Role</Label>
                <Select
                  value={formData.role}
                  onValueChange={(value) => setFormData({...formData, role: value})}
                >
                  <SelectTrigger id="role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeTab === 'teams' ? (
                      teamRoles.map((role) => (
                        <SelectItem key={role.value} value={role.value}>
                          {role.label}
                        </SelectItem>
                      ))
                    ) : (
                      clubRoles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {formatRoleName(role)}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex justify-end pt-4">
                <Button
                  onClick={activeTab === 'teams' ? handleAddTeamStaff : handleAddClubStaff}
                 
                >
                  Add staff
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit Staff Dialog */}
        <Dialog open={isEditStaffDialogOpen} onOpenChange={setIsEditStaffDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit staff</DialogTitle>
              <DialogDescription>
                Update staff member information.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  placeholder="Full name"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-email">Email Address</Label>
                <Input
                  id="edit-email"
                  type="email"
                  placeholder="user@example.com"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone (Optional)</Label>
                <Input
                  id="edit-phone"
                  placeholder="Phone number"
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-role">Role</Label>
                <Select
                  value={formData.role}
                  onValueChange={(value) => setFormData({...formData, role: value})}
                >
                  <SelectTrigger id="edit-role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {teamRoles.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex justify-end pt-4">
                <Button
                  onClick={handleEditTeamStaff}
                 
                >
                  Save
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default StaffManagement;
