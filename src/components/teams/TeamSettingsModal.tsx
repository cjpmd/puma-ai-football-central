
import { logger } from '@/lib/logger';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Team } from '@/types';
import type { Team as SettingsTeam } from '@/types/team';
import { TeamBasicSettings } from './settings/TeamBasicSettings';
import { TeamSubscriptionSettings } from './settings/TeamSubscriptionSettings';
import { TeamAttributeSettings } from './settings/TeamAttributeSettings';
import { TeamFAConnection } from './settings/TeamFAConnection';
import { TeamKitManagementSettings } from './settings/TeamKitManagementSettings';
import { TeamPerformanceSettings } from './settings/TeamPerformanceSettings';
import { TeamEquipmentSettings } from './settings/TeamEquipmentSettings';
import { TeamPrivacySettings } from './settings/TeamPrivacySettings';
import { TeamNameDisplaySettings } from './settings/TeamNameDisplaySettings';
import { TeamHeaderSettings } from './settings/TeamHeaderSettings';
import { TeamLogoSettings } from './settings/TeamLogoSettings';
import { TeamSplitSettings } from './settings/TeamSplitSettings';
import { Settings, Trophy, Star, Wifi, Target, Package, Shield, Wrench, User, Monitor, Image, GitBranch } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';

interface TeamSettingsModalProps {
  team: Team;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (teamData: Partial<Team>) => void;
}

export const TeamSettingsModal: React.FC<TeamSettingsModalProps> = ({
  team,
  isOpen,
  onClose,
  onUpdate
}) => {
  const [activeTab, setActiveTab] = useState('basic');
  const [isSaving, setIsSaving] = useState(false);
  const { user } = useAuth();
  const { isTeamManager, isGlobalAdmin } = useAuthorization();
  
  // The settings panels are typed against the `@/types/team` Team shape; it is the
  // same runtime object as `@/types` Team, so this is a type-only re-labelling.
  const onSettingsUpdate = onUpdate as (teamData: Partial<SettingsTeam>) => void;

  const canSplitTeam = isGlobalAdmin || isTeamManager(team.id);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Save logic would go here - for now just close modal
      onClose();
    } catch (error) {
      logger.error('Error saving team settings:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const settingsTabs = [
    {
      id: 'basic',
      label: 'Basic',
      icon: <Settings className="h-4 w-4" />,
      component: <TeamBasicSettings key={`basic-${team.id}`} team={team} onUpdate={onSettingsUpdate} onSave={handleSave} isSaving={isSaving} />
    },
    {
      id: 'logo',
      label: 'Logo',
      icon: <Image className="h-4 w-4" />,
      component: <TeamLogoSettings key={`logo-${team.id}`} team={team} onUpdate={onUpdate} />
    },
    {
      id: 'header',
      label: 'Header',
      icon: <Monitor className="h-4 w-4" />,
      component: <TeamHeaderSettings team={team} onUpdate={onSettingsUpdate} onSave={handleSave} isSaving={isSaving} />
    },
    {
      id: 'subscription',
      label: 'Subscriptions',
      icon: <Trophy className="h-4 w-4" />,
      component: <TeamSubscriptionSettings team={team} onUpdate={onUpdate} />
    },
    {
      id: 'performance',
      label: 'Performance',
      icon: <Target className="h-4 w-4" />,
      component: <TeamPerformanceSettings teamId={team.id} />
    },
    {
      id: 'attributes',
      label: 'Attributes',
      icon: <Star className="h-4 w-4" />,
      component: <TeamAttributeSettings team={team as any} onUpdate={onSettingsUpdate} />
    },
    {
      id: 'fa-connection',
      label: 'FA',
      icon: <Wifi className="h-4 w-4" />,
      component: <TeamFAConnection team={team as any} onUpdate={onSettingsUpdate} />
    },
    {
      id: 'kit-management',
      label: 'Kit',
      icon: <Wrench className="h-4 w-4" />,
      component: <TeamKitManagementSettings team={team} onUpdate={onUpdate} />
    },
    {
      id: 'equipment',
      label: 'Equipment',
      icon: <Package className="h-4 w-4" />,
      component: <TeamEquipmentSettings team={team} onUpdate={onUpdate} />
    },
    {
      id: 'name-display',
      label: 'Names',
      icon: <User className="h-4 w-4" />,
      component: <TeamNameDisplaySettings team={team} onUpdate={onSettingsUpdate} />
    },
    {
      id: 'privacy',
      label: 'Privacy',
      icon: <Shield className="h-4 w-4" />,
      component: <TeamPrivacySettings team={team} onUpdate={onUpdate} />
    },
    ...(canSplitTeam ? [{
      id: 'split',
      label: 'Split',
      icon: <GitBranch className="h-4 w-4" />,
      component: <TeamSplitSettings team={team} onUpdate={onUpdate} />
    }] : [])
  ];

  // Play Styles management moved to /admin/play-styles for global admins only
  
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[1000px] h-[90vh] max-h-[800px] flex flex-col overflow-hidden">
        <DialogHeader className="flex-shrink-0 pb-4">
          <DialogTitle>Team settings</DialogTitle>
          <DialogDescription>
            {team.name}
          </DialogDescription>
        </DialogHeader>
        
        <Tabs value={activeTab} onValueChange={setActiveTab} orientation="vertical" className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden md:flex-row">
          <div className="flex-shrink-0 overflow-x-auto md:w-48 md:overflow-y-auto">
            <TabsList className="inline-flex h-auto w-full items-stretch justify-start gap-1 bg-transparent p-0 md:flex-col">
              {settingsTabs.map((tab) => (
                <TabsTrigger 
                  key={tab.id} 
                  value={tab.id} 
                  className="min-h-10 justify-start gap-2.5 px-3 data-[state=active]:bg-primary/15 data-[state=active]:text-primary"
                >
                  {tab.icon}
                  <span className="whitespace-nowrap">{tab.label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          
          <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
            {settingsTabs.map((tab) => (
              <TabsContent 
                key={tab.id} 
                value={tab.id} 
                className="h-full m-0 data-[state=active]:flex data-[state=active]:flex-col overflow-hidden"
              >
                <ScrollArea className="flex-1 pr-4 overflow-auto">
                  <div className="space-y-6 pb-6">
                    {tab.component}
                  </div>
                </ScrollArea>
              </TabsContent>
            ))}
          </div>
        </Tabs>
        
      </DialogContent>
    </Dialog>
  );
};
