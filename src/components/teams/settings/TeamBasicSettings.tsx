import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LocationInput } from '@/components/ui/location-input';
import { Team } from '@/types/team';
import { YearGroup } from '@/types/index';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Info } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { localDay } from '@/lib/academy/rules';
import { associationLabel, formatFor, nationOf } from '@/lib/nations';
import { squadAge } from '@/lib/session-care';
import { supabase } from '@/integrations/supabase/client';
import { teamsService } from '@/services/teamsService';
import { toast } from 'sonner';

interface TeamBasicSettingsProps {
  team: Team;
  onUpdate: (data: Partial<Team>) => void;
  onSave: () => void;
  isSaving: boolean;
}

export const TeamBasicSettings: React.FC<TeamBasicSettingsProps> = ({
  team,
  onUpdate,
  onSave,
  isSaving
}) => {
  const { clubs } = useAuth();
  const [yearGroup, setYearGroup] = useState<{ [K in keyof YearGroup]: YearGroup[K] | null } | null>(null);
  const [isClubTeam, setIsClubTeam] = useState(!!team.clubId);

  // Check if team belongs to a club and load year group info
  useEffect(() => {
    const checkClubMembership = async () => {
      // Get yearGroupId from team object - check both camelCase and snake_case
      const yearGroupId = team.yearGroupId || (team as any).year_group_id;
      
      logger.log('TeamBasicSettings: Checking club membership', { 
        clubId: team.clubId, 
        yearGroupId,
        teamData: team 
      });
      
      if (team.clubId) {
        setIsClubTeam(true);
        
        // Load year group if team has one
        if (yearGroupId) {
          try {
            logger.log('Loading year group:', yearGroupId);
            const { data, error } = await supabase
              .from('year_groups')
              .select('*')
              .eq('id', yearGroupId)
              .maybeSingle();

            if (!error && data) {
              logger.log('Year group loaded:', data);
              // Transform database response to match YearGroup interface
              const transformedYearGroup = {
                id: data.id,
                name: data.name,
                ageYear: data.age_year,
                playingFormat: data.playing_format,
                softPlayerLimit: data.soft_player_limit,
                description: data.description,
                clubId: data.club_id,
                createdAt: data.created_at,
                updatedAt: data.updated_at
              };
              setYearGroup(transformedYearGroup);
            } else if (error) {
              logger.error('Error loading year group:', error);
            }
          } catch (error) {
            logger.error('Error loading year group:', error);
          }
        } else {
          logger.log('No year group ID found for team');
          setYearGroup(null);
        }
      } else {
        setIsClubTeam(false);
        setYearGroup(null);
      }
    };

    checkClubMembership();
  }, [team.clubId, team.yearGroupId]);
  const [formData, setFormData] = useState({
    name: team.name || '',
    ageGroup: team.ageGroup || '',
    gameFormat: team.gameFormat || '7-a-side',
    gameDuration: team.gameDuration || 90,
    seasonStart: team.seasonStart || '',
    seasonEnd: team.seasonEnd || '',
    managerName: team.managerName || '',
    managerEmail: team.managerEmail || '',
    managerPhone: team.managerPhone || '',
    homeLocation: team.homeLocation || '',
    homeLatitude: team.homeLatitude || null,
    homeLongitude: team.homeLongitude || null
  });

  const handleInputChange = (field: string, value: any) => {
    try {
      logger.log('TeamBasicSettings: Changing field', field, 'to', value);
      const updatedData = { ...formData, [field]: value };
      setFormData(updatedData);
      // Don't call onUpdate here - only when saving
    } catch (error) {
      logger.error('Error in handleInputChange:', error);
      toast.error('Failed to update field');
    }
  };

  const handleHomeLocationSelect = (location: { lat: number; lng: number; address: string }) => {
    logger.log('Location selected:', location);
    const updatedData = {
      ...formData,
      homeLocation: location.address,
      homeLatitude: location.lat,
      homeLongitude: location.lng
    };
    setFormData(updatedData);
    // Don't call onUpdate here - only when saving
  };

  const handleSave = async () => {
    try {
      logger.log('Saving team data:', formData);
      
      // Call parent's onUpdate with form data first
      onUpdate(formData as Partial<Team>);
      
      await teamsService.updateTeam(team.id, {
        name: formData.name,
        age_group: formData.ageGroup,
        game_format: formData.gameFormat,
        game_duration: formData.gameDuration,
        season_start: formData.seasonStart,
        season_end: formData.seasonEnd,
        manager_name: formData.managerName,
        manager_email: formData.managerEmail,
        manager_phone: formData.managerPhone,
        home_location: formData.homeLocation,
        home_latitude: formData.homeLatitude,
        home_longitude: formData.homeLongitude,
      });

      logger.log('Team saved successfully');
      toast.success('Team settings saved successfully');
      // Don't call onSave() which would close the modal
    } catch (error) {
      logger.error('Error saving team:', error);
      toast.error('Failed to save team settings');
    }
  };

  const nation = nationOf(clubs.find((club) => club.id === team.clubId)?.nation);
  const suggestedFormat = formatFor(nation, squadAge(formData.ageGroup, localDay(), nation));
  const gameFormats = ['3-a-side', '4-a-side', '5-a-side', '7-a-side', '9-a-side', '11-a-side'];

  return (
    <div className="space-y-6 min-w-0 max-w-full">
      <Card className="border-0 shadow-none bg-transparent sm:border sm:shadow-xs sm:bg-card">
        <CardHeader className="px-0 sm:px-6">
          <CardTitle>Basic Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-0 sm:px-6 pt-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0 max-w-full">
            <div>
              <Label htmlFor="name">Team Name</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                placeholder="Enter team name"
              />
            </div>

            <div>
              <Label htmlFor="ageGroup">Age Group</Label>
              <Input
                id="ageGroup"
                value={formData.ageGroup}
                onChange={(e) => handleInputChange('ageGroup', e.target.value)}
                placeholder="e.g., U12, U16, Senior"
                disabled={isClubTeam && !!yearGroup}
                className={isClubTeam && yearGroup ? 'bg-white/[0.04] text-white/70' : ''}
              />
              {isClubTeam && yearGroup && (
                <p className="text-xs text-emerald-300 mt-1">
                  Age group is managed by the year group: <strong>{yearGroup.name}</strong>
                </p>
              )}
              {isClubTeam && !yearGroup && (
                <Alert className="mt-2">
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    This team is part of a club but not assigned to a year group. 
                    Contact your club administrator to assign this team to a year group for standardized age group management.
                  </AlertDescription>
                </Alert>
              )}
            </div>

            <div>
              <Label htmlFor="gameFormat">Game Format</Label>
              <Select
                value={formData.gameFormat}
                onValueChange={(value) => handleInputChange('gameFormat', value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {gameFormats.map((format) => (
                    <SelectItem key={format} value={format}>
                      {format}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {suggestedFormat && suggestedFormat !== formData.gameFormat ? (
                <p className="mt-1 text-sm text-muted-foreground">{associationLabel[nation!]} plays {suggestedFormat} at this age in 2026/27. Cups and some leagues differ.</p>
              ) : null}
            </div>

            <div>
              <Label htmlFor="gameDuration">Game Duration (minutes)</Label>
              <Input
                id="gameDuration"
                type="number"
                min="1"
                max="180"
                value={formData.gameDuration}
                onChange={(e) => handleInputChange('gameDuration', parseInt(e.target.value) || 90)}
                placeholder="90"
              />
            </div>

            <div>
              <Label htmlFor="seasonStart">Season Start</Label>
              <Input
                id="seasonStart"
                type="date"
                value={formData.seasonStart}
                onChange={(e) => handleInputChange('seasonStart', e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="seasonEnd">Season End</Label>
              <Input
                id="seasonEnd"
                type="date"
                value={formData.seasonEnd}
                onChange={(e) => handleInputChange('seasonEnd', e.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="homeLocation">Home Location</Label>
            <form onSubmit={(e) => e.preventDefault()}>
              <LocationInput
                value={formData.homeLocation}
                onChange={(value) => handleInputChange('homeLocation', value)}
                onLocationSelect={handleHomeLocationSelect}
                placeholder="Enter home ground address or nearby street"
                className="mt-1"
              />
            </form>
            <p className="text-xs text-muted-foreground mt-1">
              This will be used as the default location for home games. If you can't find your exact location, try typing a nearby street or postcode.
            </p>
            {formData.homeLatitude && formData.homeLongitude && (
              <p className="text-xs text-emerald-300 mt-1">
                ✓ Location coordinates saved: {Number(formData.homeLatitude).toFixed(6)}, {Number(formData.homeLongitude).toFixed(6)}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-0 shadow-none bg-transparent sm:border sm:shadow-xs sm:bg-card">
        <CardHeader className="px-0 sm:px-6">
          <CardTitle>Manager Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-0 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-w-0 max-w-full">
            <div>
              <Label htmlFor="managerName">Manager Name</Label>
              <Input
                id="managerName"
                value={formData.managerName}
                onChange={(e) => handleInputChange('managerName', e.target.value)}
                placeholder="Enter manager name"
              />
            </div>

            <div>
              <Label htmlFor="managerEmail">Manager Email</Label>
              <Input
                id="managerEmail"
                type="email"
                value={formData.managerEmail}
                onChange={(e) => handleInputChange('managerEmail', e.target.value)}
                placeholder="manager@example.com"
              />
            </div>

            <div>
              <Label htmlFor="managerPhone">Manager Phone</Label>
              <Input
                id="managerPhone"
                type="tel"
                value={formData.managerPhone}
                onChange={(e) => handleInputChange('managerPhone', e.target.value)}
                placeholder="+44 123 456 7890"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={isSaving}>
          {isSaving ? 'Saving...' : 'Save Changes'}
        </Button>
      </div>
    </div>
  );
};
