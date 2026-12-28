import { useState, useEffect, useRef } from 'react';
import { Link } from '@/lib/router-compat';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { User, Camera } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { logger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { useToast } from '@/hooks/use-toast';
import { PushNotificationSetup } from '@/components/notifications/PushNotificationSetup';
import { MobileImageEditor } from '@/components/players/MobileImageEditor';
import { StaffKitSection } from '@/components/staff/StaffKitSection';
import { pickPhoto, isNativePlatform } from '@/utils/cameraUtils';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface UserRoleData {
  teamRoles: { role: string; teams: { name: string } | null }[];
  clubRoles: { role: string; clubs: { name: string } | null }[];
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  const { profile, user, refreshUserData, signOut } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  
  // User roles state
  const [rolesFailed, setRolesFailed] = useState(false);
  const [userRoles, setUserRoles] = useState<UserRoleData>({ teamRoles: [], clubRoles: [] });
  
  // Avatar state
  const [avatarFile, setAvatarFile] = useState<Blob | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [showImageEditor, setShowImageEditor] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formatRole = (role: string) => {
    return role.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  // Sync form data when modal opens or profile/user changes
  useEffect(() => {
    if (isOpen) {
      setFormData({
        name: profile?.name || '',
        email: user?.email || profile?.email || '',
        phone: profile?.phone || '',
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      // Reset avatar state
      setAvatarFile(null);
      setAvatarPreview(null);
      setShowImageEditor(false);
      setSelectedImageUrl(null);
      
      // Fetch user roles
      const fetchRoles = async () => {
        if (!profile?.id) return;
        
        // Both tables have two links in the live database, so each has to be named.
        const [teamRoles, clubRoles] = await Promise.all([
          supabase.from('user_teams').select('role, teams!fk_user_teams_team_id(name)').eq('user_id', profile.id),
          supabase.from('user_clubs').select('role, clubs!user_clubs_club_id_fkey(name)').eq('user_id', profile.id),
        ]);
        const error = teamRoles.error ?? clubRoles.error;
        if (error) logger.error('Roles not loaded:', error);
        setRolesFailed(!!error);
        setUserRoles({ teamRoles: teamRoles.data ?? [], clubRoles: clubRoles.data ?? [] });
      };

      fetchRoles();
    }
  }, [isOpen, profile, user]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setSelectedImageUrl(url);
      setShowImageEditor(true);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCameraButtonClick = async () => {
    try {
      const file = await pickPhoto('prompt');
      if (file) {
        // Native path: Capacitor Camera returned a File — open editor directly
        const url = URL.createObjectURL(file);
        setSelectedImageUrl(url);
        setShowImageEditor(true);
      } else {
        // Web fallback: trigger the hidden file input
        fileInputRef.current?.click();
      }
    } catch (err) {
      // User cancelled the picker — ignore
    }
  };

  const handleSaveEditedImage = (blob: Blob) => {
    setAvatarFile(blob);
    setAvatarPreview(URL.createObjectURL(blob));
    setShowImageEditor(false);
    setSelectedImageUrl(null);
  };

  const handleCancelImageEdit = () => {
    setShowImageEditor(false);
    if (selectedImageUrl) {
      URL.revokeObjectURL(selectedImageUrl);
    }
    setSelectedImageUrl(null);
  };

  const getInitials = (name: string | null | undefined) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const profileId = user?.id || profile?.id;
      if (!profileId) {
        throw new Error('You must be signed in to update your profile.');
      }

      let avatarUrl = profile?.avatar_url ?? null;

      // Upload avatar if changed
      if (avatarFile) {
        const fileName = `${profileId}/avatar_${Date.now()}.jpg`;
        console.log('[EditProfile] Uploading avatar to', fileName, 'size:', (avatarFile as Blob).size);

        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(fileName, avatarFile, {
            contentType: 'image/jpeg',
            upsert: true,
            cacheControl: '3600',
          });

        if (uploadError) {
          console.error('[EditProfile] Avatar upload failed:', uploadError);
          throw new Error(`Avatar upload failed: ${uploadError.message}`);
        }

        const { data: urlData } = supabase.storage
          .from('avatars')
          .getPublicUrl(fileName);

        // Cache-bust the public URL so newly uploaded image renders immediately
        avatarUrl = `${urlData.publicUrl}?t=${Date.now()}`;
        console.log('[EditProfile] Avatar uploaded. Public URL:', avatarUrl);
      }

      // Update profile
      const updateData: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (formData.name !== undefined) updateData['name'] = formData.name || null;
      if (formData.phone !== undefined) updateData['phone'] = formData.phone || null;
      if (avatarUrl !== (profile?.avatar_url ?? null)) updateData['avatar_url'] = avatarUrl;

      if (Object.keys(updateData).length > 1 || updateData['avatar_url'] !== undefined) {
        const { data: updatedRow, error: profileError } = await supabase
          .from('profiles')
          .update(updateData as TablesUpdate<'profiles'>)
          .eq('id', profileId)
          .select('id, avatar_url, updated_at')
          .maybeSingle();

        if (profileError) {
          console.error('[EditProfile] Profile update failed:', profileError);
          throw new Error(`Profile save failed: ${profileError.message}`);
        }

        if (!updatedRow) {
          console.error('[EditProfile] Profile update returned no row (RLS likely blocked the update).');
          throw new Error('Profile save was blocked. Please sign out and back in, then try again.');
        }

        console.log('[EditProfile] Profile updated:', updatedRow);
      }

      // Update email if changed
      const currentEmail = user?.email || profile?.email;
      if (formData.email && formData.email !== currentEmail) {
        const { error: emailError } = await supabase.auth.updateUser({
          email: formData.email
        });
        if (emailError) throw emailError;
        
        toast({
          title: 'Email Update',
          description: 'Please check your new email for confirmation'
        });
      }

      // Update password if provided
      if (formData.newPassword) {
        if (formData.newPassword !== formData.confirmPassword) {
          throw new Error('New passwords do not match');
        }
        
        const { error: passwordError } = await supabase.auth.updateUser({
          password: formData.newPassword
        });
        if (passwordError) throw passwordError;
      }

      toast({
        title: 'Success',
        description: 'Profile updated successfully'
      });

      await refreshUserData();
      onClose();
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const currentAvatarUrl = avatarPreview || profile?.avatar_url;

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Edit Profile
            </DialogTitle>
          </DialogHeader>
          
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6">
              <div className="space-y-4 pb-4">
                {/* Avatar Section */}
                <div className="flex flex-col items-center py-4">
                  <div className="relative">
                    <Avatar className="w-24 h-24">
                      {currentAvatarUrl ? (
                        <AvatarImage src={currentAvatarUrl} alt="Profile" />
                      ) : null}
                      <AvatarFallback className="text-2xl bg-muted">
                        {getInitials(formData.name || profile?.name)}
                      </AvatarFallback>
                    </Avatar>
                    <button aria-label="Change the photo"
                      type="button"
                      onClick={handleCameraButtonClick}
                      className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-md hover:bg-primary/90 transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-muted-foreground mt-2">Tap to change photo</p>
                  {/* Web fallback — not rendered on native; Capacitor Camera handles native */}
                  {!isNativePlatform() && (
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                  )}
                </div>

                <div>
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Your full name"
                  />
                </div>
                
                <div>
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="your.email@example.com"
                  />
                </div>
                
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="Your phone number"
                  />
                </div>

                <div className="border-t pt-4">
                  <h4 className="font-medium mb-3">Change Password (Optional)</h4>
                  
                  <div className="space-y-3">
                    <div>
                      <Label htmlFor="newPassword">New Password</Label>
                      <Input
                        id="newPassword"
                        type="password"
                        value={formData.newPassword}
                        onChange={(e) => setFormData(prev => ({ ...prev, newPassword: e.target.value }))}
                        placeholder="Enter new password"
                      />
                    </div>
                    
                    <div>
                      <Label htmlFor="confirmPassword">Confirm New Password</Label>
                      <Input
                        id="confirmPassword"
                        type="password"
                        value={formData.confirmPassword}
                        onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                        placeholder="Confirm new password"
                      />
                    </div>
                  </div>
                </div>

                {/* Roles Section - Read Only */}
                <div className="border-t pt-4">
                  <h4 className="font-medium mb-3">Your Roles</h4>
                  <div className="space-y-3">
                    {/* Team Roles */}
                    {userRoles.teamRoles.length > 0 && (
                      <div>
                        <p className="text-sm text-muted-foreground mb-1">Team Roles</p>
                        <div className="flex flex-wrap gap-2">
                          {userRoles.teamRoles.map((tr, idx) => (
                            <Badge key={idx} variant="secondary" className="text-xs">
                              {formatRole(tr.role)} - {tr.teams?.name || 'Unknown'}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Club Roles */}
                    {userRoles.clubRoles.length > 0 && (
                      <div>
                        <p className="text-sm text-muted-foreground mb-1">Club Roles</p>
                        <div className="flex flex-wrap gap-2">
                          {userRoles.clubRoles.map((cr, idx) => (
                            <Badge key={idx} variant="secondary" className="text-xs">
                              {formatRole(cr.role)} - {cr.clubs?.name || 'Unknown'}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Profile Roles */}
                    {profile?.roles && profile.roles.length > 0 && (
                      <div>
                        <p className="text-sm text-muted-foreground mb-1">Profile Roles</p>
                        <div className="flex flex-wrap gap-2">
                          {profile.roles.map((role, idx) => (
                            <Badge key={idx} variant="outline" className="text-xs">
                              {formatRole(role)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {rolesFailed && (
                      <p role="alert" className="text-sm text-destructive">Your team and club roles couldn't be loaded. Close this and try again.</p>
                    )}
                    {!rolesFailed && userRoles.teamRoles.length === 0 && userRoles.clubRoles.length === 0 && (!profile?.roles || profile.roles.length === 0) && (
                      <p className="text-sm text-muted-foreground">No roles assigned</p>
                    )}
                    
                    <p className="text-xs text-muted-foreground mt-2">
                      Contact your team or club administrator to modify roles.
                    </p>
                  </div>
                </div>

                {/* Coaching Kit Section - for staff members */}
                {profile?.id && (
                  <StaffKitSection 
                    userId={profile.id} 
                    onUpdate={() => {}}
                  />
                )}

                <div className="border-t pt-4">
                  <h4 className="font-medium mb-3">Notifications</h4>
                  <PushNotificationSetup />
                </div>

                <div className="border-t pt-4">
                  <div className="flex gap-3">
                    <Button type="button" variant="outline" onClick={onClose} className="flex-1">
                      Cancel
                    </Button>
                    <Button type="submit" disabled={loading} className="flex-1">
                      {loading ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </div>
                </div>

                <div className="border-t pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full text-destructive hover:text-destructive"
                    onClick={async () => {
                      try {
                        await signOut();
                        onClose();
                      } catch (e) {
                        // signOut handles its own logging
                      }
                    }}
                  >
                    Sign Out
                  </Button>
                  <Button asChild variant="ghost" className="mt-2 w-full text-muted-foreground">
                    <Link to="/delete-account" onClick={onClose}>Delete account</Link>
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Image Editor Modal */}
      {showImageEditor && selectedImageUrl && (
        <MobileImageEditor
          imageUrl={selectedImageUrl}
          onSave={handleSaveEditedImage}
          onCancel={handleCancelImageEdit}
        />
      )}
    </>
  );
};