
import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { validateEmail, validateName, sanitizeText } from '@/utils/inputValidation';

export interface InviteUserData {
  email: string;
  name: string;
  role: 'staff' | 'parent' | 'player';
  teamId?: string;
  playerId?: string; // For parent linking
  staffId?: string; // For staff linking
}

export interface UserInvitation {
  id: string;
  email: string;
  name: string;
  role: string;
  team_id?: string;
  player_id?: string;
  staff_id?: string;
  invitation_code: string;
  expires_at: string;
  status: 'pending' | 'accepted' | 'expired';
  created_at: string;
  invited_by: string;
  accepted_by?: string;
  accepted_at?: string;
}

export const userInvitationService = {
  async generateSecureCode(): Promise<string> {
    try {
      // Use database function for cryptographically secure codes
      const { data, error } = await supabase.rpc('generate_secure_invitation_code');
      
      if (error) {
        logger.error('Error generating secure code:', error);
        // Fallback to client-side generation with improved security
        const array = new Uint8Array(12);
        crypto.getRandomValues(array);
        return Array.from(array, byte => 
          'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[byte % 36]
        ).join('');
      }
      
      return data;
    } catch (error) {
      logger.error('Failed to generate secure code:', error);
      // Enhanced fallback
      const array = new Uint8Array(12);
      crypto.getRandomValues(array);
      return Array.from(array, byte => 
        'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[byte % 36]
      ).join('');
    }
  },
  async inviteUser(inviteData: InviteUserData): Promise<UserInvitation> {
    logger.log('Inviting user:', inviteData);

    // Validate input data
    const emailValidation = validateEmail(inviteData.email);
    if (!emailValidation.isValid) {
      throw new Error(emailValidation.error || 'Invalid email address');
    }

    const nameValidation = validateName(inviteData.name);
    if (!nameValidation.isValid) {
      throw new Error(nameValidation.error || 'Invalid name');
    }

    // Get current user
    const currentUser = await supabase.auth.getUser();
    if (!currentUser.data.user) {
      throw new Error('User not authenticated');
    }

    // Simple client-side rate limiting check (can be enhanced with database)
    const now = Date.now();
    const windowKey = `invite_${currentUser.data.user.id}_${inviteData.email}_${Math.floor(now / (60 * 60 * 1000))}`;
    const attempts = parseInt(localStorage.getItem(windowKey) || '0');
    
    if (attempts >= 5) {
      throw new Error('Rate limit exceeded. Please wait before sending more invitations to this email.');
    }
    
    localStorage.setItem(windowKey, (attempts + 1).toString());

    // Generate secure invitation code
    const invitationCode = await this.generateSecureCode();

    // Set expiration to 24 hours from now (improved security)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);
    
    const { data, error } = await supabase
      .from('user_invitations')
      .insert([{
        email: sanitizeText(inviteData.email.toLowerCase().trim()),
        name: sanitizeText(inviteData.name.trim()),
        role: inviteData.role,
        team_id: inviteData.teamId ?? null,
        player_id: inviteData.playerId ?? null,
        staff_id: inviteData.staffId ?? null,
        invitation_code: invitationCode,
        expires_at: expiresAt.toISOString(),
        invited_by: currentUser.data.user.id
      }])
      .select()
      .single();

    if (error) {
      logger.error('Error creating invitation:', error);
      throw error;
    }

    // Audit log: user invitation is a security-relevant action
    supabase.from('audit_logs').insert({
      table_name: 'user_invitations',
      operation: 'INSERT',
      new_data: { email: inviteData.email, role: inviteData.role, team_id: inviteData.teamId },
      user_id: currentUser.data.user.id,
    }).then(({ error: auditError }) => { if (auditError) logger.warn('Audit log write failed for invitation:', auditError); });

    // Send invitation email
    await this.sendInvitationEmail(data as unknown as UserInvitation);

    return data as unknown as UserInvitation;
  },

  async sendInvitationEmail(invitation: UserInvitation): Promise<void> {
    try {
      const { error } = await supabase.functions.invoke('send-invitation-email', {
        body: {
          email: invitation.email,
          name: invitation.name,
          invitationCode: invitation.invitation_code,
          role: invitation.role
        }
      });

      if (error) {
        logger.error('Error sending invitation email:', error);
        throw error;
      }
    } catch (error) {
      logger.error('Failed to send invitation email:', error);
      // Don't throw here, invitation was created successfully
    }
  },

  async getInvitations(): Promise<UserInvitation[]> {
    const { data, error } = await supabase
      .from('user_invitations')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as UserInvitation[];
  },

  async acceptInvitation(invitationCode: string, userId: string): Promise<void> {
    const { error } = await supabase
      .from('user_invitations')
      .update({ 
        status: 'accepted',
        accepted_by: userId,
        accepted_at: new Date().toISOString()
      })
      .eq('invitation_code', invitationCode)
      .eq('status', 'pending');

    if (error) {
      logger.error('Error accepting invitation:', error);
      throw error;
    }
  },

  async processUserInvitation(email: string): Promise<{ processed: boolean; message: string }> {
    try {
      logger.log('Processing invitation for email:', email);
      
      // First, check if there's a user with this email in the profiles table
      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (profileError) {
        logger.error('Error fetching user profile:', profileError);
        throw profileError;
      }

      let userId: string;

      if (!userProfile) {
        logger.log('No profile found, checking auth users and creating profile...');
        
        // Check if user exists in auth but doesn't have a profile
        const { data: invitations } = await supabase
          .from('user_invitations')
          .select('*')
          .eq('email', email)
          .eq('status', 'accepted');

        if (!invitations || invitations.length === 0) {
          return { processed: false, message: 'No accepted invitations found for this email' };
        }

        const acceptedInvitation = invitations[0];
        if (!acceptedInvitation || !acceptedInvitation.accepted_by) {
          return { processed: false, message: 'No user ID found in accepted invitation' };
        }

        userId = acceptedInvitation.accepted_by;

        // Create the missing profile
        logger.log('Creating profile for user:', userId);
        const { error: createProfileError } = await supabase
          .from('profiles')
          .insert([{
            id: userId,
            name: acceptedInvitation.name,
            email: acceptedInvitation.email,
            roles: [acceptedInvitation.role]
          }]);

        if (createProfileError) {
          logger.error('Error creating profile:', createProfileError);
          throw createProfileError;
        }

        logger.log('Profile created successfully');
      } else {
        userId = userProfile.id;
        logger.log('Found existing profile for user:', userId);
      }

      // Get all invitations for this email (both pending and accepted)
      const { data: allInvitations, error: invitationError } = await supabase
        .from('user_invitations')
        .select('*')
        .eq('email', email);

      if (invitationError) {
        throw invitationError;
      }

      if (!allInvitations || allInvitations.length === 0) {
        return { processed: false, message: 'No invitations found for this email' };
      }

      logger.log('Found invitations:', allInvitations);

      let processedCount = 0;

      // Process each invitation
      for (const invitation of allInvitations) {
        logger.log('Processing invitation:', invitation);

        // If invitation is pending, mark it as accepted
        if (invitation.status === 'pending') {
          logger.log('Updating invitation status to accepted');
          const { error: updateError } = await supabase
            .from('user_invitations')
            .update({ 
              status: 'accepted',
              accepted_by: userId,
              accepted_at: new Date().toISOString()
            })
            .eq('id', invitation.id);

          if (updateError) {
            logger.error('Error updating invitation status:', updateError);
            continue;
          }
        }

        // Get the user's current profile to update roles
        const { data: currentProfile, error: currentProfileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .single();

        if (currentProfileError) {
          logger.error('Error fetching current profile:', currentProfileError);
          continue;
        }

        logger.log('Current profile:', currentProfile);

        // Update user's profile with the role if not already present
        const currentRoles = Array.isArray(currentProfile.roles) ? currentProfile.roles : [];
        if (!currentRoles.includes(invitation.role)) {
          const updatedRoles = [...currentRoles, invitation.role];
          
          const { error: profileUpdateError } = await supabase
            .from('profiles')
            .update({ roles: updatedRoles })
            .eq('id', userId);

          if (profileUpdateError) {
            logger.error('Error updating profile roles:', profileUpdateError);
          } else {
            logger.log('Updated user roles to:', updatedRoles);
          }
        }

        // Create team association if team_id exists
        if (invitation.team_id) {
          logger.log('Creating team association for user:', userId, 'team:', invitation.team_id);
          
          const { error: teamError } = await supabase
            .from('user_teams')
            .insert([{
              user_id: userId,
              team_id: invitation.team_id,
              role: invitation.role
            }]);

          if (teamError && teamError.code !== '23505') { // Ignore duplicate key errors
            logger.error('Error creating team association:', teamError);
          } else {
            logger.log('Team association created successfully');
          }
        }

        // Create player association if player_id exists
        if (invitation.player_id) {
          logger.log('Creating player association for user:', userId, 'player:', invitation.player_id);
          
          const { error: playerError } = await supabase
            .from('user_players')
            .insert([{
              user_id: userId,
              player_id: invitation.player_id,
              relationship: invitation.role === 'parent' ? 'parent' : 'self'
            }]);

          if (playerError && playerError.code !== '23505') { // Ignore duplicate key errors
            logger.error('Error creating player association:', playerError);
          } else {
            logger.log('Player association created successfully');
          }
        }

        // Create staff association if staff_id exists
        if (invitation.staff_id) {
          logger.log('Creating staff association for user:', userId, 'staff:', invitation.staff_id);
          
          const { error: staffError } = await supabase
            .from('user_staff')
            .insert([{
              user_id: userId,
              staff_id: invitation.staff_id,
              relationship: 'self'
            }]);

          if (staffError && staffError.code !== '23505') { // Ignore duplicate key errors
            logger.error('Error creating staff association:', staffError);
          } else {
            logger.log('Staff association created successfully');
          }
        }

        processedCount++;
      }

      return { 
        processed: processedCount > 0, 
        message: `Processed ${processedCount} invitation(s) for ${email}` 
      };
    } catch (error: any) {
      logger.error('Error processing user invitation:', error);
      return { processed: false, message: error.message };
    }
  },

  async linkPlayerAccount(linkingCode: string, userId: string): Promise<void> {
    // Find the player with the linking code
    const { data: player, error: playerError } = await supabase
      .from('players')
      .select('*')
      .eq('linking_code', linkingCode)
      .single();

    if (playerError || !player) {
      throw new Error('Invalid linking code');
    }

    // Create the user-player relationship
    const { error: linkError } = await supabase
      .from('user_players')
      .insert([{
        user_id: userId,
        player_id: player.id,
        relationship: 'self'
      }]);

    if (linkError) {
      logger.error('Error linking player account:', linkError);
      throw linkError;
    }
  },

  async linkStaffAccount(linkingCode: string, userId: string): Promise<void> {
    // Find the staff member with the linking code
    const { data: staff, error: staffError } = await supabase
      .from('team_staff')
      .select('*')
      .eq('linking_code', linkingCode)
      .single();

    if (staffError || !staff) {
      throw new Error('Invalid linking code');
    }

    // Create the user-staff relationship
    const { error: linkError } = await supabase
      .from('user_staff')
      .insert([{
        user_id: userId,
        staff_id: staff.id,
        relationship: 'self'
      }]);

    if (linkError) {
      logger.error('Error linking staff account:', linkError);
      throw linkError;
    }
  }
};
