import { TeamCardsSettings } from './TeamCardsSettings';
import { setTeamNameDisplay } from '@/lib/playerNames';
import { nameDisplayOf } from '@/utils/nameUtils';

import { logger } from '@/lib/logger';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { User } from 'lucide-react';
import { Team, NameDisplayOption } from '@/types/team';
import { toast } from 'sonner';
import { teamsService } from '@/services/teamsService';

interface TeamNameDisplaySettingsProps {
  team: Team;
  onUpdate: (teamData: Partial<Team>) => void;
}

export const TeamNameDisplaySettings: React.FC<TeamNameDisplaySettingsProps> = ({
  team,
  onUpdate
}) => {
  const [nameDisplayOption, setNameDisplayOption] = useState<NameDisplayOption>(
    nameDisplayOf(team.nameDisplayOption)
  );
  const [saving, setSaving] = useState(false);

  const nameDisplayOptions = [
    { value: 'firstName', label: 'First Name Only', example: 'John' },
    { value: 'surname', label: 'Surname Only', example: 'Smith' },
    { value: 'fullName', label: 'Full Name', example: 'John Smith' },
    { value: 'initials', label: 'Initials', example: 'JS' }
  ];

  const handleSave = async () => {
    setSaving(true);
    try {
      logger.log('Saving name display option:', nameDisplayOption, 'for team:', team.id);
      
      await teamsService.updateTeam(team.id, { name_display_option: nameDisplayOption });

      logger.log('Name display option saved successfully');
      setTeamNameDisplay(team.id, nameDisplayOption);
      onUpdate({ nameDisplayOption });
      toast.success('Name display setting updated successfully');
    } catch (error) {
      logger.error('Error updating name display setting:', error);
      toast.error('Failed to update name display setting');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Names when picking a team
          </CardTitle>
          <CardDescription>
            How names read when you pick a team, in the line-up and on Game Day. Everywhere else shows first names, and a
            player's own profile and family see the full name. Players who would look the same get an extra initial, such
            as Rory S.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nameDisplay">Display Format</Label>
            <Select
              value={nameDisplayOption}
              onValueChange={(value: NameDisplayOption) => setNameDisplayOption(value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select name display format" />
              </SelectTrigger>
              <SelectContent>
                {nameDisplayOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    <div className="flex justify-between items-center w-full">
                      <span>{option.label}</span>
                      <span className="text-muted-foreground ml-4">({option.example})</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex justify-end">
            <Button 
              onClick={handleSave} 
              disabled={saving || nameDisplayOption === team.nameDisplayOption}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <TeamCardsSettings teamId={team.id} />
    </div>
  );
};
