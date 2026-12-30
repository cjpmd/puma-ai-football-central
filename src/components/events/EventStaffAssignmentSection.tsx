import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Heading } from '@/components/lineup/chips';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { multiRoleAvailabilityService } from '@/services/multiRoleAvailabilityService';
import { toast } from 'sonner';
import { formatPlayerName } from '@/utils/nameUtils';

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  isLinked: boolean;
  linkedUserId?: string | undefined;
  availabilityStatus?: 'pending' | 'available' | 'unavailable' | 'no_account';
}

interface EventStaffAssignmentSectionProps {
  eventId: string;
  teamId: string;
  selectedStaff: string[];
  onStaffChange: (staffIds: string[]) => void;
  refreshToken?: number;
  readOnly?: boolean;
}

export const EventStaffAssignmentSection: React.FC<EventStaffAssignmentSectionProps> = ({
  eventId,
  teamId,
  selectedStaff,
  onStaffChange,
  refreshToken,
  readOnly = false,
}) => {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

useEffect(() => {
  loadTeamStaff();
}, [teamId, refreshToken]);

useEffect(() => {
  if (eventId && staff.length > 0) {
    loadStaffAvailability();
  }
}, [eventId, staff, selectedStaff, refreshToken]);

  const loadTeamStaff = async () => {
    try {
      setLoading(true);
      
      // If eventId is provided, only load staff who were invited to the event
      let staffToLoad: StaffMember[] = [];
      
      if (eventId) {
        // Get invited staff IDs from event_invitations
        const { data: invitations, error: invError } = await supabase
          .from('event_invitations')
          .select('staff_id')
          .eq('event_id', eventId)
          .eq('invitee_type', 'staff')
          .not('staff_id', 'is', null);
        
        if (invError) {
          logger.error('Error loading event invitations:', invError);
          throw invError;
        }
        
        const invitedStaffIds = invitations?.map(inv => inv.staff_id).filter(Boolean) || [];
        
        if (invitedStaffIds.length === 0) {
          // No staff invitations found - check if it's an "everyone" event
          const { data: anyInvitations } = await supabase
            .from('event_invitations')
            .select('id')
            .eq('event_id', eventId)
            .limit(1);
          
          // If no invitations exist at all, it's an "everyone" event - load all staff
          if (!anyInvitations || anyInvitations.length === 0) {
            logger.log('No invitations found - loading all team staff (everyone invited)');
            const { data: consolidatedStaff, error } = await supabase
              .rpc('get_consolidated_team_staff', { p_team_id: teamId });
            if (error) throw error;
            staffToLoad = transformStaffData(consolidatedStaff || []);
          } else {
            // Invitations exist but none for staff
            logger.log('Event has invitations but no staff invited');
            staffToLoad = [];
          }
        } else {
          // Load only invited staff from team_staff table
          const { data: teamStaff, error: staffError } = await supabase
            .from('team_staff')
            .select('id, name, email, role')
            .in('id', invitedStaffIds);
          
          if (staffError) throw staffError;
          
          // Get user IDs for linked staff via user_staff
          const { data: userStaff } = await supabase
            .from('user_staff')
            .select('user_id, staff_id')
            .in('staff_id', invitedStaffIds);
          
          const userStaffMap = new Map(userStaff?.map(us => [us.staff_id, us.user_id]) || []);

          // Also treat membership in user_teams (with profile email) as a valid link.
          // This covers staff who were granted team roles directly (e.g., team_manager)
          // without an explicit user_staff link row.
          const { data: userTeamsRows } = await supabase
            .from('user_teams')
            .select('user_id')
            .eq('through_academy', false)
            .eq('team_id', teamId);

          const userTeamUserIds = (userTeamsRows || [])
            .map((r: any) => r.user_id)
            .filter(Boolean);

          const emailToUserMap = new Map<string, string>();
          if (userTeamUserIds.length > 0) {
            const { data: profileRows } = await supabase
              .from('profiles')
              .select('id, email')
              .in('id', userTeamUserIds);
            (profileRows || []).forEach((p: any) => {
              if (p?.email && p?.id) {
                emailToUserMap.set(String(p.email).toLowerCase(), p.id);
              }
            });
          }

          staffToLoad = (teamStaff || []).map(staff => {
            const directUserId = userStaffMap.get(staff.id);
            const emailKey = (staff.email || '').toLowerCase();
            const fallbackUserId = emailKey ? emailToUserMap.get(emailKey) : undefined;
            const linkedUserId = directUserId ?? fallbackUserId;
            return {
              id: staff.id,
              name: staff.name,
              email: staff.email,
              role: staff.role,
              isLinked: Boolean(linkedUserId),
              linkedUserId
            };
          });
        }
      } else {
        // No eventId - load all team staff
        const { data: consolidatedStaff, error } = await supabase
          .rpc('get_consolidated_team_staff', { p_team_id: teamId });
        if (error) throw error;
        staffToLoad = transformStaffData(consolidatedStaff || []);
      }

      setStaff(staffToLoad);
    } catch (error) {
      logger.error('Error loading team staff:', error);
      toast.error('Failed to load staff data');
    } finally {
      setLoading(false);
    }
  };

  const transformStaffData = (consolidatedStaff: any[]): StaffMember[] => {
    const staffMap = new Map<string, StaffMember>();
    
    consolidatedStaff.forEach((staff: any) => {
      const key = staff.email || staff.user_id || staff.id;
      
      // If we already have this person, prefer team_staff records over user_teams
      if (staffMap.has(key)) {
        const existing = staffMap.get(key)!;
        // Prefer team_staff source or better role priority
        if (staff.source_type === 'team_staff' || 
            getRolePriority(staff.role) < getRolePriority(existing.role)) {
          staffMap.set(key, {
            id: staff.id,
            name: staff.name,
            email: staff.email,
            role: staff.role,
            isLinked: staff.is_linked,
            linkedUserId: staff.user_id
          });
        }
      } else {
        staffMap.set(key, {
          id: staff.id,
          name: staff.name,
          email: staff.email,
          role: staff.role,
          isLinked: staff.is_linked,
          linkedUserId: staff.user_id
        });
      }
    });

    return Array.from(staffMap.values());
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

  const loadStaffAvailability = async () => {
    const updatedStaff = [...staff];
    
    for (let i = 0; i < updatedStaff.length; i++) {
      const staffMember = updatedStaff[i]!;
      
      if (!staffMember.isLinked || !staffMember.linkedUserId) {
        updatedStaff[i] = { ...staffMember, availabilityStatus: 'no_account' };
        continue;
      }

      try {
        updatedStaff[i] = {
          ...staffMember,
          availabilityStatus: await multiRoleAvailabilityService.getStaffStatus(eventId, staffMember.linkedUserId)
        };
      } catch (error) {
        logger.error('Error loading availability for staff:', staffMember.name, error);
        updatedStaff[i] = { ...staffMember, availabilityStatus: 'pending' };
      }
    }
    
    setStaff(updatedStaff);
  };

  const handleStaffToggle = async (staffId: string) => {
    const newSelectedStaff = selectedStaff.includes(staffId)
      ? selectedStaff.filter(id => id !== staffId)
      : [...selectedStaff, staffId];
    
    onStaffChange(newSelectedStaff);

    // Only create availability record for newly selected staff if they don't have one or it's not already responded to
    if (eventId && !selectedStaff.includes(staffId)) {
      const staffMember = staff.find(s => s.id === staffId);
      if (staffMember?.linkedUserId) {
        try {
          // Check if the staff member already has an availability record
          const { data: existingAvailability, error: checkError } = await supabase
            .from('event_availability')
            .select('status')
            .eq('event_id', eventId)
            .eq('user_id', staffMember.linkedUserId)
            .eq('role', 'staff')
            .maybeSingle();

          if (checkError) throw checkError;

          // Only create a new record if none exists
          if (!existingAvailability) {
            await multiRoleAvailabilityService.createStaffAvailabilityRecord(
              eventId, 
              staffMember.linkedUserId
            );
            
            // Refresh availability status
            await loadStaffAvailability();
            toast.success(`Availability request sent to ${staffMember.name}`);
          } else {
            // Just refresh to show current status
            await loadStaffAvailability();
          }
        } catch (error) {
          logger.error('Error creating staff availability record:', error);
        }
      }
    }
  };

  const sendAvailabilityNotification = async (staffMember: StaffMember) => {
    if (!staffMember.linkedUserId) return;
    
    try {
      // Create availability record if it doesn't exist
      await multiRoleAvailabilityService.createStaffAvailabilityRecord(
        eventId,
        staffMember.linkedUserId
      );
      
      const { data, error } = await supabase.functions.invoke('send-push-notification', {
        body: { eventId, title: 'Can you make it?', body: 'Your reply is needed. Open the event to answer.', userIds: [staffMember.linkedUserId], askReply: true }
      });
      if (error) throw error;
      if (data?.sent > 0) toast.success(`Alert sent to ${staffMember.name}`);
      else toast.info(`${staffMember.name} will see the question in Origin. They haven't turned on alerts.`);
      await loadStaffAvailability();
    } catch (error) {
      logger.error('Error sending notification:', error);
      toast.error('Failed to send notification');
    }
  };

  const replyOf = (status?: string) => (status === 'available' ? 'Going' : status === 'unavailable' ? "Can't make it" : status === 'no_account' ? 'No Origin account' : 'No reply');

  const formatRole = (role: string) => {
    const roleMap: { [key: string]: string } = {
      'team_manager': 'Manager',
      'manager': 'Manager',
      'team_assistant_manager': 'Assistant Manager', 
      'assistant_manager': 'Assistant Manager',
      'team_coach': 'Coach',
      'coach': 'Coach',
      'team_helper': 'Helper',
      'helper': 'Helper',
      'staff': 'Staff'
    };
    
    return roleMap[role] || role.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  if (loading) {
    return <p role="status" className="py-6 text-[15px] text-muted-foreground">Loading staff…</p>;
  }

  return (
    <section>
      <Heading className="mb-2">Staff · {staff.filter((member) => selectedStaff.includes(member.id)).length} of {staff.length} coming along</Heading>
      {staff.length === 0 ? <p className="text-[15px] text-muted-foreground">No staff in this team yet. Add them on the Staff page.</p> : null}
      <ul className="space-y-2">
        {staff.map((member) => {
          const picked = selectedStaff.includes(member.id);
          const going = member.availabilityStatus === 'available';
          return (
            <li key={member.id} className={cn('flex min-h-16 flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-2', picked ? 'border-primary' : 'border-transparent')}>
              <Checkbox id={`staff-${member.id}`} checked={picked} disabled={readOnly} onCheckedChange={() => handleStaffToggle(member.id)} className="h-6 w-6 shrink-0" />
              <label htmlFor={`staff-${member.id}`} className="min-w-0 flex-1 cursor-pointer py-1">
                <span className="block truncate text-[17px] leading-[22px]">{formatPlayerName(member.name, 'firstName')}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{formatRole(member.role)}</span>
              </label>
              <span className={cn('text-[15px]', going ? 'text-success' : member.availabilityStatus === 'unavailable' ? 'text-destructive' : 'text-muted-foreground')}>{replyOf(member.availabilityStatus)}</span>
              {!readOnly && member.isLinked && picked && member.availabilityStatus === 'pending' ? <Button variant="outline" onClick={() => sendAvailabilityNotification(member)}>Remind</Button> : null}
            </li>
          );
        })}
      </ul>
      {staff.some((member) => !member.isLinked) ? <p className="mt-3 text-[13px] leading-5 text-muted-foreground">Anyone without an Origin account can't be asked or reminded here. Invite them from the Staff page.</p> : null}
    </section>
  );
};
