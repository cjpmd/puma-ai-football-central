
import { logger } from '@/lib/logger';
import { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ClubOfficial } from '@/types';
import { supabase } from '@/integrations/supabase/client';
import { sendParentInvite } from '../players/ParentInviteService';

interface ClubOfficialFormProps {
  clubId: string;
  onSuccess: () => void;
  onCancel: () => void;
  official?: ClubOfficial;
  isParentInvite?: boolean;
  playerName?: string;
}

export const ClubOfficialForm = ({ 
  clubId, 
  onSuccess, 
  onCancel, 
  official, 
  isParentInvite = false,
  playerName 
}: ClubOfficialFormProps) => {
  const [email, setEmail] = useState(official?.profile?.email || '');
  const [role, setRole] = useState<string>(official?.role || 'admin');
  const [parentName, setParentName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Handle parent invite
      if (isParentInvite && playerName) {
        const success = await sendParentInvite(email, parentName, playerName);
        if (success) {
          onSuccess();
        }
        return;
      }

      // If editing an existing official
      if (official) {
        const { error } = await supabase
          .from('club_officials')
          .update({
            role: role,
            updated_at: new Date().toISOString()
          })
          .eq('id', official.id);

        if (error) throw error;
        toast.success('Club official updated successfully');
        onSuccess();
        return;
      }

      // For a new official, first check if the user exists
      const { data: userData, error: userError } = await supabase
        .from('profiles')
        .select('id')
        .eq('email', email)
        .single();

      if (userError || !userData) {
        toast.error('User not found with this email address');
        setIsSubmitting(false);
        return;
      }

      // Then insert the new club official
      const assignedBy = (await supabase.auth.getUser()).data.user?.id;
      const { error } = await supabase
        .from('club_officials')
        .insert({
          club_id: clubId,
          user_id: userData.id,
          role: role,
          ...(assignedBy !== undefined ? { assigned_by: assignedBy } : {})
        });

      if (error) {
        // Check for duplicate record error
        if (error.code === '23505') {
          toast.error('This user is already an official for this club');
          return;
        }
        throw error;
      }

      toast.success('Club official added successfully');
      onSuccess();

    } catch (error: any) {
      logger.error('Error managing club official:', error);
      toast.error(error.message || 'Failed to manage club official');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 py-2">
      {isParentInvite && (
        <div className="space-y-2">
          <Label htmlFor="parentName">Parent Name</Label>
          <Input
            id="parentName"
            type="text"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Parent's full name"
            required
            disabled={isSubmitting}
          />
        </div>
      )}

      {!official && (
        <div className="space-y-2">
          <Label htmlFor="email">
            {isParentInvite ? 'Parent Email' : 'User Email'}
          </Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@example.com"
            required={!official}
            disabled={isSubmitting}
          />
          <p className="text-xs text-muted-foreground">
            {isParentInvite 
              ? 'The parent will receive an invitation to create an account and access player details.'
              : 'The user must already have an account in the system.'
            }
          </p>
        </div>
      )}

      {!isParentInvite && (
        <div className="space-y-2">
          <Label htmlFor="role">Role</Label>
          <Select
            value={role}
            onValueChange={setRole}
            disabled={isSubmitting}
          >
            <SelectTrigger id="role">
              <SelectValue placeholder="Select a role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">Club Admin</SelectItem>
              <SelectItem value="chair">Club Chair</SelectItem>
              <SelectItem value="secretary">Club Secretary</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="flex justify-end space-x-2 pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="bg-puma-blue-500 hover:bg-puma-blue-600"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? 'Saving...'
            : isParentInvite
              ? 'Send Invite'
              : official
                ? 'Update Official'
                : 'Add Official'
          }
        </Button>
      </div>
    </form>
  );
};
