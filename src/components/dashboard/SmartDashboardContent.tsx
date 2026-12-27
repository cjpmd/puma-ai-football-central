import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Link } from '@/lib/router-compat';
import { useSmartView } from '@/contexts/SmartViewContext';
import { FamilyDashboard } from '@/components/family/FamilyToday';
import { useAuth } from '@/contexts/AuthContext';
import { useSmartNavigation } from '@/hooks/useSmartNavigation';
import { getPersonalizedGreeting } from '@/utils/nameUtils';
import { 
  Heart, 
  Users, 
  Trophy, 
  Building2, 
  Settings,
  Calendar,
  Dumbbell,
  BarChart3,
  Plus
} from 'lucide-react';

export function SmartDashboardContent() {
  const { currentView, getViewLabel, isMultiRoleUser } = useSmartView();
  const { teams, clubs, connectedPlayers, profile, user } = useAuth();
  const { quickActions } = useSmartNavigation();
  const teamIds = teams.map((team) => team.id).sort();
  const counted = useQuery({
    queryKey: ['dashboard-player-count', teamIds],
    queryFn: async () => {
      const { count, error } = await supabase.from('players').select('id', { count: 'exact', head: true }).in('team_id', teamIds).neq('status', 'left');
      if (error) throw error;
      return count ?? 0;
    },
    enabled: teamIds.length > 0 && ['coach', 'team_manager', 'club_admin'].includes(currentView),
  });
  const squadPlayers = counted.data ?? (teamIds.length === 0 ? 0 : '–');

  // Get personalized greeting
  // Get personalized greeting
  const firstName = getPersonalizedGreeting(profile?.name ? { name: profile.name } : null, user?.email);

  const getWelcomeMessage = () => {
    const viewLabels = getViewLabel(currentView);
    
    switch (currentView) {
      case 'parent':
        return {
          title: `Welcome back, ${firstName}!`,
          description: `Track your ${connectedPlayers.length === 1 ? 'child\'s' : 'children\'s'} progress and stay updated with team activities.`,
          stats: [
            { label: 'Connected Children', value: connectedPlayers.length, icon: Heart },
            { label: 'Active Teams', value: connectedPlayers.filter(p => p.team).length, icon: Trophy }
          ]
        };
      
      case 'coach':
        return {
          title: `Welcome back, ${firstName}!`,
          description: `Focus on player development and training session management.`,
          stats: [
            { label: 'Your Teams', value: teams.length, icon: Trophy },
            { label: 'Players to Develop', value: squadPlayers, icon: Users }
          ]
        };
      
      case 'team_manager':
        return {
          title: `Welcome back, ${firstName}!`,
          description: `Comprehensive team management tools at your fingertips.`,
          stats: [
            { label: 'Teams Managed', value: teams.length, icon: Trophy },
            { label: 'Total Players', value: squadPlayers, icon: Users }
          ]
        };
      
      case 'club_admin':
        return {
          title: `Welcome back, ${firstName}!`,
          description: `Manage multiple teams and oversee club operations.`,
          stats: [
            { label: 'Clubs', value: clubs.length, icon: Building2 },
            { label: 'Teams', value: teams.length, icon: Trophy },
            { label: 'Total Players', value: squadPlayers, icon: Users }
          ]
        };
      
      case 'global_admin':
        return {
          title: `Welcome back, ${firstName}!`,
          description: `Platform-wide management and oversight capabilities.`,
          stats: [
            { label: 'Total Clubs', value: clubs.length, icon: Building2 },
            { label: 'Total Teams', value: teams.length, icon: Trophy },
            { label: 'System Users', value: '∞', icon: Settings }
          ]
        };
        
      default:
        return {
          title: 'Welcome to Origin Sports',
          description: 'Your sports management platform.',
          stats: []
        };
    }
  };

  const welcomeData = getWelcomeMessage();

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <div className="relative overflow-hidden bg-gradient-to-r from-primary/10 via-primary/5 to-transparent rounded-lg p-6">
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold">{welcomeData.title}</h1>
              {isMultiRoleUser && (
                <Badge variant="outline" className="text-xs">
                  Multi-Role User
                </Badge>
              )}
            </div>
            <p className="text-white/60 max-w-2xl">
              {welcomeData.description}
            </p>
          </div>
        </div>
        
        {/* Quick Stats */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {welcomeData.stats.map((stat, index) => (
            <div key={index} className="flex items-center gap-3 bg-background/50 rounded-lg p-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <stat.icon className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="text-sm text-white/60">{stat.label}</div>
                <div className="font-semibold">{stat.value}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <FamilyDashboard />

      {/* Quick Actions */}
      {quickActions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Quick Actions
            </CardTitle>
            <CardDescription>
              Common tasks for your {getViewLabel(currentView).toLowerCase()} role
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {quickActions.map((action) => (
                <Link key={action.name} to={action.href}>
                  <Button variant="outline" className="w-full justify-start gap-2">
                    <action.icon className="h-4 w-4" />
                    {action.name}
                  </Button>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Context-Specific Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Recent Activity
            </CardTitle>
            <CardDescription>
              Latest updates relevant to your {getViewLabel(currentView).toLowerCase()} view
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {currentView === 'parent' && connectedPlayers.length > 0 && (
                <div className="text-sm text-white/60">
                  Check your children's recent training sessions and upcoming matches.
                </div>
              )}
              {(currentView === 'coach' || currentView === 'team_manager') && teams.length > 0 && (
                <div className="text-sm text-white/60">
                  Recent team activities and upcoming training sessions will appear here.
                </div>
              )}
              {currentView === 'club_admin' && clubs.length > 0 && (
                <div className="text-sm text-white/60">
                  Club-wide activities and administrative updates will be shown here.
                </div>
              )}
              {currentView === 'global_admin' && (
                <div className="text-sm text-white/60">
                  System-wide activities and administrative alerts will appear here.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Key Metrics */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              Key Metrics
            </CardTitle>
            <CardDescription>
              Performance insights for your {getViewLabel(currentView).toLowerCase()} context
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {currentView === 'parent' && (
                <div className="text-sm text-white/60">
                  Your children's progress and participation rates will be displayed here.
                </div>
              )}
              {(currentView === 'coach' || currentView === 'team_manager') && (
                <div className="text-sm text-white/60">
                  Team performance metrics and training effectiveness data.
                </div>
              )}
              {currentView === 'club_admin' && (
                <div className="text-sm text-white/60">
                  Club-wide performance metrics and operational insights.
                </div>
              )}
              {currentView === 'global_admin' && (
                <div className="text-sm text-white/60">
                  Platform usage statistics and system health metrics.
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}