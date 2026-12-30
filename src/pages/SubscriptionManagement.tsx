import { PageHeader, SectionHeading } from '@/components/layout/PageHeader';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { Crown, Users, BarChart3, Calendar, Shield } from 'lucide-react';

const SubscriptionManagement = () => {
  const { teams, clubs } = useAuth();

  const subscriptionFeatures = {
    free: [
      'Basic team management',
      'Player profiles',
      'Event scheduling',
      'Up to 20 players per team'
    ],
    analytics_plus: [
      'Everything in Free',
      'Advanced analytics',
      'Performance tracking',
      'Unlimited players',
      'Match statistics',
      'Export capabilities',
      'Priority support'
    ]
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <PageHeader title="Subscriptions" detail="Plans for the platform, and what each kind of player gets" />

        {/* Platform Subscriptions */}
        <div className="space-y-4">
          <SectionHeading className="mb-0">Platform subscriptions</SectionHeading>
          
          <div className="grid gap-6 md:grid-cols-2">
            {/* Free Plan */}
            <Card className="relative">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Free Plan
                  </CardTitle>
                  <Badge variant="secondary">Current</Badge>
                </div>
                <CardDescription>
                  Perfect for getting started with team management
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="font-display text-[40px] font-bold leading-[46px]">£0<span className="font-sans text-sm font-normal text-muted-foreground"> a month</span></div>
                  <ul className="space-y-2">
                    {subscriptionFeatures.free.map((feature, index) => (
                      <li key={index} className="flex items-center gap-2 text-sm">
                        <div className="w-2 h-2 bg-success rounded-full" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* Analytics Plus Plan */}
            <Card className="relative border-primary/30">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Crown className="h-5 w-5 text-warning" />
                    Analytics Plus
                  </CardTitle>
                  </div>
                <CardDescription>
                  Advanced features for serious team management
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="font-display text-[40px] font-bold leading-[46px]">£9.99<span className="font-sans text-sm font-normal text-muted-foreground"> a month</span></div>
                  <ul className="space-y-2">
                    {subscriptionFeatures.analytics_plus.map((feature, index) => (
                      <li key={index} className="flex items-center gap-2 text-sm">
                        <div className="w-2 h-2 bg-success rounded-full" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <p className="text-sm text-muted-foreground">Not on sale yet.</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Player Subscription Overview */}
        <div className="space-y-4">
          <SectionHeading className="mb-0">Player subscription types</SectionHeading>
          
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Full Squad
                </CardTitle>
                <CardDescription>
                  Complete access to all team features
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Match selection eligibility
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Performance tracking
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Training sessions
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Match statistics
                  </li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Training Only
                </CardTitle>
                <CardDescription>
                  Access to training sessions only
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Training sessions
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Basic performance tracking
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-destructive rounded-full" />
                    Match selection eligibility
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-destructive rounded-full" />
                    Match statistics
                  </li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Trialist
                </CardTitle>
                <CardDescription>
                  Free trial period - no payment required
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-success rounded-full" />
                    Training sessions
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-warning rounded-full" />
                    Limited match selection
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-warning rounded-full" />
                    Basic performance tracking
                  </li>
                  <li className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-destructive rounded-full" />
                    Full match statistics
                  </li>
                </ul>
                <div className="mt-4 p-2 bg-primary/10 border border-primary/30 rounded text-xs">
                  <strong>Free for trial period</strong> - Convert to paid subscription for full access
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Team Subscriptions */}
        {teams.length > 0 && (
          <div className="space-y-4">
            <SectionHeading className="mb-0">Team subscriptions</SectionHeading>
            
            <div className="grid gap-4">
              {teams.map((team) => (
                <Card key={team.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <Users className="h-5 w-5" />
                        {team.name}
                      </CardTitle>
                      <Badge variant={team.subscriptionType === 'analytics_plus' ? 'default' : 'secondary'}>
                        {team.subscriptionType === 'analytics_plus' ? 'Analytics Plus' : 'Free'}
                      </Badge>
                    </div>
                    <CardDescription>
                      {team.ageGroup} • {team.gameFormat}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">Current Plan</p>
                        <p className="font-medium">
                          {team.subscriptionType === 'analytics_plus' ? 'Analytics Plus' : 'Free Plan'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Club Subscriptions */}
        {clubs.length > 0 && (
          <div className="space-y-4">
            <SectionHeading className="mb-0">Club subscriptions</SectionHeading>
            
            <div className="grid gap-4">
              {clubs.map((club) => (
                <Card key={club.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <BarChart3 className="h-5 w-5" />
                        {club.name}
                      </CardTitle>
                      <Badge variant={club.subscriptionType === 'analytics_plus' ? 'default' : 'secondary'}>
                        {club.subscriptionType === 'analytics_plus' ? 'Analytics Plus' : 'Free'}
                      </Badge>
                    </div>
                    <CardDescription>
                      Club Reference: {club.referenceNumber || 'Not set'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="text-sm text-muted-foreground">Current Plan</p>
                        <p className="font-medium">
                          {club.subscriptionType === 'analytics_plus' ? 'Analytics Plus' : 'Free Plan'}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default SubscriptionManagement;
